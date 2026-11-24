import assert from "node:assert/strict";
import test from "node:test";
import {
  type ComparisonStage,
  compareDataset,
  createComparisonResponseCache,
} from "../src/comparison";
import type { OfficialData } from "../src/official";
import type { OverpassResult } from "../src/overpass";
import type { Dataset, DatasetPoint } from "../src/types";

const dataset: Dataset = {
  id: "test",
  label: "Test",
  source: "custom",
  geojsonUrl: "https://example.com/data.geojson",
  overpassQuery: 'node["amenity"="bench"]({{bbox}});',
  broadMatchQuery: 'node["amenity"]({{bbox}});',
  attribution: "Test data",
  tagMapping: { fixed: { amenity: "bench" } },
};

const official: DatasetPoint = { lon: 8, lat: 49, props: {} };

function officialData(points: DatasetPoint[]): OfficialData {
  return { points, truncation: null, provenance: { kind: "unknown" } };
}

function overpass(
  points: DatasetPoint[],
  osmBase: string | null = null,
): OverpassResult {
  return { points, osmBase };
}

function pointNorth(meters: number, props: Record<string, unknown> = {}): DatasetPoint {
  const earthRadiusM = 6_371_008.8;
  return {
    lon: official.lon,
    lat: official.lat + ((meters / earthRadiusM) * 180) / Math.PI,
    props,
    osmRef: "node/1",
  };
}

test("compareDataset reports stages and a non-fatal broad-query warning", async () => {
  const stages: ComparisonStage["type"][] = [];
  const outcome = await compareDataset(dataset, 30, {
    onStage: (stage) => stages.push(stage.type),
    dependencies: {
      loadOfficial: async () => officialData([official]),
      runOverpass: async (query) => {
        if (query === dataset.broadMatchQuery) throw new Error("unavailable");
        return overpass([]);
      },
    },
  });

  assert.deepEqual(stages, ["official", "osm", "broad-match", "conflate"]);
  assert.equal(outcome.result.missingInOsm.length, 1);
  assert.equal(outcome.warnings.length, 1);
});

test("compareDataset accepts match-radius boundaries", async () => {
  for (const matchRadiusM of [1, 2_000]) {
    const outcome = await compareDataset(dataset, matchRadiusM, {
      dependencies: {
        loadOfficial: async () => officialData([official]),
        runOverpass: async () => overpass([]),
      },
    });
    assert.equal(outcome.result.missingInOsm.length, 1);
  }
});

test("compareDataset reuses cached requests when only the match radius changes", async () => {
  const cache = createComparisonResponseCache();
  const strictOnlyDataset = { ...dataset, broadMatchQuery: undefined };
  const osm = pointNorth(80, { amenity: "bench" });
  let officialRequests = 0;
  let osmRequests = 0;
  const dependencies = {
    loadOfficial: async () => {
      officialRequests += 1;
      return officialData([official]);
    },
    runOverpass: async () => {
      osmRequests += 1;
      return overpass([osm]);
    },
  };

  const narrow = await compareDataset(strictOnlyDataset, 30, {
    cache,
    dependencies,
  });
  const wide = await compareDataset(strictOnlyDataset, 100, {
    cache,
    dependencies,
  });

  assert.equal(officialRequests, 1);
  assert.equal(osmRequests, 1);
  assert.equal(narrow.result.missingInOsm.length, 1);
  assert.equal(narrow.result.matched.length, 0);
  assert.equal(wide.result.missingInOsm.length, 0);
  assert.equal(wide.result.matched.length, 1);
});

test("two datasets asking OSM the same question share one Overpass request", async () => {
  const cache = createComparisonResponseCache();
  const queries: string[] = [];
  const dependencies = {
    // Slightly different extents, as two exports of the same city would have.
    loadOfficial: async (asked: Dataset) =>
      officialData([
        asked.id === "glass" ? official : { ...official, lat: official.lat + 0.001 },
      ]),
    runOverpass: async (query: string) => {
      queries.push(query);
      return overpass([]);
    },
  };

  const glass: Dataset = {
    ...dataset,
    id: "glass",
    overpassQuery: undefined,
    broadMatchQuery: undefined,
    osmSelector: {
      tags: { amenity: "recycling", "recycling:glass": "yes" },
    },
    broadSelector: { tags: { amenity: "recycling" } },
  };
  const batteries: Dataset = {
    ...glass,
    id: "batteries",
    geojsonUrl: "https://example.com/batteries.geojson",
    osmSelector: {
      tags: { amenity: "recycling", "recycling:batteries": "yes" },
    },
  };

  await compareDataset(glass, 30, { cache, dependencies });
  assert.equal(queries.length, 1);

  // Both strict selectors are subsets of the same relaxed selector, so the
  // shared broad request is sufficient and each result is classified locally.
  await compareDataset(batteries, 30, { cache, dependencies });
  assert.equal(queries.length, 1);

  // Re-running either dataset also costs nothing.
  await compareDataset(glass, 30, { cache, dependencies });
  await compareDataset(batteries, 30, { cache, dependencies });
  assert.equal(queries.length, 1);
});

test("an identical relaxed query is fetched once across datasets", async () => {
  const cache = createComparisonResponseCache();
  const queries: string[] = [];
  const dependencies = {
    loadOfficial: async () => officialData([official]),
    runOverpass: async (query: string) => {
      queries.push(query);
      return overpass([]);
    },
  };

  // Raw QL keeps the two-request path, so the shared relaxed query is its own
  // request — exactly the one that should be reused.
  const first: Dataset = { ...dataset, id: "first" };
  const second: Dataset = {
    ...dataset,
    id: "second",
    overpassQuery: 'node["amenity"="waste_basket"]({{bbox}});',
  };

  await compareDataset(first, 30, { cache, dependencies });
  await compareDataset(second, 30, { cache, dependencies });

  assert.deepEqual(queries, [
    dataset.overpassQuery,
    dataset.broadMatchQuery,
    second.overpassQuery,
  ]);
});

test("compareDataset rejects invalid radii before loading data", async () => {
  for (const matchRadiusM of [0, 2_001]) {
    let loaded = false;
    await assert.rejects(
      compareDataset(dataset, matchRadiusM, {
        dependencies: {
          loadOfficial: async () => {
            loaded = true;
            return officialData([official]);
          },
          runOverpass: async () => overpass([]),
        },
      }),
      /between 1 and 2,000/,
    );
    assert.equal(loaded, false);
  }
});

test("compareDataset forwards cancellation to data loading", async () => {
  const controller = new AbortController();
  const pending = compareDataset(dataset, 30, {
    signal: controller.signal,
    dependencies: {
      loadOfficial: async (_dataset, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => {
            reject(options.signal?.reason);
          });
        }),
      runOverpass: async () => overpass([]),
    },
  });

  controller.abort(new Error("cancelled"));
  await assert.rejects(pending, /cancelled/);
});

const selectorDataset: Dataset = {
  id: "test-selector",
  label: "Test",
  source: "custom",
  geojsonUrl: "https://example.com/data.geojson",
  osmSelector: { tags: { amenity: "bench" } },
  broadSelector: { tags: { amenity: "seat" } },
  attribution: "Test data",
};

/** A second official record far enough away to conflate independently. */
const officialFar: DatasetPoint = { lon: 8.01, lat: 49, props: {} };

function northOf(
  point: DatasetPoint,
  meters: number,
  props: Record<string, unknown>,
  osmRef: string,
): DatasetPoint {
  const earthRadiusM = 6_371_008.8;
  return {
    lon: point.lon,
    lat: point.lat + ((meters / earthRadiusM) * 180) / Math.PI,
    props,
    osmRef,
  };
}

test("selector datasets query Overpass once and classify the result locally", async () => {
  const queries: string[] = [];
  const stages: ComparisonStage["type"][] = [];
  const strict = northOf(official, 10, { amenity: "bench" }, "node/1");
  const broad = northOf(officialFar, 10, { amenity: "seat" }, "node/2");

  const outcome = await compareDataset(selectorDataset, 30, {
    onStage: (stage) => stages.push(stage.type),
    dependencies: {
      loadOfficial: async () => officialData([official, officialFar]),
      runOverpass: async (query) => {
        queries.push(query);
        return overpass([strict, broad]);
      },
    },
  });

  // One request covered both selectors, and no broad-match stage was reported.
  assert.equal(queries.length, 1);
  assert.deepEqual(stages, ["official", "osm", "conflate"]);
  assert.equal(outcome.result.matched.length, 1);
  // The relaxed object carries amenity, just a different value.
  assert.equal(outcome.result.valueConflicts.length, 1);
  assert.equal(outcome.result.missingInOsm.length, 0);
  assert.equal(outcome.result.onlyInOsm.length, 0);
});

test("splitting one response still reports unmatched strict objects as OSM-only", async () => {
  // Inside the official extent, but further than the match radius from anything.
  const stray = northOf(officialFar, 60, { amenity: "bench" }, "node/9");

  const outcome = await compareDataset(selectorDataset, 30, {
    dependencies: {
      loadOfficial: async () => officialData([official, officialFar]),
      runOverpass: async () => overpass([stray]),
    },
  });

  assert.equal(outcome.result.missingInOsm.length, 2);
  assert.equal(outcome.result.onlyInOsm.length, 1);
});

const squareAround = {
  rings: [
    [
      [7.99, 48.99],
      [8.01, 48.99],
      [8.01, 49.01],
      [7.99, 49.01],
      [7.99, 48.99],
    ] as [number, number][],
  ],
  bbox: [7.99, 48.99, 8.01, 49.01] as [number, number, number, number],
};

test("OSM-only objects outside the city boundary are dropped", async () => {
  const cache = createComparisonResponseCache();
  const strictOnly = { ...dataset, broadMatchQuery: undefined };
  // Both are unmatched; one lies across the city border.
  const inside = { ...pointNorth(500, { amenity: "bench" }), osmRef: "node/2" };
  const outside = { ...pointNorth(1_500, { amenity: "bench" }), osmRef: "node/3" };
  let boundaryLoads = 0;
  const dependencies = {
    loadOfficial: async () => officialData([official, pointNorth(1_600)]),
    runOverpass: async () => overpass([inside, outside]),
    loadBoundary: async (relationId: number) => {
      boundaryLoads += 1;
      assert.equal(relationId, 62518);
      return squareAround;
    },
  };

  const outcome = await compareDataset(strictOnly, 30, {
    cache,
    dependencies,
    boundaryRelationId: 62518,
  });
  await compareDataset(strictOnly, 30, {
    cache,
    dependencies,
    boundaryRelationId: 62518,
  });

  assert.deepEqual(
    outcome.result.onlyInOsm.map((point) => point.osmRef),
    ["node/2"],
  );
  assert.equal(outcome.outsideBoundary, 1);
  assert.equal(boundaryLoads, 1, "the boundary is fetched once per session");
});

test("an unavailable boundary warns and clips nothing", async () => {
  const outside = { ...pointNorth(1_500, { amenity: "bench" }), osmRef: "node/3" };
  const outcome = await compareDataset({ ...dataset, broadMatchQuery: undefined }, 30, {
    boundaryRelationId: 62518,
    dependencies: {
      loadOfficial: async () => officialData([official, pointNorth(1_600)]),
      runOverpass: async () => overpass([outside]),
      loadBoundary: async () => {
        throw new Error("busy");
      },
    },
  });

  assert.equal(outcome.result.onlyInOsm.length, 1);
  assert.equal(outcome.outsideBoundary, 0);
  assert.match(outcome.warnings.join(" "), /city boundary could not be loaded/);
});

test("a truncated official response warns instead of failing", async () => {
  const outcome = await compareDataset(dataset, 30, {
    dependencies: {
      loadOfficial: async () => ({
        points: [official],
        truncation: { returned: 1000, matched: 5000 },
        provenance: { kind: "unknown" },
      }),
      runOverpass: async () => overpass([]),
    },
  });

  assert.equal(outcome.officialCount, 1);
  assert.equal(outcome.warnings.length, 1);
  assert.match(outcome.warnings[0], /only part of its data/);
});

test("freshness reports the oldest OSM response and the official provenance", async () => {
  const outcome = await compareDataset(dataset, 30, {
    dependencies: {
      loadOfficial: async () => ({
        ...officialData([official]),
        provenance: { kind: "build", fetchedAt: "2026-11-01T04:17:00.000Z" },
      }),
      // Raw QL takes two requests; the relaxed one hit a lagging endpoint.
      runOverpass: async (query) =>
        overpass(
          [],
          query === dataset.broadMatchQuery
            ? "2026-11-24T09:00:00.000Z"
            : "2026-11-24T10:00:00.000Z",
        ),
    },
  });

  assert.deepEqual(outcome.freshness, {
    osmBase: "2026-11-24T09:00:00.000Z",
    official: { kind: "build", fetchedAt: "2026-11-01T04:17:00.000Z" },
  });
});

test("refreshOsm asks Overpass again and replaces the cached response", async () => {
  const cache = createComparisonResponseCache();
  const strictOnly = { ...dataset, broadMatchQuery: undefined };
  let officialRequests = 0;
  let osmRequests = 0;
  const dependencies = {
    loadOfficial: async () => {
      officialRequests += 1;
      return officialData([official]);
    },
    runOverpass: async () => {
      osmRequests += 1;
      // The second answer contains the object a mapper just added.
      return osmRequests === 1
        ? overpass([], "2026-11-24T09:00:00.000Z")
        : overpass([pointNorth(5, { amenity: "bench" })], "2026-11-24T09:05:00.000Z");
    },
  };

  const before = await compareDataset(strictOnly, 30, { cache, dependencies });
  const refreshed = await compareDataset(strictOnly, 30, {
    cache,
    dependencies,
    refreshOsm: true,
  });
  const later = await compareDataset(strictOnly, 30, { cache, dependencies });

  assert.equal(before.result.missingInOsm.length, 1);
  assert.equal(refreshed.result.matched.length, 1);
  assert.equal(refreshed.freshness.osmBase, "2026-11-24T09:05:00.000Z");
  // The fresh response is what the cache now serves; official data was kept.
  assert.equal(later.result.matched.length, 1);
  assert.equal(osmRequests, 2);
  assert.equal(officialRequests, 1);
});
