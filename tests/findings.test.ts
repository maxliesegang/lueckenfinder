import assert from "node:assert/strict";
import test from "node:test";
import { buildFindings, filterFindings, sortFindings } from "../src/findings";
import { createResultBucketVisibility } from "../src/result-buckets";
import { official, osm, pair, result } from "./fixtures";

const everything = {
  visibility: createResultBucketVisibility(),
  search: "",
  tagKey: null,
};

test("findings cover all buckets and prefer the official name and position", () => {
  const findings = buildFindings(
    result({
      missingInOsm: [{ official: official(49, { name: "Rathaus" }), nearest: null }],
      matched: [pair(official(49.1, { parkhaus_name: "Mitte" }), osm(1, 49.2))],
      onlyInOsm: [osm(2, 49.3)],
    }),
  );

  assert.deepEqual(
    findings.map(({ id, bucket, title, point }) => [id, bucket, title, point.lat]),
    [
      ["49.000000,8.400000", "missingInOsm", "Rathaus", 49],
      ["49.100000,8.400000", "matched", "Mitte", 49.1],
      ["node/2", "onlyInOsm", null, 49.3],
    ],
  );
});

test("a record keeps its id when a fix in OSM moves it to another bucket", () => {
  const record = official(49, { name: "Rathaus" });
  const [before] = buildFindings(
    result({ missingInOsm: [{ official: record, nearest: null }] }),
  );
  const [after] = buildFindings(result({ matched: [pair(record, osm(1, 49))] }));
  assert.equal(before.id, after.id);
});

test("records at the same position get distinct ids", () => {
  const missing = { official: official(49), nearest: null };
  const ids = buildFindings(result({ missingInOsm: [missing, missing] })).map(
    ({ id }) => id,
  );
  assert.equal(new Set(ids).size, 2);
});

test("filters combine buckets, words from either source, and an open tag", () => {
  const findings = buildFindings(
    result({
      needsTagging: [
        pair(official(49, { name: "Bahnhof Süd" }), osm(1, 49, { operator: "KVV" }), [
          { key: "covered", expected: "yes" },
        ]),
        pair(official(49.1, { name: "Bahnhof Nord" }), osm(2, 49.1), [
          { key: "capacity", expected: "4" },
        ]),
      ],
      onlyInOsm: [osm(3, 49.2, { name: "Bahnhof West" })],
    }),
  );
  const titles = (filter: Partial<typeof everything> | { tagKey: string }) =>
    filterFindings(findings, { ...everything, ...filter }).map(({ title }) => title);

  assert.equal(titles({}).length, 3);
  assert.deepEqual(titles({ search: "bahnhof kvv" }), ["Bahnhof Süd"]);
  assert.deepEqual(titles({ search: "node/3" }), ["Bahnhof West"]);
  assert.deepEqual(titles({ tagKey: "capacity" }), ["Bahnhof Nord"]);
  assert.deepEqual(
    titles({ visibility: { ...everything.visibility, needsTagging: false } }),
    ["Bahnhof West"],
  );
});

test("sorting works by name, result and distance, with unnamed objects last", () => {
  const findings = buildFindings(
    result({
      missingInOsm: [{ official: official(49.3, { name: "Weg 10" }), nearest: null }],
      onlyInOsm: [osm(1, 49.1), osm(2, 49.2, { name: "Weg 9" })],
    }),
  );
  const ids = (
    ...args: Parameters<typeof sortFindings> extends [unknown, ...infer R] ? R : never
  ) => sortFindings(findings, ...args).map(({ id }) => id);

  assert.deepEqual(ids("name", "de"), ["node/2", "49.300000,8.400000", "node/1"]);
  assert.deepEqual(ids("bucket", "de"), ["49.300000,8.400000", "node/2", "node/1"]);
  assert.deepEqual(ids("distance", "de", { lat: 49, lon: 8.4 }), [
    "node/1",
    "node/2",
    "49.300000,8.400000",
  ]);
});
