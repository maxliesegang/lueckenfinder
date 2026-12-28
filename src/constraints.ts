// Numeric limits shared by the loaders and the UI that reports them.

/**
 * Guards for city packs loaded from somewhere we do not control. They exist to
 * bound work and storage, not to judge content — a legitimate city pack is a
 * few kilobytes of JSON with a handful of datasets.
 */
export const MAX_PACK_BYTES = 512 * 1024;
export const MAX_PACK_DATASETS = 100;
export const MAX_IMPORTED_PACKS = 20;

/**
 * Bounds for one official dataset, cached or live. Generous on purpose: portals
 * are slow and a city's full export runs to a few megabytes. They stop a
 * request that never ends or a response that would exhaust the tab.
 */
export const OFFICIAL_TIMEOUT_MS = 60_000;
export const MAX_OFFICIAL_BYTES = 50 * 1024 * 1024;

/** Bounds for the spatial match radius the comparison engine accepts. */
export const MIN_MATCH_RADIUS_M = 1;
export const DEFAULT_MATCH_RADIUS_M = 100;
export const MAX_MATCH_RADIUS_M = 2_000;
export const MATCH_RADIUS_ERROR = "Match radius must be between 1 and 2,000 metres.";

/** The radius a dataset is compared at unless the user changes it. */
export function datasetMatchRadiusM(
  dataset: { matchRadiusM?: number } | undefined,
): number {
  return dataset?.matchRadiusM ?? DEFAULT_MATCH_RADIUS_M;
}

export function isValidMatchRadiusM(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_MATCH_RADIUS_M &&
    value <= MAX_MATCH_RADIUS_M
  );
}
