import type {
  ConflationResult,
  Dataset,
  DatasetPoint,
  PointMatch,
  TagGap,
} from "../src/types";

export const dataset: Dataset = {
  id: "test",
  label: "Test dataset",
  source: "custom",
  geojsonUrl: "https://example.test/data.geojson",
  osmSelector: { tags: { amenity: "bicycle_parking" } },
  tagMapping: { fromProps: { capacity: "stellplaetze", covered: "dach" } },
  attribution: "Test source",
};

export function official(lat: number, props: DatasetPoint["props"] = {}): DatasetPoint {
  return { lat, lon: 8.4, props };
}

export function osm(
  id: number,
  lat: number,
  props: DatasetPoint["props"] = {},
): DatasetPoint {
  return {
    lat,
    lon: 8.4,
    props: { amenity: "bicycle_parking", ...props },
    osmRef: `node/${id}`,
  };
}

export function pair(
  officialPoint: DatasetPoint,
  osmPoint: DatasetPoint,
  attributeGaps: TagGap[] = [],
  distanceM = 8,
): PointMatch {
  return {
    official: officialPoint,
    osm: osmPoint,
    distanceM,
    distant: false,
    attributeGaps,
  };
}

export function result(parts: Partial<ConflationResult> = {}): ConflationResult {
  return {
    matched: [],
    missingInOsm: [],
    onlyInOsm: [],
    needsTagging: [],
    valueConflicts: [],
    ...parts,
  };
}
