import assert from "node:assert/strict";
import test from "node:test";
import { findingsToCsv, findingsToGeoJson } from "../src/export";
import { buildFindings } from "../src/findings";
import { dataset, official, osm, pair, result } from "./fixtures";

const findings = buildFindings(
  result({
    missingInOsm: [
      { official: official(49, { name: '=HYPERLINK("x"),1' }), nearest: null },
    ],
    needsTagging: [
      pair(official(49.1, { name: "Bahnhof" }), osm(1, 49.1, { capacity: "4" }), [
        { key: "covered", expected: "yes" },
        { key: "capacity", expected: "9", osmValue: "4" },
      ]),
    ],
  }),
);

test("CSV states the gaps, and names cannot run as spreadsheet formulas", () => {
  const lines = findingsToCsv(findings, dataset, "City").split("\r\n");
  assert.match(lines[0], /^result,name,lat,lon,/);
  assert.match(lines[1], /^missingInOsm,"'=HYPERLINK\(""x""\),1",49,8\.4,/);
  assert.match(lines[2], /node\/1,https:\/\/www\.openstreetmap\.org\/node\/1,8,/);
  assert.match(lines[2], /covered=yes,"capacity: OSM=4, official=9"/);
  assert.equal(lines.length, 4);
});

test("GeoJSON carries the same facts at the finding's position", () => {
  const { features } = findingsToGeoJson(findings, dataset, "City");
  assert.deepEqual(features[1].geometry.coordinates, [8.4, 49.1]);
  assert.equal(features[1].properties?.missing_tags, "covered=yes");
  assert.equal(features[1].properties?.attribution, "City");
});
