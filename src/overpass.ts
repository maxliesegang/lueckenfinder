import { BBOX_TOKEN } from "./dataset-criteria";
import { OVERPASS_INVALID_RESPONSE, OVERPASS_TIMEOUT } from "./errors";
import type { BBox } from "./geo";
import type { DatasetPoint } from "./types";
import { isFiniteNumber, isRecord, isValidLat, isValidLon } from "./validation";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];
/**
 * The endpoint that answered last, tried first next time. Public instances
 * take turns being overloaded; once one has answered, it is the best bet for
 * the next request too, instead of re-queuing at a busy first entry each time.
 */
let preferredEndpoint: string | undefined;

function endpointOrder(): string[] {
  if (preferredEndpoint === undefined) return [...OVERPASS_ENDPOINTS];
  return [
    preferredEndpoint,
    ...OVERPASS_ENDPOINTS.filter((endpoint) => endpoint !== preferredEndpoint),
  ];
}

const DEFAULT_ATTEMPT_TIMEOUT_MS = 100_000;
const MAX_SERVER_TIMEOUT_SECONDS = 90;
/** At most eight sequential tiles after an expensive request is rejected. */
const MAX_TILE_DEPTH = 3;
const MAX_RATE_LIMIT_RETRIES = 1;
const MAX_TRANSIENT_RETRIES = 1;
const RATE_LIMIT_DELAY_MS = 15_000;
const TRANSIENT_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 30_000;

type FailureKind = "terminal" | "rate-limit" | "transient" | "capacity" | "query-size";

class OverpassRequestError extends Error {
  constructor(
    message: string,
    readonly kind: FailureKind,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

/** What one Overpass request returned. */
export interface OverpassResult {
  points: DatasetPoint[];
  /**
   * When the answering database last applied OSM edits (`osm3s.
   * timestamp_osm_base`), or null if it did not say. An edit made after this
   * cannot appear in the result — which is what a mapper re-checking a fix
   * needs to know. Endpoints lag by different amounts, so a tiled request
   * reports its oldest tile.
   */
  osmBase: string | null;
}

export interface OverpassOptions {
  signal?: AbortSignal;
  /** Per-endpoint timeout. The Overpass QL server timeout remains 90 seconds. */
  timeoutMs?: number;
  /**
   * Identifies the calling tool to the server. Browsers send their own agent
   * and forbid overriding it in fetch, so this matters only to server-side
   * callers such as the topic probe: Overpass's usage policy asks clients to
   * identify themselves, and endpoints reject generic Node agents.
   */
  userAgent?: string;
}

/**
 * Run an Overpass query. `queryBody` is the union body; {{bbox}} is replaced
 * with "south,west,north,east". `out tags bb` gives ways and relations their
 * bounding box, whose middle is their position — the same point Overpass's
 * own `center` would give, which it omits when asked for both.
 */
export async function runOverpass(
  queryBody: string,
  bbox: BBox,
  options: OverpassOptions = {},
): Promise<OverpassResult> {
  validateQuery(queryBody);
  validateBbox(bbox);

  return queryBbox(queryBody, bbox, options, 0);
}

function validateQuery(queryBody: string): void {
  if (!queryBody.includes(BBOX_TOKEN)) {
    throw new TypeError(
      `Overpass query must contain the literal "${BBOX_TOKEN}" token`,
    );
  }
}

function buildOverpassQuery(queryBody: string, bbox: BBox): string {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const bboxStr = `${minLat},${minLon},${maxLat},${maxLon}`;
  const body = queryBody.replaceAll(BBOX_TOKEN, bboxStr);

  return `[out:json][timeout:${MAX_SERVER_TIMEOUT_SECONDS}];
(
${body}
);
out tags bb qt;`;
}

function createRequestSignal(
  signal: AbortSignal | undefined,
  timeoutMs: number,
): {
  signal: AbortSignal;
  dispose: () => void;
  didTimeout: () => boolean;
} {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError("Overpass timeoutMs must be a positive finite number");
  }

  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = (): void => controller.abort(signal?.reason);
  if (signal?.aborted) forwardAbort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException(OVERPASS_TIMEOUT, "TimeoutError"));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", forwardAbort);
    },
  };
}

async function queryBbox(
  queryBody: string,
  bbox: BBox,
  options: OverpassOptions,
  depth: number,
): Promise<OverpassResult> {
  try {
    return await fetchOverpass(
      buildOverpassQuery(queryBody, bbox),
      options,
      (json) => ({
        points: parseOverpassResponse(json),
        osmBase: parseOsmBase(json),
      }),
    );
  } catch (error) {
    if (
      !(error instanceof OverpassRequestError) ||
      error.kind !== "query-size" ||
      depth >= MAX_TILE_DEPTH
    ) {
      throw error;
    }

    const tiles: OverpassResult[] = [];
    for (const tile of splitBbox(bbox)) {
      tiles.push(await queryBbox(queryBody, tile, options, depth + 1));
    }
    return {
      points: deduplicatePoints(tiles.flatMap((tile) => tile.points)),
      osmBase: oldestOsmBase(tiles.map((tile) => tile.osmBase)),
    };
  }
}

/**
 * Send complete Overpass QL to the first endpoint that answers, with the
 * retry, fallback and error classification every caller shares. `parse`
 * validates the JSON inside the loop, so an endpoint returning something
 * malformed counts as failing and the next one is tried.
 */
export async function fetchOverpass<T>(
  ql: string,
  options: OverpassOptions,
  parse: (json: unknown) => T,
): Promise<T> {
  const body = `data=${encodeURIComponent(ql)}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (options.userAgent !== undefined) headers["User-Agent"] = options.userAgent;
  let lastError: Error | undefined;
  let sawFailure = false;
  let capacityFailuresOnly = true;

  for (const endpoint of endpointOrder()) {
    let rateLimitRetries = 0;
    let transientRetries = 0;
    while (true) {
      throwIfAborted(options.signal);
      const request = createRequestSignal(
        options.signal,
        options.timeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS,
      );
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers,
          body,
          signal: request.signal,
        });
        const responseError = await parseOverpassResponseError(response);
        if (!responseError) {
          const parsed = parse(await response.json());
          preferredEndpoint = endpoint;
          return parsed;
        }
        if (responseError.kind === "terminal" || responseError.kind === "query-size") {
          throw responseError;
        }
        if (
          responseError.kind === "rate-limit" &&
          rateLimitRetries < MAX_RATE_LIMIT_RETRIES
        ) {
          rateLimitRetries += 1;
          await waitForRetry(
            responseError.retryAfterMs,
            RATE_LIMIT_DELAY_MS,
            options.signal,
          );
          continue;
        }
        if (
          responseError.kind === "transient" &&
          transientRetries < MAX_TRANSIENT_RETRIES
        ) {
          transientRetries += 1;
          await waitForRetry(
            responseError.retryAfterMs,
            TRANSIENT_RETRY_DELAY_MS,
            options.signal,
          );
          continue;
        }
        lastError = responseError;
        sawFailure = true;
        if (responseError.kind !== "capacity") capacityFailuresOnly = false;
        break;
      } catch (error) {
        throwIfAborted(options.signal);
        if (request.didTimeout()) {
          lastError = new DOMException(OVERPASS_TIMEOUT, "TimeoutError");
          sawFailure = true;
          capacityFailuresOnly = false;
          break;
        }
        if (error instanceof OverpassRequestError) {
          if (error.kind === "terminal" || error.kind === "query-size") throw error;
          lastError = error;
          sawFailure = true;
          if (error.kind !== "capacity") capacityFailuresOnly = false;
          break;
        }
        lastError = error instanceof Error ? error : new Error(String(error));
        sawFailure = true;
        capacityFailuresOnly = false;
        break;
      } finally {
        request.dispose();
      }
    }
  }

  if (sawFailure && capacityFailuresOnly && lastError) {
    throw new OverpassRequestError(lastError.message, "query-size");
  }
  throw lastError ?? new Error("All Overpass endpoints failed");
}

async function parseOverpassResponseError(
  response: Response,
): Promise<OverpassRequestError | null> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    const detail = overpassErrorDetail(await response.text(), response.status);
    const message =
      !response.ok && detail === `HTTP ${response.status}`
        ? `Overpass returned ${response.status} ${response.statusText}`
        : `Overpass error: ${detail}`;
    return new OverpassRequestError(
      message,
      errorDetailKind(detail) ?? failureKind(response.status),
      retryAfterMs(response),
    );
  }
  if (!response.ok) {
    return new OverpassRequestError(
      `Overpass returned ${response.status} ${response.statusText}`,
      failureKind(response.status),
      retryAfterMs(response),
    );
  }
  return null;
}

function failureKind(status: number): FailureKind {
  if (status === 429) return "rate-limit";
  if (status === 504) return "capacity";
  if (status === 502 || status === 503) return "transient";
  return "terminal";
}

/**
 * Classify an Overpass error message, where it says more than the status.
 *
 * A busy server and a too-expensive query both mention a timeout, and must not
 * be confused: "Dispatcher_Client::request_read_and_idx::timeout … too busy"
 * means the request never ran and belongs on another endpoint, while "Query
 * timed out … after 91 seconds" or running out of memory means it ran and was
 * too big, which tiling fixes. Tiling a busy server's refusal multiplies the
 * load on the server that just refused.
 */
function errorDetailKind(detail: string): FailureKind | null {
  if (/dispatcher_client|too busy|at capacity/i.test(detail)) return "transient";
  if (/query timed out|out of memory|exceed(?:ed|s).*memory/i.test(detail)) {
    return "query-size";
  }
  return null;
}

function retryAfterMs(response: Response): number | undefined {
  const value = response.headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

async function waitForRetry(
  retryAfter: number | undefined,
  defaultDelay: number,
  signal: AbortSignal | undefined,
): Promise<void> {
  throwIfAborted(signal);
  const delay = Math.min(
    retryAfter ?? defaultDelay + Math.random() * defaultDelay * 0.1,
    MAX_RETRY_DELAY_MS,
  );
  await new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delay);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException("Aborted", "AbortError");
  }
}

function splitBbox(bbox: BBox): [BBox, BBox] {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  if (maxLon - minLon >= maxLat - minLat) {
    const middle = (minLon + maxLon) / 2;
    return [
      [minLon, minLat, middle, maxLat],
      [middle, minLat, maxLon, maxLat],
    ];
  }
  const middle = (minLat + maxLat) / 2;
  return [
    [minLon, minLat, maxLon, middle],
    [minLon, middle, maxLon, maxLat],
  ];
}

function deduplicatePoints(points: DatasetPoint[]): DatasetPoint[] {
  const seen = new Set<string>();
  return points.filter((point) => {
    const key = point.osmRef ?? JSON.stringify([point.lon, point.lat, point.props]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The database timestamp of a response, if it carries a usable one. Only
 * informational, so a missing or malformed value degrades to null instead of
 * failing a response whose elements are fine.
 */
/** Forget the preferred endpoint; for tests, which share this module. */
export function resetOverpassEndpointPreference(): void {
  preferredEndpoint = undefined;
}

export function parseOsmBase(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.osm3s)) return null;
  const timestamp = value.osm3s.timestamp_osm_base;
  if (typeof timestamp !== "string" || !Number.isFinite(Date.parse(timestamp))) {
    return null;
  }
  return new Date(timestamp).toISOString();
}

/** The oldest of several database timestamps; an unknown one is skipped. */
export function oldestOsmBase(timestamps: readonly (string | null)[]): string | null {
  const known = timestamps.filter(
    (timestamp): timestamp is string => timestamp !== null,
  );
  if (known.length === 0) return null;
  return known.reduce((oldest, timestamp) =>
    Date.parse(timestamp) < Date.parse(oldest) ? timestamp : oldest,
  );
}

function overpassErrorDetail(text: string, status: number): string {
  const match =
    text.match(/Error:<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/i) ??
    text.match(/runtime error:([^\n<]+)/i);
  return match ? match[1].trim() : `HTTP ${status}`;
}

export function parseOverpassResponse(value: unknown): DatasetPoint[] {
  if (!isRecord(value) || !Array.isArray(value.elements)) {
    throw new TypeError(OVERPASS_INVALID_RESPONSE);
  }
  return value.elements.flatMap((element, index) => {
    if (!isRecord(element) || !isElementType(element.type)) {
      throw new TypeError(`Invalid Overpass element at index ${index}`);
    }
    const id = element.id;
    if (!isFiniteNumber(id) || !Number.isSafeInteger(id) || id <= 0) {
      throw new TypeError(`Invalid Overpass element ID at index ${index}`);
    }
    const props = parseTags(element.tags, index);
    const position = elementPosition(element, index);
    if (!position) return [];
    return [
      {
        lon: position.lon,
        lat: position.lat,
        props,
        osmRef: `${element.type}/${id}`,
        ...(position.bounds ? { bounds: position.bounds } : {}),
      },
    ];
  });
}

function elementPosition(
  element: Record<string, unknown>,
  index: number,
): { lon: number; lat: number; bounds?: BBox } | null {
  if (element.lat !== undefined || element.lon !== undefined) {
    if (!isValidLat(element.lat) || !isValidLon(element.lon)) {
      throw new TypeError(`Invalid WGS84 coordinate at Overpass element ${index}`);
    }
    return { lon: element.lon, lat: element.lat };
  }
  if (element.bounds !== undefined) {
    const bounds = parseBounds(element.bounds);
    if (!bounds) {
      throw new TypeError(`Invalid bounds at Overpass element ${index}`);
    }
    const [minLon, minLat, maxLon, maxLat] = bounds;
    return { lon: (minLon + maxLon) / 2, lat: (minLat + maxLat) / 2, bounds };
  }
  if (element.center !== undefined) {
    if (
      !isRecord(element.center) ||
      !isValidLat(element.center.lat) ||
      !isValidLon(element.center.lon)
    ) {
      throw new TypeError(`Invalid center at Overpass element ${index}`);
    }
    return { lon: element.center.lon, lat: element.center.lat };
  }
  return null;
}

function parseBounds(value: unknown): BBox | null {
  if (!isRecord(value)) return null;
  const { minlon, minlat, maxlon, maxlat } = value;
  if (
    !isValidLon(minlon) ||
    !isValidLat(minlat) ||
    !isValidLon(maxlon) ||
    !isValidLat(maxlat) ||
    minlon > maxlon ||
    minlat > maxlat
  ) {
    return null;
  }
  return [minlon, minlat, maxlon, maxlat];
}

function parseTags(value: unknown, index: number): Record<string, unknown> {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    throw new TypeError(`Invalid tags at Overpass element ${index}`);
  }
  for (const tagValue of Object.values(value)) {
    if (typeof tagValue !== "string") {
      throw new TypeError(`Invalid tags at Overpass element ${index}`);
    }
  }
  return value;
}

function validateBbox(bbox: BBox): void {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  if (
    !isValidLon(minLon) ||
    !isValidLat(minLat) ||
    !isValidLon(maxLon) ||
    !isValidLat(maxLat) ||
    minLon > maxLon ||
    minLat > maxLat
  ) {
    throw new TypeError("Invalid WGS84 bounding box");
  }
}

function isElementType(value: unknown): value is "node" | "way" | "relation" {
  return value === "node" || value === "way" || value === "relation";
}
