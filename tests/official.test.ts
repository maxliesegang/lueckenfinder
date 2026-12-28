import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  OFFICIAL_NOT_FEATURE_COLLECTION,
  OFFICIAL_NOT_JSON,
  OFFICIAL_TIMEOUT,
  OFFICIAL_TOO_LARGE,
  OFFICIAL_UNREACHABLE,
  officialRequestFailed,
} from "../src/errors";
import {
  detectTruncation,
  formatTruncation,
  loadOfficial,
  type OfficialLoadOptions,
} from "../src/official";
import type { Dataset } from "../src/types";

const dataset: Dataset = {
  id: "custom-test",
  label: "Test dataset",
  geojsonUrl: "https://example.com/data.geojson",
  overpassQuery: 'node["amenity"="bench"]({{bbox}});',
  attribution: "Example",
  source: "custom",
};

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function rejectsWith(
  respond: typeof fetch,
  message: string | RegExp,
  options?: OfficialLoadOptions,
) {
  globalThis.fetch = respond;
  await assert.rejects(loadOfficial(dataset, options), { message });
}

/** A body that sends one chunk and then stays open until the request aborts. */
const stallingResponse: typeof fetch = async (_url, init) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
        const signal = init?.signal;
        signal?.addEventListener("abort", () => controller.error(signal.reason));
      },
    }),
  );

function collection(extra: Record<string, unknown>, featureCount = 2) {
  return {
    type: "FeatureCollection",
    features: Array.from({ length: featureCount }, () => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [8, 49] },
      properties: {},
    })),
    ...extra,
  };
}

test("ArcGIS transfer limits are detected at either nesting level", () => {
  assert.deepEqual(detectTruncation(collection({ exceededTransferLimit: true })), {
    returned: 2,
    matched: null,
  });
  assert.deepEqual(
    detectTruncation(collection({ properties: { exceededTransferLimit: true } })),
    { returned: 2, matched: null },
  );
});

test("WFS and OGC feature counts are compared against what arrived", () => {
  assert.deepEqual(detectTruncation(collection({ numberMatched: 5000 })), {
    returned: 2,
    matched: 5000,
  });
  assert.deepEqual(detectTruncation(collection({ totalFeatures: 5000 })), {
    returned: 2,
    matched: 5000,
  });
});

test("complete responses report no truncation", () => {
  assert.equal(detectTruncation(collection({})), null);
  assert.equal(detectTruncation(collection({ exceededTransferLimit: false })), null);
  assert.equal(
    detectTruncation(collection({ numberMatched: 2, numberReturned: 2 })),
    null,
  );
  // GeoServer sends "unknown" when it cannot count; that is not evidence of a cap.
  assert.equal(detectTruncation(collection({ totalFeatures: "unknown" })), null);
  assert.equal(detectTruncation({ type: "FeatureCollection" }), null);
  assert.equal(detectTruncation(null), null);
});

test("the truncation message names the counts and the fix", () => {
  assert.match(
    formatTruncation({ returned: 2000, matched: 5000 }),
    /only 2000 of 5000 features.*resultRecordCount/s,
  );
  assert.match(
    formatTruncation({ returned: 1000, matched: null }),
    /only 1000 features/,
  );
});

test("a live failure names its actual cause", async () => {
  await rejectsWith(async () => {
    throw new TypeError("Failed to fetch");
  }, OFFICIAL_UNREACHABLE);
  await rejectsWith(
    async () => new Response("gone", { status: 404 }),
    officialRequestFailed(404),
  );
  await rejectsWith(async () => new Response("<html></html>"), OFFICIAL_NOT_JSON);
  await rejectsWith(
    async () => Response.json({ error: "no such layer" }),
    OFFICIAL_NOT_FEATURE_COLLECTION,
  );
  const projected = collection({});
  projected.features[0].geometry.coordinates = [456_000, 5_428_000];
  await rejectsWith(async () => Response.json(projected), /^Invalid WGS84 coordinate/);
});

test("a source that stops answering mid-response times out", {
  timeout: 5_000,
}, async () => {
  // Node's abort timers do not keep the process alive; a real fetch would.
  const keepAlive = setTimeout(() => undefined, 5_000);
  try {
    await rejectsWith(stallingResponse, OFFICIAL_TIMEOUT, { timeoutMs: 20 });
  } finally {
    clearTimeout(keepAlive);
  }
});

test("cancelling stays distinguishable from a failing source", async () => {
  const controller = new AbortController();
  globalThis.fetch = stallingResponse;
  const loading = loadOfficial(dataset, { signal: controller.signal });
  controller.abort();
  await assert.rejects(loading, { name: "AbortError" });
});

test("the size limit counts what arrives, not what the server declares", async () => {
  const body = JSON.stringify(collection({}));
  await rejectsWith(async () => new Response(body), OFFICIAL_TOO_LARGE, {
    maxBytes: body.length - 1,
  });

  globalThis.fetch = async () => new Response(body);
  const loaded = await loadOfficial(dataset, { maxBytes: body.length });
  assert.equal(loaded.points.length, 2);
});

test("characters split across chunks survive", async () => {
  const value = collection({});
  value.features[0].properties = { name: "Mühlburg" };
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
    );
  const loaded = await loadOfficial(dataset);
  assert.deepEqual(loaded.points[0].props, { name: "Mühlburg" });
});
