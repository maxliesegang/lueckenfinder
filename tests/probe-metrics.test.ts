import assert from "node:assert/strict";
import test from "node:test";
import { formatTopGaps, probeMetrics, probeSignals } from "../scripts/probe-metrics";
import type {
  ConflationResult,
  Dataset,
  DatasetPoint,
  PointMatch,
  TagGap,
} from "../src/types";

const at: DatasetPoint = { lon: 8, lat: 49, props: {} };

function pair(attributeGaps: TagGap[], distant = false): PointMatch {
  return { official: at, osm: at, distanceM: 1, distant, attributeGaps };
}

function result(partial: Partial<ConflationResult>): ConflationResult {
  return {
    matched: [],
    missingInOsm: [],
    onlyInOsm: [],
    needsTagging: [],
    valueConflicts: [],
    ...partial,
  };
}

/** The drinking-water topic as it was before fountains became a strict branch. */
const oldDrinkingWater: Dataset = {
  id: "ka-drinking-water",
  label: "Drinking water",
  geojsonUrl: "https://example.org/water.geojson",
  attribution: "Example",
  source: "preset",
  osmSelector: { tags: { amenity: "drinking_water" } },
  broadSelector: { tags: { drinking_water: "yes" } },
};

test("probe metrics count gaps by kind, distant pairs and nearest reasons", () => {
  const metrics = probeMetrics(
    result({
      matched: [pair([], true)],
      needsTagging: [
        pair([
          { key: "operator", expected: "Stadt" },
          { key: "capacity", expected: "20", osmValue: "10" },
        ]),
      ],
      valueConflicts: [pair([{ key: "capacity", expected: "8", osmValue: "6" }], true)],
      missingInOsm: [
        { official: at, nearest: null },
        { official: at, nearest: { osm: at, distanceM: 4, reason: "criteria" } },
        { official: at, nearest: { osm: at, distanceM: 40, reason: "claimed" } },
      ],
    }),
  );

  assert.equal(metrics.distantPairs, 2);
  assert.deepEqual(metrics.nearest, {
    claimed: 1,
    beyondRadius: 0,
    criteria: 1,
    none: 1,
  });
  assert.deepEqual(metrics.gaps, [
    { key: "capacity", missing: 0, differing: 2 },
    { key: "operator", missing: 1, differing: 0 },
  ]);
  assert.equal(formatTopGaps(metrics.gaps), "`capacity` ≠2, `operator` +1");
  assert.equal(formatTopGaps([]), "—");
});

test("conflicts on a key the strict selector requires are signalled", () => {
  // What the probe saw in Karlsruhe: fountains asked to become drinking_water.
  const metrics = probeMetrics(
    result({
      valueConflicts: Array.from({ length: 11 }, () =>
        pair([{ key: "amenity", expected: "drinking_water", osmValue: "fountain" }]),
      ),
    }),
  );

  const signals = probeSignals(oldDrinkingWater, metrics);
  assert.equal(signals.length, 1);
  assert.match(signals[0]?.message ?? "", /11 value conflict\(s\) on `amenity`/);
  assert.match(signals[0]?.message ?? "", /anyOf/);
});

test("a stray conflict on a required key is a finding, not a pattern", () => {
  const metrics = probeMetrics(
    result({
      valueConflicts: [
        pair([{ key: "amenity", expected: "drinking_water", osmValue: "fountain" }]),
        pair([{ key: "amenity", expected: "drinking_water", osmValue: "fountain" }]),
      ],
    }),
  );
  assert.deepEqual(probeSignals(oldDrinkingWater, metrics), []);
});

test("conflicts on mapped attributes are ordinary findings, not signals", () => {
  const metrics = probeMetrics(
    result({
      valueConflicts: [pair([{ key: "capacity", expected: "20", osmValue: "10" }])],
    }),
  );
  assert.deepEqual(probeSignals(oldDrinkingWater, metrics), []);
});

test("nearby objects outside the criteria are signalled", () => {
  const metrics = probeMetrics(
    result({
      missingInOsm: [
        { official: at, nearest: { osm: at, distanceM: 3, reason: "criteria" } },
      ],
    }),
  );
  const signals = probeSignals(oldDrinkingWater, metrics);
  assert.equal(signals.length, 1);
  assert.match(signals[0]?.message ?? "", /1 record\(s\) reported missing/);
});
