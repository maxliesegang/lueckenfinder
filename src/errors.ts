/**
 * User-facing failure messages outside the city-pack flow (those live in
 * pack-errors.ts). Like the pack messages, they live in one dependency-free
 * module so `i18n.ts` can key its translation table off the same constants the
 * throwing code uses — a renamed message then cannot silently fall back to
 * untranslated English.
 */
export const CLIPBOARD_UNAVAILABLE =
  "Clipboard access is not available in this browser.";
export const DATASET_INVALID = "Invalid dataset definition";
export const OFFICIAL_NO_POINTS = "Official dataset has no valid points.";
/** No response at all. Browsers do not reveal whether CORS was the reason. */
export const OFFICIAL_UNREACHABLE =
  "The official source could not be reached. If this is a custom source, " +
  "the server may not allow direct browser access (CORS).";
export const OFFICIAL_TIMEOUT = "Official data request timed out";
export const OFFICIAL_TOO_LARGE = "Official data is too large";
export const OFFICIAL_NOT_JSON = "Official data is not JSON";
export const OFFICIAL_NOT_FEATURE_COLLECTION =
  "Official data is not a GeoJSON FeatureCollection";
export const OFFICIAL_NO_FEATURES = "GeoJSON FeatureCollection has no features array";
export const OVERPASS_TIMEOUT = "Overpass request timed out";
export const OVERPASS_INVALID_RESPONSE = "Invalid Overpass JSON response";
export const BROAD_QUERY_FAILED =
  "The relaxed OSM query failed, so some missing items may only need tags.";
export const BOUNDARY_UNAVAILABLE =
  "The city boundary could not be loaded, so OSM-only results may include objects outside the city.";
export const OFFICIAL_TRUNCATED =
  "The official source returned only part of its data, so some results may be wrong.";

/** Thrown for a non-2xx official response; the status is translated separately. */
export function officialRequestFailed(status: number): string {
  return `Official data request failed with ${status}.`;
}
