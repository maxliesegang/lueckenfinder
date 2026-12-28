import { pointDistrict, scalarValue } from "./detail-fields";
import { expectedTags, isMissingTag } from "./tag-matching";
import type { ConflationResult, Dataset, DatasetPoint, PointMatch } from "./types";

/** How often OSM and the official record agree on one expected tag. */
export interface TagAgreement {
  key: string;
  same: number;
  missing: number;
  differs: number;
}

export interface FieldUsage {
  key: string;
  /** Number of objects carrying the field. */
  filled: number;
  /** For official fields: the OSM tags derived from it. */
  tags: string[];
}

export interface DistanceBin {
  from: number;
  to: number;
  count: number;
}

export interface DistrictCount {
  name: string;
  total: number;
  missing: number;
}

const DISTANCE_EDGES = [0, 5, 10, 20, 50, 100, 200, 500, 1_000, 2_000];
/** Below this share a district column says more about its gaps than the city. */
const DISTRICT_MIN_FILLED = 0.8;

export function resultPairs(result: ConflationResult): PointMatch[] {
  return [...result.matched, ...result.needsTagging, ...result.valueConflicts];
}

/** Agreement per expected tag over all pairs, the most open ones first. */
export function tagAgreement(
  result: ConflationResult,
  dataset: Dataset,
): TagAgreement[] {
  const byKey = new Map<string, TagAgreement>();
  for (const pair of resultPairs(result)) {
    const gaps = new Map(pair.attributeGaps.map((gap) => [gap.key, gap]));
    for (const key of Object.keys(expectedTags(pair.official, dataset))) {
      const entry = byKey.get(key) ?? { key, same: 0, missing: 0, differs: 0 };
      const gap = gaps.get(key);
      if (!gap) entry.same++;
      else if (isMissingTag(gap)) entry.missing++;
      else entry.differs++;
      byKey.set(key, entry);
    }
  }
  const open = (entry: TagAgreement) => entry.missing + entry.differs;
  return [...byKey.values()].sort(
    (a, b) => open(b) - open(a) || a.key.localeCompare(b.key),
  );
}

/** Distances between paired positions, binned up to the match radius. */
export function distanceBins(
  pairs: readonly PointMatch[],
  matchRadiusM: number,
): DistanceBin[] {
  const edges = [...DISTANCE_EDGES.filter((edge) => edge < matchRadiusM), matchRadiusM];
  return edges.slice(1).map((to, index) => {
    const from = edges[index];
    const count = pairs.filter(
      ({ distanceM }) =>
        distanceM <= to && (index === 0 ? distanceM >= from : distanceM > from),
    ).length;
    return { from, to, count };
  });
}

export function medianDistance(pairs: readonly PointMatch[]): number | null {
  if (pairs.length === 0) return null;
  const sorted = pairs.map((pair) => pair.distanceM).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Tags OSM holds on paired objects that the official data does not supply. */
export function additionalOsmTags(
  result: ConflationResult,
  dataset: Dataset,
): FieldUsage[] {
  const pairs = resultPairs(result);
  const expected = new Set(
    pairs.flatMap((pair) => Object.keys(expectedTags(pair.official, dataset))),
  );
  return fieldUsage(pairs.map((pair) => pair.osm)).filter(
    ({ key }) => !expected.has(key),
  );
}

/** The official source's columns: how complete they are and what they feed. */
export function officialFields(
  result: ConflationResult,
  dataset: Dataset,
): FieldUsage[] {
  const tagsByField = new Map<string, string[]>();
  for (const [tag, rule] of Object.entries(dataset.tagMapping?.fromProps ?? {})) {
    const field = typeof rule === "string" ? rule : rule.property;
    tagsByField.set(field, [...(tagsByField.get(field) ?? []), tag]);
  }
  return fieldUsage(officialPoints(result)).map((usage) => ({
    ...usage,
    tags: tagsByField.get(usage.key) ?? [],
  }));
}

/** Gaps per district, when the source names one for nearly every record. */
export function districtCounts(result: ConflationResult): DistrictCount[] {
  const districts = new Map<string, DistrictCount>();
  const missing = new Set(result.missingInOsm.map((entry) => entry.official));
  const points = officialPoints(result);
  let filled = 0;
  for (const point of points) {
    const name = pointDistrict(point);
    if (name === null) continue;
    filled++;
    const entry = districts.get(name) ?? { name, total: 0, missing: 0 };
    entry.total++;
    if (missing.has(point)) entry.missing++;
    districts.set(name, entry);
  }
  if (districts.size < 2 || filled < points.length * DISTRICT_MIN_FILLED) return [];
  return [...districts.values()]
    .filter((entry) => entry.missing > 0)
    .sort((a, b) => b.missing - a.missing || b.total - a.total);
}

function officialPoints(result: ConflationResult): DatasetPoint[] {
  return [
    ...resultPairs(result).map((pair) => pair.official),
    ...result.missingInOsm.map((entry) => entry.official),
  ];
}

function fieldUsage(points: readonly DatasetPoint[]): FieldUsage[] {
  const filled = new Map<string, number>();
  for (const point of points) {
    for (const [key, value] of Object.entries(point.props)) {
      if (scalarValue(value) !== null) filled.set(key, (filled.get(key) ?? 0) + 1);
    }
  }
  return [...filled]
    .map(([key, count]) => ({ key, filled: count, tags: [] }))
    .sort((a, b) => b.filled - a.filled || a.key.localeCompare(b.key));
}
