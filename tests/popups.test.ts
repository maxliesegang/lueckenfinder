import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { setLanguage } from "../src/i18n";
import { gapPopup, matchedPopup, missingPopup, reviewPopup } from "../src/popups";
import type { Dataset, DatasetPoint, PointMatch } from "../src/types";

const dataset: Dataset = {
  id: "test",
  label: "Test dataset",
  source: "custom",
  geojsonUrl: "https://example.test/data.geojson",
  overpassQuery: 'node["amenity"="toilets"]({{bbox}});',
  attribution: "Test source",
  tagMapping: {
    fixed: { amenity: "toilets" },
  },
};

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function countOpenDetails(html: string): number {
  return html.match(/<details class="detail-card" open(?:=""|)>/g)?.length ?? 0;
}

test("missing popups name the nearest OSM object and why it did not match", () => {
  setLanguage("en");
  const official: DatasetPoint = { lat: 49, lon: 8, props: { name: "Rack" } };
  const nearby: DatasetPoint = {
    lat: 49.001,
    lon: 8,
    props: { amenity: "bicycle_parking" },
    osmRef: "node/42",
  };

  const html = renderToStaticMarkup(
    missingPopup(
      { official, nearest: { osm: nearby, distanceM: 111.2, reason: "claimed" } },
      dataset,
    ),
  );

  assert.match(html, /Nearest OSM candidate, 111.2 m away/);
  assert.match(html, /already matched to another official record/);
  assert.match(html, /openstreetmap\.org\/node\/42/);
  // Both records stay collapsed; the summary line carries the finding.
  assert.equal(countOpenDetails(html), 1);

  const alone = renderToStaticMarkup(
    missingPopup({ official, nearest: null }, dataset),
  );
  assert.match(alone, /No OSM object from this comparison nearby/);
});

test("distant pairs carry a warning badge and hint", () => {
  setLanguage("en");
  const pair = { ...pairWithGaps([]), distanceM: 80, distant: true };

  const html = renderToStaticMarkup(matchedPopup(pair));

  assert.match(html, /dist-badge dist-badge--far/);
  assert.match(html, /Far apart for a pair/);
  assert.doesNotMatch(
    renderToStaticMarkup(matchedPopup(pairWithGaps([]))),
    /Far apart/,
  );
});

test("missing popups prioritize readable object details", () => {
  setLanguage("en");
  const point: DatasetPoint = {
    lat: 49.0069,
    lon: 8.4037,
    props: {
      name: "Central Toilet",
      gruppenname_de: "Public toilets",
      "addr:street": "Marktplatz",
      "addr:housenumber": "1",
      "addr:postcode": "76131",
      "addr:city": "Karlsruhe",
      operator: "City of Karlsruhe",
      note: "<verify before editing>",
    },
  };

  const html = renderToStaticMarkup(
    missingPopup({ official: point, nearest: null }, dataset),
  );

  assert.match(html, /Official record/);
  assert.match(html, /Central Toilet/);
  assert.match(html, /Address/);
  assert.match(html, /Marktplatz 1, 76131 Karlsruhe/);
  assert.match(html, /City of Karlsruhe/);
  assert.match(html, /&lt;verify before editing&gt;/);
  assert.equal(countOpenDetails(html), 1);
  assert.equal(count(html, '<details class="detail-card">'), 1);
});

test("pair popups show both official and OSM object details", () => {
  setLanguage("en");
  const pair: PointMatch = {
    official: {
      lat: 49.01,
      lon: 8.4,
      props: {
        name: "Covered bike parking",
        art: "Fahrradbox",
        stellplaetze: 24,
      },
    },
    osm: {
      lat: 49.0101,
      lon: 8.4001,
      props: {
        amenity: "bicycle_parking",
        capacity: "12",
        covered: "yes",
      },
      osmRef: "node/123",
    },
    distanceM: 8,
    distant: false,
    attributeGaps: [{ key: "capacity", expected: "24", osmValue: "12" }],
  };

  const html = renderToStaticMarkup(gapPopup(pair));

  assert.match(html, /Official record/);
  assert.match(html, /OSM object/);
  assert.match(html, /Covered bike parking/);
  assert.match(html, /Fahrradbox/);
  assert.match(html, /node\/123/);
  assert.match(html, /capacity/);
  assert.equal(countOpenDetails(html), 1);
  assert.equal(count(html, '<details class="detail-card">'), 1);
  assert.match(
    html,
    /<details class="detail-card" open(?:=""|)>[\s\S]*Official record/,
  );
});

test("a value conflict is shown beside OSM's value, never as the fix", () => {
  setLanguage("en");
  const html = renderToStaticMarkup(
    gapPopup(pairWithGaps([{ key: "capacity", expected: "24", osmValue: "12" }])),
  );

  assert.match(html, /popup--conflict/);
  assert.match(html, /Values differ/);
  assert.match(html, /<td>capacity<\/td><td>12<\/td><td>24<\/td>/);
  assert.doesNotMatch(html, /<strong>24<\/strong>/);
  assert.doesNotMatch(html, /Missing tags/);
});

test("missing tags are the suggestion; differing values stay separate", () => {
  setLanguage("en");
  const html = renderToStaticMarkup(
    gapPopup(
      pairWithGaps([
        { key: "capacity", expected: "24", osmValue: "12" },
        { key: "covered", expected: "yes" },
      ]),
    ),
  );

  assert.match(html, /popup--tagging/);
  assert.match(html, /<td>covered<\/td><td><strong>yes<\/strong><\/td>/);
  // The conflict still shows, in its own table, unhighlighted.
  assert.match(html, /<td>capacity<\/td><td>12<\/td><td>24<\/td>/);
});

function pairWithGaps(attributeGaps: PointMatch["attributeGaps"]): PointMatch {
  return {
    official: { lat: 49.01, lon: 8.4, props: { name: "Bike parking" } },
    osm: {
      lat: 49.0101,
      lon: 8.4001,
      props: { amenity: "bicycle_parking" },
      osmRef: "node/123",
    },
    distanceM: 8,
    distant: false,
    attributeGaps,
  };
}

test("matched popups open the selected side and collapse the counterpart", () => {
  setLanguage("en");
  const pair: PointMatch = {
    official: {
      lat: 49.01,
      lon: 8.4,
      props: { name: "Official bike parking" },
    },
    osm: {
      lat: 49.0101,
      lon: 8.4001,
      props: { amenity: "bicycle_parking" },
      osmRef: "node/123",
    },
    distanceM: 8,
    distant: false,
    attributeGaps: [],
  };

  const html = renderToStaticMarkup(matchedPopup(pair, "osm"));

  assert.equal(countOpenDetails(html), 1);
  assert.match(html, /<details class="detail-card" open(?:=""|)>[\s\S]*OSM object/);
  assert.match(
    html,
    /<summary class="detail-heading">[\s\S]*OSM object[\s\S]*node\/123/,
  );
});

test("popup detail labels follow the selected language", () => {
  setLanguage("de");
  const html = renderToStaticMarkup(
    reviewPopup({
      lat: 49,
      lon: 8,
      props: { name: "Beispiel", wheelchair: true },
      osmRef: "way/10",
    }),
  );

  assert.match(html, /OSM-Objekt/);
  assert.match(html, /Rollstuhl/);
  assert.match(html, /ja/);
  assert.match(html, /Koordinaten/);

  setLanguage("en");
});
