import { haversineMeters } from "./geo";
import { assignPoints } from "./matching";
import { findTagGaps, isMissingTag } from "./tag-matching";
import type {
  ConflationResult,
  Dataset,
  DatasetPoint,
  MissingInOsm,
  NearestOsmCandidate,
  PointMatch,
} from "./types";

/**
 * A pair further apart than this share of the match radius is flagged. The
 * live probe puts the median true pair within a few metres for most Karlsruhe
 * datasets, so the outer half of the radius holds the doubtful ones: a wrong
 * pairing, or a position that is off on one side.
 */
const DISTANT_MATCH_FRACTION = 0.5;

/**
 * How far, in match radii, to look for the nearest OSM object of an unmatched
 * record. Wide enough to catch an object placed a little off, narrow enough
 * that the "nearest" is still plausibly the same thing.
 */
const NEAREST_SEARCH_RADII = 3;

interface OsmPointGroup {
  point: DatasetPoint;
  originalIndices: number[];
}

/**
 * Compare official points against OSM points and split into five buckets:
 *   - matched:        official has a fully tagged OSM object within radius
 *   - missingInOsm:   official with no OSM match       -> add to OSM
 *   - onlyInOsm:      OSM with no official match       -> review (maybe stale)
 *   - needsTagging:   nearby OSM object lacks a tag    -> add tags
 *   - valueConflicts: nearby OSM object differs only in values -> verify
 *
 * Both strict and broad matching maximize the number of one-to-one matches,
 * then minimize their total distance.
 *
 * @param broadOsm Optional broader OSM result set (relaxed tag filter). Points
 *   whose osmRef appears in the strict `osm` array are excluded from broad
 *   matching so an object is never counted twice.
 */
export function conflate(
  official: DatasetPoint[],
  osm: DatasetPoint[],
  dataset: Dataset,
  matchRadiusM: number,
  broadOsm?: DatasetPoint[],
): ConflationResult {
  const radius = matchRadiusM;
  const strictGroups = groupOsmPoints(osm);
  const strictAssignments = assignPoints(
    official,
    strictGroups.map((group) => group.point),
    radius,
  );

  const officialMatched = new Array<boolean>(official.length).fill(false);
  const osmClaimed = new Array<boolean>(osm.length).fill(false);
  /** Every distinct OSM object either query returned, and which are paired. */
  const candidates = strictGroups.map((group) => group.point);
  const claimed = new Set<DatasetPoint>();
  const buckets: Record<PairBucket, PointMatch[]> = {
    matched: [],
    needsTagging: [],
    valueConflicts: [],
  };

  for (const assignment of strictAssignments) {
    officialMatched[assignment.leftIndex] = true;
    for (const originalIndex of strictGroups[assignment.rightIndex].originalIndices) {
      osmClaimed[originalIndex] = true;
    }

    const officialPoint = official[assignment.leftIndex];
    const osmPoint = strictGroups[assignment.rightIndex].point;
    claimed.add(osmPoint);
    const pair = createPointMatch(
      officialPoint,
      osmPoint,
      assignment.distanceM,
      dataset,
      radius,
    );
    buckets[pairBucket(pair)].push(pair);
  }

  const missingInOsmFlags = official.map((_, oi) => !officialMatched[oi]);
  const onlyInOsm = osm.filter((_, mi) => !osmClaimed[mi]);

  if (broadOsm && broadOsm.length > 0) {
    const strictOsmRefs = new Set(osm.map((point) => point.osmRef).filter(isDefined));
    const strictOsmPoints = new Set(osm);
    const broadGroups = groupOsmPoints(broadOsm, strictOsmRefs, strictOsmPoints);
    candidates.push(...broadGroups.map((group) => group.point));
    const unmatchedOfficialIndices = official
      .map((_, oi) => oi)
      .filter((oi) => missingInOsmFlags[oi]);
    const unmatchedOfficial = unmatchedOfficialIndices.map((oi) => official[oi]);

    const broadAssignments = assignPoints(
      unmatchedOfficial,
      broadGroups.map((group) => group.point),
      radius,
      (officialPoint, osmPoint) =>
        findTagGaps(officialPoint, osmPoint, dataset).length > 0,
    );

    for (const assignment of broadAssignments) {
      const officialIndex = unmatchedOfficialIndices[assignment.leftIndex];
      const officialPoint = official[officialIndex];
      const osmPoint = broadGroups[assignment.rightIndex].point;
      claimed.add(osmPoint);
      const pair = createPointMatch(
        officialPoint,
        osmPoint,
        assignment.distanceM,
        dataset,
        radius,
      );

      missingInOsmFlags[officialIndex] = false;
      buckets[pairBucket(pair)].push(pair);
    }
  }

  const missingInOsm: MissingInOsm[] = official
    .filter((_, oi) => missingInOsmFlags[oi])
    .map((point) => ({
      official: point,
      nearest: nearestCandidate(point, candidates, claimed, radius),
    }));
  return { ...buckets, missingInOsm, onlyInOsm };
}

/**
 * The closest OSM object to an unmatched record, and why it is not its match.
 * Unmatched records are the minority, so a linear scan is cheaper than an
 * index here.
 */
function nearestCandidate(
  official: DatasetPoint,
  candidates: readonly DatasetPoint[],
  claimed: ReadonlySet<DatasetPoint>,
  radius: number,
): NearestOsmCandidate | null {
  let nearest: DatasetPoint | undefined;
  let nearestDistance = radius * NEAREST_SEARCH_RADII;
  for (const candidate of candidates) {
    const distance = haversineMeters(
      official.lon,
      official.lat,
      candidate.lon,
      candidate.lat,
    );
    if (distance <= nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  if (!nearest) return null;

  return {
    osm: nearest,
    distanceM: roundDistance(nearestDistance),
    reason: claimed.has(nearest)
      ? "claimed"
      : nearestDistance > radius
        ? "beyondRadius"
        : "criteria",
  };
}

type PairBucket = "matched" | "needsTagging" | "valueConflicts";

/**
 * A pair with any missing tag needs tagging, even if a value also differs:
 * adding a tag is the actionable part. Only a pair whose every gap is a
 * disagreement is a value conflict.
 */
function pairBucket(pair: PointMatch): PairBucket {
  if (pair.attributeGaps.length === 0) return "matched";
  return pair.attributeGaps.some(isMissingTag) ? "needsTagging" : "valueConflicts";
}

function groupOsmPoints(
  points: DatasetPoint[],
  excludedRefs: ReadonlySet<string> = new Set(),
  excludedPoints: ReadonlySet<DatasetPoint> = new Set(),
): OsmPointGroup[] {
  const groups: OsmPointGroup[] = [];
  const groupByRef = new Map<string, number>();
  const groupByPoint = new Map<DatasetPoint, number>();

  points.forEach((point, originalIndex) => {
    if (
      excludedPoints.has(point) ||
      (point.osmRef !== undefined && excludedRefs.has(point.osmRef))
    ) {
      return;
    }

    const existingGroup =
      point.osmRef === undefined
        ? groupByPoint.get(point)
        : groupByRef.get(point.osmRef);
    if (existingGroup !== undefined) {
      groups[existingGroup].originalIndices.push(originalIndex);
      return;
    }

    const groupIndex = groups.length;
    groups.push({ point, originalIndices: [originalIndex] });
    if (point.osmRef === undefined) {
      groupByPoint.set(point, groupIndex);
    } else {
      groupByRef.set(point.osmRef, groupIndex);
    }
  });

  return groups;
}

function createPointMatch(
  official: DatasetPoint,
  osm: DatasetPoint,
  distanceM: number,
  dataset: Dataset,
  radius: number,
): PointMatch {
  return {
    official,
    osm,
    distanceM: roundDistance(distanceM),
    distant: distanceM > radius * DISTANT_MATCH_FRACTION,
    attributeGaps: findTagGaps(official, osm, dataset),
  };
}

function roundDistance(distanceM: number): number {
  return Math.round(distanceM * 10) / 10;
}

function isDefined(value: string | undefined): value is string {
  return value !== undefined;
}
