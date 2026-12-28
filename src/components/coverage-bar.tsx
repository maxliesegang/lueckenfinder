import { type BucketCounts, officialCount } from "../check-summaries";
import { useI18n } from "../hooks/use-i18n";
import { RESULT_BUCKETS, type ResultBucketId } from "../result-buckets";

/** From settled to open. OSM-only objects are not part of the official list. */
const SEGMENTS = [
  "matched",
  "needsTagging",
  "valueConflicts",
  "missingInOsm",
] as const satisfies readonly ResultBucketId[];

/** How the official records split up, as one stacked bar. */
export function CoverageBar({ counts }: { counts: BucketCounts }) {
  const { t, formatNumber } = useI18n();
  const total = officialCount(counts);
  const label = SEGMENTS.map(
    (id) => `${t(RESULT_BUCKETS[id].nameKey)}: ${formatNumber(counts[id])}`,
  );
  return (
    <span className="coverage-bar" role="img" aria-label={label.join(", ")}>
      {SEGMENTS.map(
        (id, index) =>
          counts[id] > 0 && (
            <span
              key={id}
              data-bucket={id}
              title={label[index]}
              style={{ flexGrow: counts[id] / total }}
            />
          ),
      )}
    </span>
  );
}
