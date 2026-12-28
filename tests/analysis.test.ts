import assert from "node:assert/strict";
import test from "node:test";
import {
  additionalOsmTags,
  distanceBins,
  districtCounts,
  medianDistance,
  officialFields,
  tagAgreement,
} from "../src/analysis";
import { dataset, official, osm, pair, result } from "./fixtures";

test("tag agreement counts only records whose source states the tag", () => {
  const agreement = tagAgreement(
    result({
      matched: [pair(official(49, { stellplaetze: 4 }), osm(1, 49, { capacity: "4" }))],
      needsTagging: [
        pair(official(49, { dach: "yes" }), osm(2, 49), [
          { key: "covered", expected: "yes" },
        ]),
      ],
      valueConflicts: [
        pair(official(49, { stellplaetze: 9 }), osm(3, 49, { capacity: "4" }), [
          { key: "capacity", expected: "9", osmValue: "4" },
        ]),
      ],
    }),
    dataset,
  );
  assert.deepEqual(agreement, [
    { key: "capacity", same: 1, missing: 0, differs: 1 },
    { key: "covered", same: 0, missing: 1, differs: 0 },
    { key: "amenity", same: 3, missing: 0, differs: 0 },
  ]);
});

test("distance bins cover every pair up to the radius exactly once", () => {
  const pairs = [0, 5, 5.1, 10, 30].map((distance) =>
    pair(official(49), osm(1, 49), [], distance),
  );
  assert.deepEqual(distanceBins(pairs, 30), [
    { from: 0, to: 5, count: 2 },
    { from: 5, to: 10, count: 2 },
    { from: 10, to: 20, count: 0 },
    { from: 20, to: 30, count: 1 },
  ]);
  assert.deepEqual(distanceBins(pairs.slice(0, 1), 3), [{ from: 0, to: 3, count: 1 }]);
  assert.equal(medianDistance(pairs), 5.1);
  assert.equal(medianDistance(pairs.slice(0, 2)), 2.5);
  assert.equal(medianDistance([]), null);
});

test("field usage names what each side holds and how it is used", () => {
  const compared = result({
    matched: [
      pair(
        official(49, { name: "A", stellplaetze: 4 }),
        osm(1, 49, { capacity: "4", operator: "KVV" }),
      ),
    ],
    missingInOsm: [{ official: official(49, { name: "B" }), nearest: null }],
  });
  assert.deepEqual(officialFields(compared, dataset), [
    { key: "name", filled: 2, tags: [] },
    { key: "stellplaetze", filled: 1, tags: ["capacity"] },
  ]);
  assert.deepEqual(additionalOsmTags(compared, dataset), [
    { key: "operator", filled: 1, tags: [] },
  ]);
});

test("districts appear only when the source names them nearly everywhere", () => {
  const missing = (stadtteil?: string) => ({
    official: official(49, stadtteil ? { stadtteil } : {}),
    nearest: null,
  });
  const matched = [pair(official(49, { stadtteil: "Durlach" }), osm(1, 49))];
  assert.deepEqual(
    districtCounts(
      result({ matched, missingInOsm: [missing("Durlach"), missing("Neureut")] }),
    ),
    [
      { name: "Durlach", total: 2, missing: 1 },
      { name: "Neureut", total: 1, missing: 1 },
    ],
  );
  assert.deepEqual(
    districtCounts(result({ matched, missingInOsm: [missing("Neureut"), missing()] })),
    [],
  );
});
