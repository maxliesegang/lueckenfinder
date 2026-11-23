import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  LineLayerSpecification,
} from "maplibre-gl";
import {
  isResultBucketId,
  RESULT_BUCKETS,
  type ResultBucketId,
} from "./result-buckets";
import type { DatasetPoint, PointMatch } from "./types";

/** Buckets whose entries are official/OSM pairs, drawn with a connecting line. */
export const PAIR_BUCKET_IDS = [
  "matched",
  "needsTagging",
  "valueConflicts",
] as const satisfies readonly ResultBucketId[];

export type PairBucketId = (typeof PAIR_BUCKET_IDS)[number];

/** Popup target of the hollow marker drawn at a pair's OSM end. */
export type PairOsmTargetId =
  | "matched-osm"
  | "needs-tagging-osm"
  | "value-conflicts-osm";

export type MapPopupTargetId = ResultBucketId | PairOsmTargetId;

interface BaseLayerDescriptor {
  sourceId: string;
  layerId: string;
  targetId: MapPopupTargetId | null;
  visibilityBucket: ResultBucketId | null;
}

export interface CircleLayerDescriptor extends BaseLayerDescriptor {
  type: "circle";
  paint: NonNullable<CircleLayerSpecification["paint"]>;
}

export interface LineLayerDescriptor extends BaseLayerDescriptor {
  type: "line";
  paint: NonNullable<LineLayerSpecification["paint"]>;
}

export type MapLayerDescriptor = CircleLayerDescriptor | LineLayerDescriptor;

interface BucketLayerDescriptor<Id extends ResultBucketId> {
  primary: CircleLayerDescriptor & { targetId: Id };
  companions: readonly MapLayerDescriptor[];
}

type BucketLayerRegistry = {
  [Id in ResultBucketId]: BucketLayerDescriptor<Id>;
};

// Zoom-scaled marker radii so points read well at "map-first" scale: small
// when zoomed out so dense clusters stay legible, larger when zoomed in.
const MARKER_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  8,
  4,
  12,
  7,
  16,
  11,
];

// The selection ring sits a few pixels outside whichever marker is active.
const SELECTED_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  8,
  8,
  12,
  12,
  16,
  17,
];

/** The hollow OSM-end marker and connecting line every pair bucket draws. */
export interface PairCompanionLayers {
  osm: CircleLayerDescriptor & { targetId: PairOsmTargetId };
  lines: LineLayerDescriptor;
}

export const PAIR_COMPANION_LAYERS = {
  matched: pairCompanions("matched", "matched-osm", "match-lines"),
  needsTagging: pairCompanions(
    "needsTagging",
    "needs-tagging-osm",
    "needs-tagging-lines",
  ),
  valueConflicts: pairCompanions(
    "valueConflicts",
    "value-conflicts-osm",
    "value-conflicts-lines",
  ),
} as const satisfies Record<PairBucketId, PairCompanionLayers>;

const pairCompanionList = PAIR_BUCKET_IDS.map((id) => PAIR_COMPANION_LAYERS[id]);

const selected = {
  sourceId: "src-selected",
  layerId: "lyr-selected",
  type: "circle",
  targetId: null,
  visibilityBucket: null,
  paint: {
    "circle-radius": SELECTED_RADIUS,
    "circle-color": "transparent",
    "circle-stroke-width": 3,
    "circle-stroke-color": "#1a1a2e",
    "circle-stroke-opacity": 0.9,
  },
} satisfies CircleLayerDescriptor;

export const MAP_RESULT_BUCKET_ORDER = [
  "onlyInOsm",
  "matched",
  "valueConflicts",
  "missingInOsm",
  "needsTagging",
] as const satisfies readonly ResultBucketId[];

export const RESULT_BUCKET_LAYER_REGISTRY = {
  onlyInOsm: { primary: solidPointLayer("onlyInOsm"), companions: [] },
  matched: {
    primary: solidPointLayer("matched"),
    companions: companionsOf("matched"),
  },
  valueConflicts: {
    primary: solidPointLayer("valueConflicts"),
    companions: companionsOf("valueConflicts"),
  },
  missingInOsm: { primary: solidPointLayer("missingInOsm"), companions: [] },
  needsTagging: {
    primary: solidPointLayer("needsTagging"),
    companions: companionsOf("needsTagging"),
  },
} as const satisfies BucketLayerRegistry;

export const INTERACTIVE_MAP_LAYER_DESCRIPTORS = [
  ...MAP_RESULT_BUCKET_ORDER.map((id) => RESULT_BUCKET_LAYER_REGISTRY[id].primary),
  ...pairCompanionList.map((layers) => layers.osm),
] as const satisfies readonly CircleLayerDescriptor[];

export const MAP_OVERLAY_LAYER_DESCRIPTORS = [
  ...pairCompanionList.map((layers) => layers.lines),
  ...pairCompanionList.map((layers) => layers.osm),
  selected,
  ...MAP_RESULT_BUCKET_ORDER.map((id) => RESULT_BUCKET_LAYER_REGISTRY[id].primary),
] as const satisfies readonly MapLayerDescriptor[];

export const SELECTED_LAYER = selected;

export function layerDescriptorForPopupTarget(
  targetId: MapPopupTargetId,
): CircleLayerDescriptor {
  const descriptor = INTERACTIVE_MAP_LAYER_DESCRIPTORS.find(
    (candidate) => candidate.targetId === targetId,
  );
  if (!descriptor) {
    throw new Error(`No map layer descriptor for target: ${targetId}`);
  }
  return descriptor;
}

export function layerIdsForVisibilityTarget(id: string): readonly string[] {
  if (!isResultBucketId(id)) return [`lyr-${id}`];
  const descriptor = RESULT_BUCKET_LAYER_REGISTRY[id];
  return [
    descriptor.primary.layerId,
    ...descriptor.companions.map((companion) => companion.layerId),
  ];
}

export function pointsToFeatureCollection(
  points: readonly DatasetPoint[],
  renderVersion = 0,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: points.map((point, index) => ({
      type: "Feature",
      id: index,
      geometry: {
        type: "Point",
        coordinates: [point.lon, point.lat],
      },
      properties: { idx: index, renderVersion },
    })),
  };
}

export function pointMatchesToLineFeatureCollection(
  pairs: readonly PointMatch[],
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  return {
    type: "FeatureCollection",
    features: pairs.map((pair) => ({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [pair.official.lon, pair.official.lat],
          [pair.osm.lon, pair.osm.lat],
        ],
      },
      properties: {},
    })),
  };
}

function solidPointLayer<Id extends ResultBucketId>(
  id: Id,
): CircleLayerDescriptor & { targetId: Id } {
  return {
    sourceId: `src-${id}`,
    layerId: `lyr-${id}`,
    type: "circle",
    targetId: id,
    visibilityBucket: id,
    paint: {
      "circle-radius": MARKER_RADIUS,
      "circle-color": RESULT_BUCKETS[id].color,
      "circle-opacity": 0.92,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
    },
  };
}

function companionsOf(id: PairBucketId): readonly MapLayerDescriptor[] {
  const layers = PAIR_COMPANION_LAYERS[id];
  return [layers.osm, layers.lines];
}

function pairCompanions(
  bucket: PairBucketId,
  osmSlug: PairOsmTargetId,
  linesSlug: string,
): PairCompanionLayers {
  const color = RESULT_BUCKETS[bucket].color;
  return {
    osm: {
      sourceId: `src-${osmSlug}`,
      layerId: `lyr-${osmSlug}`,
      type: "circle",
      targetId: osmSlug,
      visibilityBucket: bucket,
      paint: {
        "circle-radius": MARKER_RADIUS,
        "circle-color": "#ffffff",
        "circle-opacity": 0.85,
        "circle-stroke-width": 2.5,
        "circle-stroke-color": color,
      },
    },
    lines: {
      sourceId: `src-${linesSlug}`,
      layerId: `lyr-${linesSlug}`,
      type: "line",
      targetId: null,
      visibilityBucket: bucket,
      paint: {
        "line-color": color,
        "line-width": 1.5,
        "line-opacity": 0.55,
      },
    },
  };
}
