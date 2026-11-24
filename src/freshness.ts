import type { ComparisonFreshness } from "./comparison";
import { formatDateTime, t } from "./i18n";

/**
 * The legend's account of how current a comparison is. A mapper re-checking a
 * fix needs the OSM line: an edit made after it cannot show yet. An official
 * fallback copy is worth saying out loud, because it means the source broke.
 * Anything unknown is left out rather than guessed.
 */
export function freshnessLines(freshness: ComparisonFreshness): string[] {
  const lines: string[] = [];
  if (freshness.osmBase !== null) {
    lines.push(t("freshness.osm", { time: formatDateTime(freshness.osmBase) }));
  }
  const official = freshness.official;
  if (official.kind === "live" || official.kind === "build") {
    lines.push(t("freshness.official", { time: formatDateTime(official.fetchedAt) }));
  } else if (official.kind === "fallback") {
    lines.push(t("freshness.officialFallback"));
  }
  return lines;
}
