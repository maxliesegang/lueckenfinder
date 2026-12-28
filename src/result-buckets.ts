import type { TranslationKey } from "./i18n";
import type { ResolvedTheme } from "./theme";
import type { ConflationResult, DatasetDefinition } from "./types";

export const RESULT_BUCKET_IDS = [
  "missingInOsm",
  "needsTagging",
  "valueConflicts",
  "matched",
  "onlyInOsm",
] as const satisfies readonly (keyof ConflationResult)[];

export type ResultBucketId = (typeof RESULT_BUCKET_IDS)[number];
export type ResultBucketVisibility = Record<ResultBucketId, boolean>;

interface ResultBucketMetadata<Id extends ResultBucketId> {
  id: Id;
  /** Marker colours; distinguishable with colour vision deficiencies as well. */
  color: Record<ResolvedTheme, `#${string}`>;
  nameKey: TranslationKey;
  meaningKey: TranslationKey;
  todoKey: TranslationKey;
}

export const RESULT_BUCKETS = {
  missingInOsm: {
    id: "missingInOsm",
    color: { light: "#d03b3b", dark: "#e66767" },
    nameKey: "bucket.missing.name",
    meaningKey: "bucket.missing.meaning",
    todoKey: "bucket.missing.todo",
  },
  needsTagging: {
    id: "needsTagging",
    color: { light: "#eda100", dark: "#cc9200" },
    nameKey: "bucket.needsTagging.name",
    meaningKey: "bucket.needsTagging.meaning",
    todoKey: "bucket.needsTagging.todo",
  },
  valueConflicts: {
    id: "valueConflicts",
    color: { light: "#4a3aa7", dark: "#6f52cc" },
    nameKey: "bucket.valueConflicts.name",
    meaningKey: "bucket.valueConflicts.meaning",
    todoKey: "bucket.valueConflicts.todo",
  },
  matched: {
    id: "matched",
    color: { light: "#1baf7a", dark: "#12a37c" },
    nameKey: "bucket.matched.name",
    meaningKey: "bucket.matched.meaning",
    todoKey: "bucket.matched.todo",
  },
  onlyInOsm: {
    id: "onlyInOsm",
    color: { light: "#2a78d6", dark: "#3f97e8" },
    nameKey: "bucket.onlyInOsm.name",
    meaningKey: "bucket.onlyInOsm.meaning",
    todoKey: "bucket.onlyInOsm.todo",
  },
} as const satisfies {
  [Id in keyof ConflationResult]: ResultBucketMetadata<Id>;
};

export const RESULT_BUCKET_LIST = RESULT_BUCKET_IDS.map((id) => RESULT_BUCKETS[id]);

export function createResultBucketVisibility(visible = true): ResultBucketVisibility {
  return Object.fromEntries(
    RESULT_BUCKET_IDS.map((id) => [id, visible]),
  ) as ResultBucketVisibility;
}

/**
 * Whether a dataset's official export claims to list every object of its kind.
 * Sources are exhaustive unless they say otherwise, so this is the one place
 * that default is spelled out.
 */
export function isExhaustiveSource(
  dataset: Pick<DatasetDefinition, "exhaustive"> | undefined,
): boolean {
  return dataset?.exhaustive !== false;
}

/**
 * Which buckets a fresh comparison shows: what someone can act on. Matches are
 * hidden unless there is nothing else, and `onlyInOsm` is hidden for a source
 * that is not a complete list, where those objects are expected rather than
 * findings.
 */
export function initialResultBucketVisibility(
  dataset: Pick<DatasetDefinition, "exhaustive"> | undefined,
  counts?: Record<ResultBucketId, number>,
): ResultBucketVisibility {
  const visibility = createResultBucketVisibility();
  visibility.onlyInOsm = isExhaustiveSource(dataset);
  visibility.matched =
    counts !== undefined &&
    RESULT_BUCKET_IDS.every(
      (id) => id === "matched" || !visibility[id] || counts[id] === 0,
    );
  return visibility;
}
