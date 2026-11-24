// Pure quality metrics for the topic probe (scripts/audit-topics.ts --probe).
//
// Bucket counts say how much moved; these say why a result may be wrong. Each
// metric is cheap to read off a ConflationResult, and the two signals below are
// the shapes real topic bugs have taken: the drinking-water topic once asked
// mappers to retag correct `amenity=fountain` objects, which showed up as value
// conflicts on a key its strict selector requires.

import { selectorFixedTags } from "../src/osm-selector";
import { isMissingTag } from "../src/tag-matching";
import type { ConflationResult, Dataset, NearestOsmCandidate } from "../src/types";

export interface GapCount {
  key: string;
  /** Pairs where OSM lacks the tag. */
  missing: number;
  /** Pairs where OSM has the key with a different value. */
  differing: number;
}

export interface ProbeMetrics {
  /** Pairs flagged as far apart for the radius (see conflate.ts). */
  distantPairs: number;
  /** Why each record missing from OSM was not matched to its nearest object. */
  nearest: Record<NearestOsmCandidate["reason"] | "none", number>;
  /** Gap counts per key, most frequent first. */
  gaps: GapCount[];
}

/**
 * Conflicts on a required key below this count are ordinary findings — one bay
 * tagged differently — rather than the systematic pattern a topic bug leaves
 * (the fountain case produced 11 in one city).
 */
export const REQUIRED_KEY_CONFLICT_THRESHOLD = 3;

export interface ProbeSignal {
  datasetId: string;
  message: string;
}

export function probeMetrics(result: ConflationResult): ProbeMetrics {
  const pairs = [...result.matched, ...result.needsTagging, ...result.valueConflicts];

  const nearest: ProbeMetrics["nearest"] = {
    claimed: 0,
    beyondRadius: 0,
    criteria: 0,
    none: 0,
  };
  for (const missing of result.missingInOsm) {
    nearest[missing.nearest?.reason ?? "none"] += 1;
  }

  const gapsByKey = new Map<string, GapCount>();
  for (const pair of pairs) {
    for (const gap of pair.attributeGaps) {
      const count = gapsByKey.get(gap.key) ?? {
        key: gap.key,
        missing: 0,
        differing: 0,
      };
      if (isMissingTag(gap)) count.missing += 1;
      else count.differing += 1;
      gapsByKey.set(gap.key, count);
    }
  }
  const gaps = [...gapsByKey.values()].sort(
    (a, b) =>
      b.missing + b.differing - (a.missing + a.differing) || a.key.localeCompare(b.key),
  );

  return {
    distantPairs: pairs.filter((pair) => pair.distant).length,
    nearest,
    gaps,
  };
}

/**
 * Findings worth a reviewer's attention. Heuristics, not errors: each names a
 * pattern a topic bug produces, and the reviewer decides whether this is one.
 */
export function probeSignals(dataset: Dataset, metrics: ProbeMetrics): ProbeSignal[] {
  const signals: ProbeSignal[] = [];
  const required = selectorFixedTags(dataset.osmSelector);

  for (const gap of metrics.gaps) {
    if (
      gap.differing >= REQUIRED_KEY_CONFLICT_THRESHOLD &&
      Object.hasOwn(required, gap.key)
    ) {
      signals.push({
        datasetId: dataset.id,
        message:
          `${gap.differing} value conflict(s) on \`${gap.key}\`, which the strict ` +
          `selector requires as \`${gap.key}=${required[gap.key]}\`. The relaxed ` +
          "pass may be matching an accepted alternative tagging; if so, make it an " +
          "`anyOf` branch of the strict selector.",
      });
    }
  }

  if (metrics.nearest.criteria > 0) {
    signals.push({
      datasetId: dataset.id,
      message:
        `${metrics.nearest.criteria} record(s) reported missing have an OSM object ` +
        "within the radius that fails the criteria without lacking an expected tag. " +
        "Usually a tag only an `anyOf` branch requires is absent; check whether the " +
        "topic should expect it, or the objects simply need it.",
    });
  }

  return signals;
}

/** "capacity ≠24 +3, operator +11": the most frequent gap keys, compactly. */
export function formatTopGaps(gaps: readonly GapCount[], limit = 3): string {
  if (gaps.length === 0) return "—";
  return gaps
    .slice(0, limit)
    .map((gap) => {
      const parts = [
        gap.differing > 0 ? `≠${gap.differing}` : "",
        gap.missing > 0 ? `+${gap.missing}` : "",
      ].filter(Boolean);
      return `\`${gap.key}\` ${parts.join(" ")}`;
    })
    .join(", ");
}
