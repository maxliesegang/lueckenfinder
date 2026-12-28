import { RESULT_BUCKET_IDS, type ResultBucketId } from "./result-buckets";
import type { ConflationResult } from "./types";
import { isRecord } from "./validation";

const STORAGE_KEY = "lueckenfinder:checks";
const PAYLOAD_VERSION = 1;

export type BucketCounts = Record<ResultBucketId, number>;

/** What the overview remembers about a dataset's last comparison. */
export interface CheckSummary {
  counts: BucketCounts;
  /** ISO timestamp of the comparison. */
  checkedAt: string;
}

export type CheckSummaries = Record<string, CheckSummary>;

export function countBuckets(result: ConflationResult): BucketCounts {
  return Object.fromEntries(
    RESULT_BUCKET_IDS.map((id) => [id, result[id].length]),
  ) as BucketCounts;
}

/** Every official record lands in exactly one bucket other than `onlyInOsm`. */
export function officialCount(counts: BucketCounts): number {
  return (
    counts.matched + counts.needsTagging + counts.valueConflicts + counts.missingInOsm
  );
}

/** Share of official records found in OSM, whatever their tags, from 0 to 1. */
export function coverage(counts: BucketCounts): number {
  const total = officialCount(counts);
  return total === 0 ? 0 : (total - counts.missingInOsm) / total;
}

/**
 * Remembered counts are a convenience that the next comparison rebuilds, so an
 * unreadable entry is simply dropped.
 */
export function parseCheckSummaries(raw: string | null): CheckSummaries {
  if (!raw) return {};
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return {};
  }
  if (
    !isRecord(payload) ||
    payload.version !== PAYLOAD_VERSION ||
    !isRecord(payload.checks)
  ) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(payload.checks).filter((entry): entry is [string, CheckSummary] =>
      isCheckSummary(entry[1]),
    ),
  );
}

export function loadCheckSummaries(): CheckSummaries {
  try {
    return parseCheckSummaries(localStorage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
}

export function saveCheckSummaries(checks: CheckSummaries): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: PAYLOAD_VERSION, checks }),
    );
  } catch {
    // Remembering the last comparison is optional.
  }
}

function isCheckSummary(value: unknown): value is CheckSummary {
  if (!isRecord(value) || !isRecord(value.counts)) return false;
  const { counts, checkedAt } = value;
  return (
    typeof checkedAt === "string" &&
    !Number.isNaN(Date.parse(checkedAt)) &&
    RESULT_BUCKET_IDS.every((id) => {
      const count = counts[id];
      return typeof count === "number" && Number.isInteger(count) && count >= 0;
    })
  );
}
