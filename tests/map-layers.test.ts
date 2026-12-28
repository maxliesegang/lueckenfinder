import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFindings } from "../src/findings";
import {
  findingFeatures,
  osmEndFeatures,
  overlayLayers,
  pairLineFeatures,
  selectionFeatures,
} from "../src/map-layers";
import { RESULT_BUCKET_IDS, RESULT_BUCKETS } from "../src/result-buckets";
import { official, osm, pair, result } from "./fixtures";

const [missing, matched, onlyInOsm] = buildFindings(
  result({
    missingInOsm: [
      {
        official: official(49),
        nearest: { osm: osm(9, 49.01), distanceM: 40, reason: "claimed" },
      },
    ],
    matched: [pair(official(49.1), osm(1, 49.2))],
    onlyInOsm: [osm(2, 49.3)],
  }),
);
const findings = [missing, matched, onlyInOsm];

test("every finding is a marker that knows its id and bucket", () => {
  const { features } = findingFeatures(findings);
  assert.deepEqual(
    features.map(({ properties }) => [properties?.id, properties?.bucket]),
    findings.map(({ id, bucket }) => [id, bucket]),
  );
  // Open findings are drawn over settled ones.
  assert.ok(features[0].properties?.order > features[1].properties?.order);
});

test("only pairs get an OSM end and a connecting line", () => {
  const [end, ...others] = osmEndFeatures(findings).features;
  assert.equal(others.length, 0);
  assert.equal(end.properties?.id, matched.id);
  assert.deepEqual(pairLineFeatures(findings).features[0].geometry, {
    type: "LineString",
    coordinates: [
      [8.4, 49.1],
      [8.4, 49.2],
    ],
  });
});

test("a selection includes the object the finding is compared to", () => {
  const kinds = (finding: (typeof findings)[number] | undefined) =>
    selectionFeatures(finding).features.map(({ geometry }) => geometry.type);
  assert.deepEqual(kinds(missing), ["Point", "Point", "LineString"]);
  assert.deepEqual(kinds(matched), ["Point", "Point", "LineString"]);
  assert.deepEqual(kinds(onlyInOsm), ["Point"]);
  assert.deepEqual(kinds(undefined), []);
});

test("both themes colour every bucket", () => {
  for (const theme of ["light", "dark"] as const) {
    const paint = JSON.stringify(overlayLayers(theme));
    for (const id of RESULT_BUCKET_IDS) {
      assert.ok(paint.includes(`"${id}","${RESULT_BUCKETS[id].color[theme]}"`));
    }
  }
});
