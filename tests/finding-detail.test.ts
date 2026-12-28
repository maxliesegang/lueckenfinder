import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FindingDetail } from "../src/components/finding-detail";
import { buildFindings } from "../src/findings";
import { setLanguage } from "../src/i18n";
import type { ConflationResult, Dataset } from "../src/types";
import { dataset, official, osm, pair, result } from "./fixtures";

function render(parts: Partial<ConflationResult>, entry: Dataset = dataset): string {
  const [finding] = buildFindings(result(parts));
  return renderToStaticMarkup(
    createElement(FindingDetail, {
      finding,
      dataset: entry,
      index: 0,
      total: 1,
      onStep: () => {},
      onClose: () => {},
      onCopy: () => {},
    }),
  );
}

test("a missing record names the nearest OSM object and why it did not match", () => {
  setLanguage("en");
  const record = official(49, { name: "Rack", stellplaetze: 24 });
  const html = render({
    missingInOsm: [
      {
        official: record,
        nearest: { osm: osm(42, 49.001), distanceM: 111.2, reason: "claimed" },
      },
    ],
  });
  assert.match(html, /Nearest OSM object: 111 m away/);
  assert.match(html, /already belongs to another official record/);
  assert.match(html, /openstreetmap\.org\/node\/42/);
  assert.match(html, /amenity=bicycle_parking\ncapacity=24/);

  assert.match(
    render({ missingInOsm: [{ official: record, nearest: null }] }),
    /no similar OSM object nearby/,
  );
});

test("record values are escaped and only web addresses become links", () => {
  setLanguage("en");
  const html = render({
    missingInOsm: [
      {
        official: official(49, {
          name: "<b>Rack</b>",
          "addr:street": "Marktplatz",
          "addr:housenumber": "1",
          link: "https://example.test/rack",
          other: "javascript:alert(1)",
        }),
        nearest: null,
      },
    ],
  });
  assert.match(html, /&lt;b&gt;Rack&lt;\/b&gt;/);
  assert.match(html, /Marktplatz 1/);
  assert.match(html, /href="https:\/\/example\.test\/rack"/);
  assert.doesNotMatch(html, /href="javascript:/);
});

test("a distant pair is flagged", () => {
  setLanguage("en");
  const close = pair(official(49), osm(1, 49));
  assert.doesNotMatch(render({ matched: [close] }), /That is a lot/);
  assert.match(
    render({ matched: [{ ...close, distanceM: 80, distant: true }] }),
    /80 m apart\. That is a lot/,
  );
});

test("gaps show both sides, open ones first, without declaring a winner", () => {
  setLanguage("en");
  const html = render({
    needsTagging: [
      pair(
        official(49, { stellplaetze: 24, dach: "yes" }),
        osm(1, 49, { capacity: "12" }),
        [
          { key: "capacity", expected: "24", osmValue: "12" },
          { key: "covered", expected: "yes" },
        ],
      ),
    ],
  });
  const states = [...html.matchAll(/data-state="(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(states, ["differs", "missing", "same"]);
  assert.match(html, /<code>capacity<\/code><\/th><td>24<\/td><td>12<\/td>/);
  assert.match(html, /<code>covered<\/code><\/th><td>yes<\/td><td>missing<\/td>/);
});

test("an OSM-only object is only worth a review for a complete source", () => {
  setLanguage("en");
  const parts = { onlyInOsm: [osm(1, 49)] };
  assert.match(render(parts), /Check before changing anything/);
  assert.match(render(parts, { ...dataset, exhaustive: false }), /usually fine/);
});

test("labels follow the selected language", () => {
  setLanguage("de");
  const html = render({ onlyInOsm: [osm(10, 49, { wheelchair: true })] });
  assert.match(html, /Nur in OSM/);
  assert.match(html, /Rollstuhl/);
  assert.match(html, /<dd>ja<\/dd>/);
  assert.match(html, /Koordinaten/);
  setLanguage("en");
});
