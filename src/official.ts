import { MAX_OFFICIAL_BYTES, OFFICIAL_TIMEOUT_MS } from "./constraints";
import {
  OFFICIAL_NO_FEATURES,
  OFFICIAL_NOT_FEATURE_COLLECTION,
  OFFICIAL_NOT_JSON,
  OFFICIAL_TIMEOUT,
  OFFICIAL_TOO_LARGE,
  OFFICIAL_UNREACHABLE,
  officialRequestFailed,
} from "./errors";
import type { Dataset, DatasetPoint } from "./types";
import {
  isFiniteNumber,
  isPositiveInteger,
  isRecord,
  isValidLat,
  isValidLon,
} from "./validation";

type Position = [lon: number, lat: number];

export interface OfficialLoadOptions {
  signal?: AbortSignal;
  /** Per-request limits; the defaults suit the app. */
  timeoutMs?: number;
  maxBytes?: number;
}

/**
 * Evidence that a source returned only part of its result set, e.g. because an
 * ArcGIS or WFS endpoint applied its default record cap. Silently comparing a
 * truncated extract would report every withheld record as missing from OSM.
 */
export interface OfficialTruncation {
  /** Features actually present in the response. */
  returned: number;
  /** Features the source says exist, when it says so. */
  matched: number | null;
}

/**
 * Where the official data came from and how old it is:
 *   - live:     fetched from the source just now (custom datasets, or a preset
 *               without a build-time copy)
 *   - build:    the copy `scripts/fetch-presets.ts` fetched when the site was built
 *   - fallback: the checked-in copy, served because the source was unreachable
 *               at build time — its age is unknown, and the source may be broken
 *   - unknown:  a build-time copy with no manifest, as in a local dev checkout
 */
export type OfficialProvenance =
  { kind: "live" | "build"; fetchedAt: string } | { kind: "fallback" | "unknown" };

export interface OfficialData {
  points: DatasetPoint[];
  truncation: OfficialTruncation | null;
  provenance: OfficialProvenance;
}

/**
 * The manifest `scripts/fetch-presets.ts` writes beside a city's cache files:
 * dataset id → when it was fetched, or null when the build fell back to the
 * checked-in copy. Generated at build time and never committed, so a monthly
 * refresh that changed no data still produces no diff.
 */
export type PresetManifest = Record<string, string | null>;

/**
 * Load official data for a dataset. For presets we first try the build-time
 * cached copy under ./presets-data/<id>.geojson (same-origin, no CORS); if that
 * is missing we fall back to the live URL. Custom datasets always go live and
 * therefore depend on the remote server sending CORS headers. A live failure is
 * thrown with its actual cause, since that is what the source's author can fix.
 */
export async function loadOfficial(
  dataset: Dataset,
  options: OfficialLoadOptions = {},
): Promise<OfficialData> {
  // Only a shipped pack has a build-time copy, and it is filed under its city.
  if (dataset.source === "preset" && dataset.cityId !== undefined) {
    const cached = await tryLoadCached(
      presetCacheUrl(dataset.cityId, dataset.id),
      options,
    );
    if (cached) {
      const manifest = await loadPresetManifest(dataset.cityId, options.signal);
      return { ...cached, provenance: buildProvenance(manifest, dataset.id) };
    }
  }
  const fetchedAt = new Date().toISOString();
  const live = await fetchOfficial(dataset.geojsonUrl, options);
  return { ...live, provenance: { kind: "live", fetchedAt } };
}

/** Read a dataset's entry from the build manifest. */
export function buildProvenance(
  manifest: PresetManifest | null,
  datasetId: string,
): OfficialProvenance {
  if (manifest === null || !Object.hasOwn(manifest, datasetId)) {
    return { kind: "unknown" };
  }
  const fetchedAt = manifest[datasetId];
  return fetchedAt === null ? { kind: "fallback" } : { kind: "build", fetchedAt };
}

/** Validate a manifest; anything malformed is treated as no manifest at all. */
export function parsePresetManifest(value: unknown): PresetManifest | null {
  if (!isRecord(value)) return null;
  for (const entry of Object.values(value)) {
    if (
      entry !== null &&
      (typeof entry !== "string" || !Number.isFinite(Date.parse(entry)))
    ) {
      return null;
    }
  }
  return value as PresetManifest;
}

async function loadPresetManifest(
  cityId: string,
  signal: AbortSignal | undefined,
): Promise<PresetManifest | null> {
  try {
    const res = await fetch(presetManifestUrl(cityId), { signal });
    return res.ok ? parsePresetManifest(await res.json()) : null;
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

/**
 * Detect a partial response. Three conventions cover the portals this app
 * targets:
 *   - ArcGIS FeatureServer sets `exceededTransferLimit` (top level, or nested
 *     under `properties` in newer versions).
 *   - OGC API Features / WFS 2 report `numberMatched` against `numberReturned`.
 *   - GeoServer WFS 1.x reports `totalFeatures`, sometimes as "unknown".
 */
export function detectTruncation(value: unknown): OfficialTruncation | null {
  if (!isRecord(value) || !Array.isArray(value.features)) return null;

  const returned = value.features.length;
  const matched =
    featureCount(value.numberMatched) ?? featureCount(value.totalFeatures);
  const flagged =
    value.exceededTransferLimit === true ||
    (isRecord(value.properties) && value.properties.exceededTransferLimit === true);

  if (!flagged && !(matched !== null && matched > returned)) return null;
  return { returned, matched };
}

export function formatTruncation(truncation: OfficialTruncation): string {
  const of = truncation.matched === null ? "" : ` of ${truncation.matched}`;
  return (
    `the source returned only ${truncation.returned}${of} features. ` +
    "Add paging parameters to geojsonUrl (ArcGIS: resultRecordCount/resultOffset, " +
    "WFS: count/startIndex)."
  );
}

function featureCount(value: unknown): number | null {
  return isPositiveInteger(value) ? value : null;
}

/**
 * Where `scripts/fetch-presets.ts` wrote a shipped dataset's copy: one
 * directory per city, mirroring `cacheFilePath` in scripts/preset-cache.ts.
 */
export function presetCacheUrl(cityId: string, datasetId: string): string {
  const path = `../presets-data/${encodeURIComponent(cityId)}/${encodeURIComponent(datasetId)}.geojson`;
  return new URL(path, import.meta.url).toString();
}

/** Where `scripts/fetch-presets.ts` wrote a city's build manifest. */
export function presetManifestUrl(cityId: string): string {
  const path = `../presets-data/${encodeURIComponent(cityId)}/manifest.json`;
  return new URL(path, import.meta.url).toString();
}

type FetchedOfficialData = Omit<OfficialData, "provenance">;

/** The build-time copy, or null for any failure: the live source comes next. */
async function tryLoadCached(
  url: string,
  options: OfficialLoadOptions,
): Promise<FetchedOfficialData | null> {
  try {
    return await fetchOfficial(url, options);
  } catch (error) {
    if (options.signal?.aborted) throw error;
    return null;
  }
}

async function fetchOfficial(
  url: string,
  options: OfficialLoadOptions,
): Promise<FetchedOfficialData> {
  const json = parseJson(await fetchText(url, options));
  return { points: parseOfficialGeoJson(json), truncation: detectTruncation(json) };
}

async function fetchText(url: string, options: OfficialLoadOptions): Promise<string> {
  const { signal, maxBytes = MAX_OFFICIAL_BYTES } = options;
  const timeout = AbortSignal.timeout(options.timeoutMs ?? OFFICIAL_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    if (!res.ok) {
      void res.body?.cancel().catch(() => undefined);
      throw new OfficialRequestError(officialRequestFailed(res.status));
    }
    return await readCapped(res, maxBytes);
  } catch (error) {
    if (signal?.aborted || error instanceof OfficialRequestError) throw error;
    // Whatever else fetch or the body stream throws is a lost connection.
    throw new Error(timeout.aborted ? OFFICIAL_TIMEOUT : OFFICIAL_UNREACHABLE, {
      cause: error,
    });
  }
}

/** A response we got and refused, as opposed to a connection that failed. */
class OfficialRequestError extends Error {}

/**
 * Read a body, giving up once it exceeds `maxBytes`. Counting while reading is
 * what makes the limit hold: `content-length` is often absent.
 */
async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    received += value.byteLength;
    if (received > maxBytes) {
      void reader.cancel().catch(() => undefined);
      throw new OfficialRequestError(OFFICIAL_TOO_LARGE);
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(OFFICIAL_NOT_JSON, { cause: error });
  }
}

/** Validate GeoJSON and convert each non-empty feature to a representative point. */
export function parseOfficialGeoJson(value: unknown): DatasetPoint[] {
  if (!isRecord(value) || value.type !== "FeatureCollection") {
    throw new TypeError(OFFICIAL_NOT_FEATURE_COLLECTION);
  }
  if (!Array.isArray(value.features)) {
    throw new TypeError(OFFICIAL_NO_FEATURES);
  }

  return value.features.flatMap((feature, index) => {
    if (!isRecord(feature) || feature.type !== "Feature") {
      throw new TypeError(`Invalid GeoJSON feature at index ${index}`);
    }
    const properties = parseProperties(feature.properties, index);
    const coords = geometryPositions(feature.geometry, index);
    if (coords.length === 0) return [];

    const [first, ...rest] = coords;
    let minLon = first[0];
    let minLat = first[1];
    let maxLon = first[0];
    let maxLat = first[1];
    for (const [lon, lat] of rest) {
      minLon = Math.min(minLon, lon);
      minLat = Math.min(minLat, lat);
      maxLon = Math.max(maxLon, lon);
      maxLat = Math.max(maxLat, lat);
    }
    return [
      {
        lon: (minLon + maxLon) / 2,
        lat: (minLat + maxLat) / 2,
        props: properties,
      },
    ];
  });
}

function parseProperties(
  value: unknown,
  featureIndex: number,
): Record<string, unknown> {
  if (value === null || value === undefined) return {};
  if (!isRecord(value)) {
    throw new TypeError(`Invalid GeoJSON properties at feature ${featureIndex}`);
  }
  return value;
}

function geometryPositions(value: unknown, featureIndex: number): Position[] {
  if (value === null) return [];
  if (!isRecord(value) || typeof value.type !== "string") {
    throw new TypeError(`Invalid GeoJSON geometry at feature ${featureIndex}`);
  }

  switch (value.type) {
    case "Point":
      return [parsePosition(value.coordinates, featureIndex)];
    case "MultiPoint":
    case "LineString":
      return parsePositionArray(value.coordinates, featureIndex);
    case "MultiLineString":
    case "Polygon":
      return parseNestedPositions(value.coordinates, 2, featureIndex);
    case "MultiPolygon":
      return parseNestedPositions(value.coordinates, 3, featureIndex);
    case "GeometryCollection": {
      if (!Array.isArray(value.geometries)) {
        throw new TypeError(
          `Invalid GeoJSON GeometryCollection at feature ${featureIndex}`,
        );
      }
      return value.geometries.flatMap((geometry) =>
        geometryPositions(geometry, featureIndex),
      );
    }
    default:
      throw new TypeError(
        `Unsupported GeoJSON geometry "${value.type}" at feature ${featureIndex}`,
      );
  }
}

function parseNestedPositions(
  value: unknown,
  depth: number,
  featureIndex: number,
): Position[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`Invalid GeoJSON coordinates at feature ${featureIndex}`);
  }
  if (depth === 1) return parsePositionArray(value, featureIndex);
  return value.flatMap((entry) => parseNestedPositions(entry, depth - 1, featureIndex));
}

function parsePositionArray(value: unknown, featureIndex: number): Position[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`Invalid GeoJSON coordinates at feature ${featureIndex}`);
  }
  return value.map((entry) => parsePosition(entry, featureIndex));
}

function parsePosition(value: unknown, featureIndex: number): Position {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    !isValidLon(value[0]) ||
    !isValidLat(value[1]) ||
    value.slice(2).some((entry) => !isFiniteNumber(entry))
  ) {
    throw new TypeError(`Invalid WGS84 coordinate at GeoJSON feature ${featureIndex}`);
  }
  return [value[0], value[1]];
}
