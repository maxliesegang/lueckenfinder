import { pointAddress, pointDistrict, pointTitle, scalarValue } from "./detail-fields";
import { haversineMeters } from "./geo";
import {
  RESULT_BUCKET_IDS,
  type ResultBucketId,
  type ResultBucketVisibility,
} from "./result-buckets";
import type {
  ConflationResult,
  DatasetPoint,
  NearestOsmCandidate,
  PointMatch,
} from "./types";

/** One row of the result list and one marker on the map. */
export interface Finding {
  /**
   * Stable across reruns: the official position, or the OSM reference. An
   * object that was just fixed keeps its id while it changes buckets.
   */
  id: string;
  bucket: ResultBucketId;
  title: string | null;
  /** Address or district, unless the title already says it. */
  place: string | null;
  /** Where the finding is shown: the official position where there is one. */
  point: DatasetPoint;
  official?: DatasetPoint;
  osm?: DatasetPoint;
  pair?: PointMatch;
  /** For records missing in OSM: the closest object that was not a match. */
  nearest?: NearestOsmCandidate | null;
  searchText: string;
}

export type FindingSort = "bucket" | "name" | "distance";

export interface Position {
  lon: number;
  lat: number;
}

export interface FindingFilter {
  visibility: ResultBucketVisibility;
  search: string;
  /** Only findings where this OSM tag is missing or differs. */
  tagKey: string | null;
}

export function buildFindings(result: ConflationResult): Finding[] {
  const usedIds = new Set<string>();

  function finding(
    bucket: ResultBucketId,
    parts: Pick<Finding, "official" | "osm" | "pair" | "nearest">,
  ): Finding {
    const { official, osm } = parts;
    const point = (official ?? osm) as DatasetPoint;
    const title =
      (official && pointTitle(official)) ?? (osm ? pointTitle(osm) : null) ?? null;
    const place =
      [pointAddress(point), pointDistrict(point)].find(
        (candidate) => candidate !== null && candidate !== title,
      ) ?? null;
    return {
      ...parts,
      id: uniqueId(
        official ? positionId(official) : (point.osmRef ?? positionId(point)),
      ),
      bucket,
      title,
      place,
      point,
      searchText: [official, osm].flatMap(searchValues).join("\n").toLowerCase(),
    };
  }

  function uniqueId(base: string): string {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}~${n}`;
    usedIds.add(id);
    return id;
  }

  const pairs = (bucket: "needsTagging" | "valueConflicts" | "matched") =>
    result[bucket].map((pair) =>
      finding(bucket, { official: pair.official, osm: pair.osm, pair }),
    );

  return [
    ...result.missingInOsm.map(({ official, nearest }) =>
      finding("missingInOsm", { official, nearest }),
    ),
    ...pairs("needsTagging"),
    ...pairs("valueConflicts"),
    ...pairs("matched"),
    ...result.onlyInOsm.map((osm) => finding("onlyInOsm", { osm })),
  ];
}

export function filterFindings(
  findings: readonly Finding[],
  { visibility, search, tagKey }: FindingFilter,
): Finding[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return findings.filter(
    (finding) =>
      visibility[finding.bucket] &&
      words.every((word) => finding.searchText.includes(word)) &&
      (tagKey === null ||
        finding.pair?.attributeGaps.some((gap) => gap.key === tagKey) === true),
  );
}

export function sortFindings(
  findings: readonly Finding[],
  sort: FindingSort,
  locale: string,
  origin: Position | null = null,
): Finding[] {
  if (sort === "distance" && origin) {
    return findings
      .map((finding) => ({ finding, distance: distanceFrom(origin, finding) }))
      .sort((a, b) => a.distance - b.distance)
      .map(({ finding }) => finding);
  }
  const collator = new Intl.Collator(locale, { numeric: true });
  const byName = (a: Finding, b: Finding) =>
    // Unnamed objects are the least useful rows, so they go last.
    Number(a.title === null) - Number(b.title === null) ||
    collator.compare(a.title ?? a.id, b.title ?? b.id);
  const byBucket = (a: Finding, b: Finding) =>
    RESULT_BUCKET_IDS.indexOf(a.bucket) - RESULT_BUCKET_IDS.indexOf(b.bucket);
  return [...findings].sort((a, b) =>
    sort === "name" ? byName(a, b) : byBucket(a, b) || byName(a, b),
  );
}

export function distanceFrom(origin: Position, { point }: Finding): number {
  return haversineMeters(origin.lon, origin.lat, point.lon, point.lat);
}

function positionId(point: DatasetPoint): string {
  return `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;
}

function searchValues(point: DatasetPoint | undefined): string[] {
  if (!point) return [];
  return [
    ...(point.osmRef ? [point.osmRef] : []),
    ...Object.values(point.props).flatMap((value) => scalarValue(value) ?? []),
  ];
}
