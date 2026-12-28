import assert from "node:assert/strict";
import test from "node:test";
import {
  countBuckets,
  coverage,
  officialCount,
  parseCheckSummaries,
} from "../src/check-summaries";
import { official, osm, pair, result } from "./fixtures";

const counts = countBuckets(
  result({
    matched: [pair(official(49), osm(1, 49))],
    needsTagging: [pair(official(49), osm(2, 49))],
    missingInOsm: [{ official: official(49), nearest: null }],
    onlyInOsm: [osm(3, 49), osm(4, 49)],
  }),
);

test("coverage counts official records only, whatever their tags", () => {
  assert.equal(officialCount(counts), 3);
  assert.equal(coverage(counts), 2 / 3);
  assert.equal(coverage(countBuckets(result())), 0);
});

test("stored summaries are validated entry by entry", () => {
  const good = { counts, checkedAt: "2026-12-28T12:00:00.000Z" };
  const stored = (checks: unknown, version = 1) => JSON.stringify({ version, checks });
  assert.deepEqual(
    parseCheckSummaries(
      stored({
        good,
        negative: { ...good, counts: { ...counts, matched: -1 } },
        incomplete: { ...good, counts: { matched: 1 } },
        undated: { ...good, checkedAt: "soon" },
      }),
    ),
    { good },
  );
  assert.deepEqual(parseCheckSummaries(stored({ good }, 2)), {});
  assert.deepEqual(parseCheckSummaries("{"), {});
  assert.deepEqual(parseCheckSummaries(null), {});
});
