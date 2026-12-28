import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { parseDatasetDefinition } from "../src/dataset-definition";
import {
  addCustomDataset,
  allDatasets,
  decodeShareLink,
  encodeShareLink,
  removeCustomDataset,
} from "../src/datasets";
import { loadOfficial, parseOfficialGeoJson, presetCacheUrl } from "../src/official";
import {
  parseOverpassResponse,
  resetOverpassEndpointPreference,
  runOverpass,
} from "../src/overpass";
import { PRESET_DATASETS } from "../src/presets";
import type { Dataset, DatasetDefinition } from "../src/types";

const STRICT_QUERY = 'node["amenity"="bench"]({{bbox}});';

const definition: DatasetDefinition = {
  id: "custom-test",
  label: "Test dataset",
  geojsonUrl: "https://example.com/data.geojson",
  overpassQuery: STRICT_QUERY,
  attribution: "Example",
  sourceUrl: "https://example.com/source",
};

let storage = new Map<string, string>();
let originalFetch: typeof globalThis.fetch;

beforeEach(() => {
  storage = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: {
        href: "https://app.example/",
        hash: "",
      },
    },
  });
  originalFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, "localStorage");
  Reflect.deleteProperty(globalThis, "window");
});

test("dataset definitions are validated and normalized", () => {
  const parsed = parseDatasetDefinition({
    ...definition,
    source: "preset",
    category: "Legacy category",
    ignored: true,
    label: "  Test dataset  ",
  });
  assert.deepEqual(parsed, definition);
  assert.equal(parseDatasetDefinition({ ...definition, overpassQuery: "node;" }), null);
});

test("dataset source URLs are optional but validated when present", () => {
  const { sourceUrl: _sourceUrl, ...withoutSourceUrl } = definition;
  assert.deepEqual(parseDatasetDefinition(withoutSourceUrl), withoutSourceUrl);
  assert.equal(
    parseDatasetDefinition({ ...definition, sourceUrl: "javascript:alert(1)" }),
    null,
  );
});

test("a source is exhaustive unless the definition says otherwise", () => {
  // The default is not written out, so existing payloads keep their shape.
  assert.deepEqual(
    parseDatasetDefinition({ ...definition, exhaustive: true }),
    definition,
  );
  assert.deepEqual(parseDatasetDefinition({ ...definition, exhaustive: false }), {
    ...definition,
    exhaustive: false,
  });
  assert.equal(parseDatasetDefinition({ ...definition, exhaustive: "no" }), null);
});

test("a dataset must state its strict OSM criteria exactly once", () => {
  const { overpassQuery: _query, ...withoutQuery } = definition;
  const selector = { osmSelector: { tags: { amenity: "bench" } } };

  assert.deepEqual(parseDatasetDefinition({ ...withoutQuery, ...selector }), {
    ...withoutQuery,
    ...selector,
  });
  // Neither, or both — both forms would let the query and the expected tags drift.
  assert.equal(parseDatasetDefinition(withoutQuery), null);
  assert.equal(parseDatasetDefinition({ ...definition, ...selector }), null);
  assert.equal(
    parseDatasetDefinition({ ...withoutQuery, osmSelector: { tags: {} } }),
    null,
  );
});

test("raw Overpass bodies that fight the request wrapper are rejected", () => {
  const reject = (overpassQuery: string) =>
    assert.equal(parseDatasetDefinition({ ...definition, overpassQuery }), null);

  reject("[out:json][timeout:90];node({{bbox}});");
  reject("node({{bbox}});out center tags;");
  reject("node({{bbox}});>;");
  // A tag value that merely contains "out" is fine.
  assert.ok(
    parseDatasetDefinition({
      ...definition,
      overpassQuery: 'node["name"="Layout"]({{bbox}});',
    }),
  );
});

test("an unusable stored match radius is ignored, a valid one kept", () => {
  for (const matchRadiusM of [Number.NaN, 0, 50_000, "25"]) {
    assert.deepEqual(
      parseDatasetDefinition({ ...definition, matchRadiusM }),
      definition,
      String(matchRadiusM),
    );
  }
  assert.deepEqual(parseDatasetDefinition({ ...definition, matchRadiusM: 25 }), {
    ...definition,
    matchRadiusM: 25,
  });
});

test("property tag rules are validated and preserved", () => {
  const withRules: DatasetDefinition = {
    ...definition,
    tagMapping: {
      fromProps: {
        capacity: "spaces",
        covered: {
          property: "description",
          extract: "Covered: ([^;]+)",
          values: { ja: "yes", nein: "no" },
        },
        bike_ride: {
          property: "station",
          constant: "yes",
        },
      },
    },
  };

  assert.deepEqual(parseDatasetDefinition(withRules), withRules);
  assert.equal(
    parseDatasetDefinition({
      ...withRules,
      tagMapping: {
        fromProps: {
          covered: { property: "description", extract: "no capture group" },
        },
      },
    }),
    null,
  );
  assert.equal(
    parseDatasetDefinition({
      ...withRules,
      tagMapping: {
        fromProps: {
          covered: { property: "description", extract: "(" },
        },
      },
    }),
    null,
  );
  assert.equal(
    parseDatasetDefinition({
      ...withRules,
      tagMapping: {
        fromProps: {
          bike_ride: {
            property: "station",
            constant: "yes",
            values: { Hauptbahnhof: "train" },
          },
        },
      },
    }),
    null,
  );
});

test("stored datasets use a versioned payload and keep invalid entries out of sight", () => {
  storage.set(
    "lueckenfinder:datasets",
    JSON.stringify([
      definition,
      { ...definition, id: "broken", geojsonUrl: "javascript:alert(1)" },
      { ...definition, id: "second" },
    ]),
  );
  assert.deepEqual(
    allDatasets()
      .filter((dataset) => dataset.source === "custom")
      .map((dataset) => dataset.id),
    ["custom-test", "second"],
  );

  addCustomDataset({ ...definition, id: "third" });
  const stored = storage.get("lueckenfinder:datasets");
  assert.ok(stored);
  const saved = JSON.parse(stored);
  assert.equal(saved.version, 1);
  assert.deepEqual(
    saved.datasets.map((dataset: DatasetDefinition) => dataset.id),
    // The entry that does not validate is not shown, but not erased either.
    ["custom-test", "second", "third", "broken"],
  );
  assert.ok(saved.datasets.every((dataset: object) => !("source" in dataset)));
});

test("saving under the ID of an unreadable stored dataset replaces it", () => {
  const key = "lueckenfinder:datasets";
  const broken = { ...definition, geojsonUrl: "javascript:alert(1)" };
  const other = { ...broken, id: "other" };
  storage.set(key, JSON.stringify({ version: 1, datasets: [broken, other] }));

  addCustomDataset(definition);
  assert.deepEqual(JSON.parse(storage.get(key) ?? "").datasets, [definition, other]);

  removeCustomDataset(definition.id);
  assert.deepEqual(JSON.parse(storage.get(key) ?? "").datasets, [other]);
});

test("share links are versioned, validated, and legacy compatible", () => {
  const url = encodeShareLink(definition);
  assert.equal(new URL(url).searchParams.get("dataset"), definition.id);
  window.location.hash = new URL(url).hash;
  assert.deepEqual(decodeShareLink(), { ...definition, source: "custom" });

  const legacy = base64Url(JSON.stringify(definition));
  window.location.hash = `#d=${legacy}`;
  assert.deepEqual(decodeShareLink(), { ...definition, source: "custom" });

  const invalid = base64Url(
    JSON.stringify({ ...definition, sourceUrl: "file:///tmp" }),
  );
  window.location.hash = `#d=${invalid}`;
  assert.equal(decodeShareLink(), null);
});

test("preset IDs cannot be supplied by custom storage, writes, or shares", () => {
  const collision = { ...definition, id: "ka-glass-containers" };
  storage.set("lueckenfinder:datasets", JSON.stringify([collision]));
  assert.equal(
    allDatasets().filter((dataset) => dataset.id === collision.id).length,
    1,
  );
  assert.throws(() => addCustomDataset(collision), /reserved by a preset/);
  assert.throws(() => encodeShareLink(collision), /reserved by a preset/);
});

test("official GeoJSON rejects malformed and non-WGS84 coordinates", () => {
  assert.deepEqual(
    parseOfficialGeoJson({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [8.4, 49] },
          properties: { name: "A" },
        },
      ],
    }),
    [{ lon: 8.4, lat: 49, props: { name: "A" } }],
  );
  assert.throws(
    () =>
      parseOfficialGeoJson({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [181, 49] },
            properties: {},
          },
        ],
      }),
    /WGS84/,
  );
});

test("non-point GeoJSON uses a stable bounding-box center", () => {
  assert.deepEqual(
    parseOfficialGeoJson({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [
              [8, 49],
              [9, 50],
              [9, 50],
            ],
          },
          properties: {},
        },
      ],
    }),
    [{ lon: 8.5, lat: 49.5, props: {} }],
  );
});

test("preset definitions are valid and have unique IDs", () => {
  assert.equal(
    new Set(PRESET_DATASETS.map((preset) => preset.id)).size,
    PRESET_DATASETS.length,
  );
  for (const { source: _source, cityId: _cityId, ...definition } of PRESET_DATASETS) {
    assert.deepEqual(parseDatasetDefinition(definition), definition);
  }
});

test("preset cache URLs point at shipped static data, filed by city", () => {
  assert.match(
    presetCacheUrl("example-city", "custom-test"),
    /\/presets-data\/example-city\/custom-test\.geojson$/,
  );
});

test("an invalid preset cache falls back to the live source", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    if (calls.length === 1) {
      return Response.json({ nope: true });
    }
    return Response.json({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [8.4, 49] },
          properties: null,
        },
      ],
    });
  };
  const dataset: Dataset = {
    ...definition,
    source: "preset",
    cityId: "example-city",
  };
  const loaded = await loadOfficial(dataset);
  assert.deepEqual(loaded.points, [{ lon: 8.4, lat: 49, props: {} }]);
  assert.equal(loaded.truncation, null);
  // Served live, so it is as fresh as the request.
  assert.equal(loaded.provenance.kind, "live");
  assert.equal(calls.length, 2);
  assert.match(calls[0] ?? "", /\/presets-data\/example-city\/custom-test\.geojson$/);
  assert.equal(calls[1], definition.geojsonUrl);
});

test("a build-time copy reports its age from the city's manifest", async () => {
  const collection = { type: "FeatureCollection", features: [] };
  const serve = (manifest: unknown) => {
    const calls: string[] = [];
    globalThis.fetch = async (input) => {
      calls.push(String(input));
      if (String(input).endsWith("/manifest.json")) {
        return manifest === undefined
          ? new Response("", { status: 404 })
          : Response.json(manifest);
      }
      return Response.json(collection);
    };
    return calls;
  };
  const dataset: Dataset = { ...definition, source: "preset", cityId: "example-city" };

  const calls = serve({ "custom-test": "2026-11-01T04:17:00.000Z" });
  assert.deepEqual((await loadOfficial(dataset)).provenance, {
    kind: "build",
    fetchedAt: "2026-11-01T04:17:00.000Z",
  });
  assert.match(calls[1] ?? "", /\/presets-data\/example-city\/manifest\.json$/);

  serve({ "custom-test": null });
  assert.deepEqual((await loadOfficial(dataset)).provenance, { kind: "fallback" });

  // No manifest (a dev checkout) or a malformed one: the age is unknown, and
  // the data still loads.
  for (const manifest of [undefined, { "custom-test": "yesterday" }, ["x"]]) {
    serve(manifest);
    assert.deepEqual((await loadOfficial(dataset)).provenance, { kind: "unknown" });
  }
});

test("a preset with no city has no cache file to try", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return Response.json({ type: "FeatureCollection", features: [] });
  };
  // Cache files are filed per city, so without one there is nowhere to look
  // and the live URL is the only option.
  await loadOfficial({ ...definition, source: "preset" });
  assert.deepEqual(calls, [definition.geojsonUrl]);
});

test("Overpass ways and relations are positioned by their bounds", () => {
  const [area] = parseOverpassResponse({
    elements: [
      {
        type: "way",
        id: 7,
        bounds: { minlat: 49, minlon: 8, maxlat: 49.002, maxlon: 8.004 },
        tags: { leisure: "playground" },
      },
    ],
  });
  assert.ok(area);
  assert.deepEqual(area.bounds, [8, 49, 8.004, 49.002]);
  assert.equal(area.osmRef, "way/7");
  // Its position is the middle of its box, as Overpass's own `center` would be.
  assert.ok(Math.abs(area.lon - 8.002) < 1e-9);
  assert.ok(Math.abs(area.lat - 49.001) < 1e-9);
  assert.throws(
    () =>
      parseOverpassResponse({
        elements: [
          {
            type: "way",
            id: 7,
            bounds: { minlat: 49.1, minlon: 8, maxlat: 49, maxlon: 8.1 },
          },
        ],
      }),
    /Invalid bounds/,
  );
});

test("Overpass validates response elements and WGS84 positions", () => {
  assert.deepEqual(
    parseOverpassResponse({
      elements: [
        { type: "node", id: 1, lat: 49, lon: 8.4, tags: { amenity: "bench" } },
        { type: "relation", id: 2 },
      ],
    }),
    [
      {
        lon: 8.4,
        lat: 49,
        props: { amenity: "bench" },
        osmRef: "node/1",
      },
    ],
  );
  assert.throws(
    () =>
      parseOverpassResponse({
        elements: [{ type: "node", id: 1, lat: Infinity, lon: 8.4 }],
      }),
    /WGS84/,
  );
  assert.throws(() => parseOverpassResponse({ elements: "nope" }), /Invalid/);
});

test("Overpass requires a bbox token and forwards cancellation", async () => {
  await assert.rejects(runOverpass('node["amenity"="bench"];', [8, 48, 9, 50]), /bbox/);

  const abort = new AbortController();
  globalThis.fetch = async (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });
  const pending = runOverpass(STRICT_QUERY, [8, 48, 9, 50], {
    signal: abort.signal,
    timeoutMs: 1_000,
  });
  abort.abort(new Error("cancelled"));
  await assert.rejects(pending, /cancelled/);
});

test("Overpass substitutes all bbox tokens in the encoded request", async () => {
  let requestBody = "";
  globalThis.fetch = async (_input, init) => {
    requestBody = String(init?.body);
    return Response.json({ elements: [] });
  };
  await runOverpass("node({{bbox}});\nway({{bbox}});", [8, 48, 9, 50]);
  const query = decodeURIComponent(requestBody.slice("data=".length));
  assert.doesNotMatch(query, /\{\{bbox\}\}/);
  assert.equal(query.match(/48,8,50,9/g)?.length, 2);
  assert.match(query, /out tags bb qt;/);
});

test("Overpass does not retry a deterministic query error", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response("Error:</p><p>parse error</p>", {
      status: 400,
      statusText: "Bad Request",
      headers: { "Content-Type": "text/html" },
    });
  };

  await assert.rejects(runOverpass(STRICT_QUERY, [8, 48, 9, 50]), /parse error/);
  assert.equal(calls, 1);
});

test("Overpass waits and retries a rate-limited endpoint", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return Response.json(
        {},
        {
          status: 429,
          statusText: "Too Many Requests",
          headers: { "Retry-After": "0" },
        },
      );
    }
    return Response.json({ elements: [] });
  };

  assert.deepEqual((await runOverpass(STRICT_QUERY, [8, 48, 9, 50])).points, []);
  assert.equal(calls, 2);
});

test("Overpass retries a transient endpoint failure with bounded backoff", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return Response.json(
        {},
        {
          status: 503,
          statusText: "Service Unavailable",
          headers: { "Retry-After": "0" },
        },
      );
    }
    return Response.json({ elements: [] });
  };

  assert.deepEqual((await runOverpass(STRICT_QUERY, [8, 48, 9, 50])).points, []);
  assert.equal(calls, 2);
});

test("Overpass subdivides a query rejected for its runtime", async () => {
  const bboxes: string[] = [];
  globalThis.fetch = async (_input, init) => {
    const query = decodeURIComponent(String(init?.body).slice("data=".length));
    const bbox = /\(([-\d.,]+)\);/.exec(query)?.[1];
    assert.ok(bbox);
    bboxes.push(bbox);

    if (bboxes.length === 1) {
      return new Response("runtime error: Query timed out in statement", {
        headers: { "Content-Type": "text/html" },
      });
    }
    return Response.json({
      elements: [{ type: "node", id: 1, lat: 49, lon: 8.5 }],
    });
  };

  const { points } = await runOverpass(STRICT_QUERY, [8, 48, 9, 50]);
  assert.deepEqual(bboxes, ["48,8,50,9", "48,8,49,9", "49,8,50,9"]);
  assert.equal(points.length, 1);
  assert.equal(points[0]?.osmRef, "node/1");
});

test("a busy server's timeout moves to the next endpoint instead of tiling", async () => {
  resetOverpassEndpointPreference();
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    const query = decodeURIComponent(String(init?.body).slice("data=".length));
    calls.push(`${new URL(String(input)).host} ${/\(([-\d.,]+)\);/.exec(query)?.[1]}`);
    if (calls.length === 1) {
      return new Response(
        "<p><strong>Error</strong>: runtime error: open64: 0 Success /osm3s_osm_base " +
          "Dispatcher_Client::request_read_and_idx::timeout. The server is probably " +
          "too busy to handle your request.</p>",
        { headers: { "Content-Type": "text/html" } },
      );
    }
    return Response.json({ elements: [] });
  };

  await runOverpass(STRICT_QUERY, [8, 48, 9, 50]);
  // One retry on the same endpoint after the transient refusal, never a split.
  assert.deepEqual(calls, ["overpass-api.de 48,8,50,9", "overpass-api.de 48,8,50,9"]);
});

test("the endpoint that answered last is asked first next time", async () => {
  resetOverpassEndpointPreference();
  const hosts: string[] = [];
  globalThis.fetch = async (input) => {
    const host = new URL(String(input)).host;
    hosts.push(host);
    return host === "overpass-api.de"
      ? new Response("", { status: 503, statusText: "Service Unavailable" })
      : Response.json({ elements: [] });
  };

  await runOverpass(STRICT_QUERY, [8, 48, 9, 50]);
  assert.deepEqual(hosts, [
    "overpass-api.de",
    "overpass-api.de",
    "overpass.kumi.systems",
  ]);

  hosts.length = 0;
  await runOverpass(STRICT_QUERY, [8, 48, 9, 50]);
  assert.deepEqual(hosts, ["overpass.kumi.systems"]);
  resetOverpassEndpointPreference();
});

test("Overpass applies a client-side timeout", async () => {
  globalThis.fetch = async (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });
  await assert.rejects(
    runOverpass(STRICT_QUERY, [8, 48, 9, 50], { timeoutMs: 5 }),
    (error: unknown) => error instanceof DOMException && error.name === "TimeoutError",
  );
});

function base64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
