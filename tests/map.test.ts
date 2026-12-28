import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFindings } from "../src/findings";
import {
  fitFindings,
  initializeMap,
  renderFindings,
  renderSelection,
} from "../src/map";
import { official, osm, pair, result } from "./fixtures";

const findings = buildFindings(
  result({
    missingInOsm: [{ official: official(49, { name: "Rathaus" }), nearest: null }],
    matched: [pair(official(49.1), osm(1, 49.2))],
    onlyInOsm: [osm(2, 55)],
  }),
);

test("rendering replaces what the map showed before", () => {
  const map = new FakeMap();
  initializeMap(map.asMap(), "light", { onSelect: () => {}, describe: () => null });

  renderFindings(map.asMap(), findings);
  renderSelection(map.asMap(), findings[0]);
  assert.equal(map.featureCount("src-findings"), 3);
  assert.equal(map.featureCount("src-osm-ends"), 1);
  assert.equal(map.featureCount("src-pair-lines"), 1);
  assert.equal(map.featureCount("src-selection"), 1);

  renderFindings(map.asMap(), []);
  renderSelection(map.asMap(), undefined);
  for (const id of map.sources.keys()) assert.equal(map.featureCount(id), 0);
});

test("a click picks the closest marker, or clears the selection", () => {
  const map = new FakeMap();
  const picked: (string | null)[] = [];
  initializeMap(map.asMap(), "light", {
    onSelect: (id) => picked.push(id),
    describe: () => null,
  });
  const marker = (id: string, x: number, y: number) => ({
    geometry: { type: "Point", coordinates: [x, y] },
    properties: { id },
  });

  map.rendered = [marker("far", 108, 100), marker("near", 101, 100)];
  map.fire("click", { point: { x: 100, y: 100 } });
  map.rendered = [];
  map.fire("click", { point: { x: 100, y: 100 } });
  assert.deepEqual(picked, ["near", null]);
});

test("OSM-only outliers do not decide the initial extent", () => {
  const map = new FakeMap();
  fitFindings(map.asMap(), findings);
  assert.equal(map.fittedNorth, 49.1);
});

type Handler = (event: unknown) => void;

class FakeMap {
  readonly sources = new Map<string, { data: GeoJSON.FeatureCollection }>();
  rendered: unknown[] = [];
  fittedNorth: number | undefined;
  private readonly handlers = new Map<string, Handler>();

  asMap(): Parameters<typeof renderFindings>[0] {
    return this as unknown as Parameters<typeof renderFindings>[0];
  }

  featureCount(id: string): number | undefined {
    return this.sources.get(id)?.data.features.length;
  }

  fire(event: string, payload: unknown): void {
    this.handlers.get(event)?.(payload);
  }

  on(event: string, handler: Handler): void {
    this.handlers.set(event, handler);
  }

  addSource(id: string, { data }: { data: GeoJSON.FeatureCollection }): void {
    this.sources.set(id, { data });
  }

  getSource(id: string) {
    const source = this.sources.get(id);
    return (
      source && {
        setData: (data: GeoJSON.FeatureCollection) => {
          source.data = data;
        },
      }
    );
  }

  addLayer(): void {}

  setPaintProperty(): void {}

  queryRenderedFeatures(): unknown[] {
    return this.rendered;
  }

  project([x, y]: [number, number]): { x: number; y: number } {
    return { x, y };
  }

  getContainer() {
    return { clientWidth: 800, clientHeight: 600 };
  }

  fitBounds(bounds: { getNorth: () => number }): void {
    this.fittedNorth = bounds.getNorth();
  }
}
