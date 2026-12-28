import assert from "node:assert/strict";
import test from "node:test";
import { freshnessLines } from "../src/freshness";
import { setLanguage } from "../src/i18n";
import { oldestOsmBase, parseOsmBase } from "../src/overpass";

test("the Overpass database timestamp is read leniently", () => {
  assert.equal(
    parseOsmBase({
      osm3s: { timestamp_osm_base: "2026-11-24T09:58:41Z" },
      elements: [],
    }),
    "2026-11-24T09:58:41.000Z",
  );
  // Informational only: anything unusable is unknown, never an error.
  for (const value of [
    { elements: [] },
    { osm3s: {} },
    { osm3s: { timestamp_osm_base: "soon" } },
    { osm3s: { timestamp_osm_base: 1 } },
    null,
  ]) {
    assert.equal(parseOsmBase(value), null);
  }
});

test("several responses report the oldest timestamp they share", () => {
  assert.equal(
    oldestOsmBase(["2026-11-24T10:00:00.000Z", null, "2026-11-24T09:00:00.000Z"]),
    "2026-11-24T09:00:00.000Z",
  );
  assert.equal(oldestOsmBase([null, null]), null);
  assert.equal(oldestOsmBase([]), null);
});

test("freshness lines say what is known and leave the rest out", () => {
  setLanguage("en");
  const osmBase = "2026-11-24T09:58:00.000Z";
  const fetchedAt = "2026-11-01T04:17:00.000Z";

  const full = freshnessLines({ osmBase, official: { kind: "build", fetchedAt } });
  assert.equal(full.length, 2);
  assert.match(full[0] ?? "", /^OSM data as of .*2026/);
  assert.match(full[1] ?? "", /^Official data fetched .*2026/);

  assert.deepEqual(freshnessLines({ osmBase: null, official: { kind: "fallback" } }), [
    "Official data: stored copy, because the source was unreachable when this site was built",
  ]);
  assert.deepEqual(
    freshnessLines({ osmBase: null, official: { kind: "unknown" } }),
    [],
  );
});
