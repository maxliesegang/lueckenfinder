import assert from "node:assert/strict";
import { test } from "node:test";
import { conflate } from "../src/conflate";
import { haversineMeters } from "../src/geo";
import type { Dataset, DatasetPoint } from "../src/types";

const EARTH_RADIUS_M = 6_371_008.8;

function point(
  id: string,
  northM: number,
  props: Record<string, unknown> = {},
  osmRef?: string,
): DatasetPoint {
  return {
    lon: 0,
    lat: ((northM / EARTH_RADIUS_M) * 180) / Math.PI,
    props: { id, ...props },
    osmRef,
  };
}

function testDataset(fixed: Record<string, string> = {}): Dataset {
  return {
    id: "test",
    label: "Test",
    source: "custom",
    geojsonUrl: "",
    overpassQuery: "",
    attribution: "",
    tagMapping: { fixed },
  };
}

test("maximizes cardinality instead of taking the closest pair greedily", () => {
  const official = [point("a", 0), point("b", -80)];
  const osm = [point("x", -30, {}, "node/1"), point("y", 100, {}, "node/2")];

  const result = conflate(official, osm, testDataset(), 120);

  assert.equal(result.matched.length, 2);
  assert.deepEqual(
    result.matched.map(({ official: o, osm: m }) => [o.props.id, m.props.id]),
    [
      ["a", "y"],
      ["b", "x"],
    ],
  );
  assert.deepEqual(result.missingInOsm, []);
  assert.deepEqual(result.onlyInOsm, []);
});

test("minimizes total distance and resolves equal-cost assignments deterministically", () => {
  const official = [point("a", 0), point("b", 100)];
  const osm = [point("x", 40, {}, "node/1"), point("y", 60, {}, "node/2")];

  const minimum = conflate(official, osm, testDataset(), 100);
  assert.deepEqual(
    minimum.matched.map(({ official: o, osm: m }) => [o.props.id, m.props.id]),
    [
      ["a", "x"],
      ["b", "y"],
    ],
  );

  const tiedOfficial = [point("a", 0), point("b", 0)];
  const tiedOsm = [point("x", 10, {}, "node/1"), point("y", 10, {}, "node/2")];
  const assignments = Array.from({ length: 5 }, () =>
    conflate(tiedOfficial, tiedOsm, testDataset(), 20).matched.map(
      ({ official: o, osm: m }) => [o.props.id, m.props.id],
    ),
  );
  for (const assignment of assignments.slice(1)) {
    assert.deepEqual(assignment, assignments[0]);
  }
});

test("includes a match exactly on the radius boundary", () => {
  const official = point("official", 0);
  const boundary = point("boundary", 100, {}, "node/1");
  assert.ok(
    haversineMeters(official.lon, official.lat, boundary.lon, boundary.lat) <= 100,
  );

  const atBoundary = conflate([official], [boundary], testDataset(), 100);
  assert.equal(atBoundary.matched.length, 1);

  const outside = point("outside", 100.001, {}, "node/2");
  const beyondBoundary = conflate([official], [outside], testDataset(), 100);
  assert.equal(beyondBoundary.matched.length, 0);
  assert.deepEqual(beyondBoundary.missingInOsm, [
    {
      official,
      nearest: { osm: outside, distanceM: 100, reason: "beyondRadius" },
    },
  ]);
});

test("does not claim an OSM ref again through broad matching", () => {
  const official = [point("strict", 0), point("other", 100)];
  const strictOsm = [point("strict-osm", 0, { amenity: "bench" }, "node/1")];
  const broadOsm = [point("same-logical-osm", 100, {}, "node/1")];

  const result = conflate(
    official,
    strictOsm,
    testDataset({ amenity: "bench" }),
    20,
    broadOsm,
  );

  assert.equal(result.matched.length, 1);
  assert.deepEqual(result.needsTagging, []);
  assert.deepEqual(
    result.missingInOsm.map((missing) => missing.official),
    [official[1]],
  );
});

const capacityMapping: Dataset = {
  ...testDataset({ amenity: "bicycle_parking" }),
  tagMapping: {
    fixed: { amenity: "bicycle_parking" },
    fromProps: { capacity: "spaces", operator: "betreiber" },
  },
};

test("a strict match that only disagrees on a value is a conflict, not a fix", () => {
  const official = point("official", 0, { spaces: 20 });
  const osm = point("osm", 0, { amenity: "bicycle_parking", capacity: "10" }, "node/1");

  const result = conflate([official], [osm], capacityMapping, 20);

  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.needsTagging, []);
  assert.equal(result.valueConflicts.length, 1);
  assert.deepEqual(result.valueConflicts[0].attributeGaps, [
    { key: "capacity", expected: "20", osmValue: "10" },
  ]);
});

test("any missing tag makes a pair a tagging suggestion, conflicts included", () => {
  const official = point("official", 0, { spaces: 20, betreiber: "Stadt" });
  const osm = point("osm", 0, { amenity: "bicycle_parking", capacity: "10" }, "node/1");

  const result = conflate([official], [osm], capacityMapping, 20);

  assert.deepEqual(result.valueConflicts, []);
  assert.equal(result.needsTagging.length, 1);
  assert.deepEqual(result.needsTagging[0].attributeGaps, [
    { key: "capacity", expected: "20", osmValue: "10" },
    { key: "operator", expected: "Stadt", osmValue: undefined },
  ]);
});

test("a relaxed match with a different primary tag is never offered as a fix", () => {
  // The relaxed pass found a bench where the official record implies a seat:
  // retagging it is a judgement call, so it lands with the conflicts.
  const official = point("official", 0);
  const broadOsm = point("broad", 0, { amenity: "seat" }, "node/1");

  const result = conflate([official], [], testDataset({ amenity: "bench" }), 20, [
    broadOsm,
  ]);

  assert.deepEqual(result.needsTagging, []);
  assert.deepEqual(result.missingInOsm, []);
  assert.equal(result.valueConflicts.length, 1);
});

test("duplicate broad results cannot be claimed by two officials", () => {
  const official = [point("a", 0), point("b", 10)];
  const broadOsm = [
    point("first-copy", 5, {}, "node/1"),
    point("second-copy", 5, {}, "node/1"),
  ];

  const result = conflate(
    official,
    [],
    testDataset({ amenity: "bench" }),
    20,
    broadOsm,
  );

  assert.equal(result.needsTagging.length, 1);
  assert.equal(result.missingInOsm.length, 1);
  assert.equal(result.needsTagging[0].osm.osmRef, "node/1");
});

test("leaves zero-gap broad matches missing", () => {
  const official = point("official", 0);
  const broadOsm = point("broad", 0, { amenity: "bench" }, "node/1");

  const result = conflate([official], [], testDataset({ amenity: "bench" }), 20, [
    broadOsm,
  ]);

  assert.deepEqual(result.needsTagging, []);
  // Right there, but nothing for the mapper to add: the popup says so.
  assert.deepEqual(result.missingInOsm, [
    { official, nearest: { osm: broadOsm, distanceM: 0, reason: "criteria" } },
  ]);
});

test("a missing record names an object already paired with its neighbour", () => {
  const official = [point("a", 0), point("b", 10)];
  const osm = point("osm", 2, { amenity: "bench" }, "node/1");

  const result = conflate(official, [osm], testDataset({ amenity: "bench" }), 20);

  assert.equal(result.matched.length, 1);
  assert.deepEqual(result.missingInOsm, [
    { official: official[1], nearest: { osm, distanceM: 8, reason: "claimed" } },
  ]);
});

test("the nearest-candidate search stops at three match radii", () => {
  const official = point("official", 0);
  const near = conflate(
    [official],
    [point("osm", 59, {}, "node/1")],
    testDataset(),
    20,
  );
  const far = conflate([official], [point("osm", 61, {}, "node/1")], testDataset(), 20);

  assert.equal(near.missingInOsm[0].nearest?.reason, "beyondRadius");
  assert.equal(far.missingInOsm[0].nearest, null);
});

test("an official point inside a large OSM area matches it at 0 m", () => {
  // A playground 300 m long: its centre is 140 m from the official point, which
  // lies inside it. Measured centre to centre, a 100 m radius missed it.
  const official = point("official", 10);
  const area: DatasetPoint = {
    ...point("area", 150, { leisure: "playground" }, "way/1"),
    bounds: [-0.001, point("s", 0).lat, 0.001, point("n", 300).lat],
  };

  const result = conflate(
    [official],
    [area],
    testDataset({ leisure: "playground" }),
    100,
  );

  assert.equal(result.matched.length, 1);
  assert.equal(result.matched[0].distanceM, 0);
  assert.equal(result.matched[0].distant, false);
  assert.deepEqual(result.onlyInOsm, []);
});

test("distance to an area is measured to its edge from outside", () => {
  const area: DatasetPoint = {
    ...point("area", 0, {}, "way/1"),
    bounds: [-0.001, point("s", 0).lat, 0.001, point("n", 100).lat],
  };
  const official = point("official", 160);

  const result = conflate([official], [area], testDataset(), 100);

  // 60 m past the northern edge, though 110 m from the centre.
  assert.equal(result.matched.length, 1);
  assert.equal(Math.round(result.matched[0].distanceM), 60);
});

test("pairs in the outer half of the radius are flagged as distant", () => {
  const official = [point("close", 0), point("far", 1_000)];
  const osm = [
    point("osm-close", 50, {}, "node/1"),
    point("osm-far", 1_051, {}, "node/2"),
  ];

  const result = conflate(official, osm, testDataset(), 100);

  assert.deepEqual(
    result.matched.map((pair) => [pair.distanceM, pair.distant]),
    [
      [50, false],
      [51, true],
    ],
  );
});
