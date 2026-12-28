import type { CircleLayerSpecification, LineLayerSpecification } from "maplibre-gl";
import type { Finding } from "./findings";
import { RESULT_BUCKET_IDS, RESULT_BUCKETS } from "./result-buckets";
import type { ResolvedTheme } from "./theme";
import type { DatasetPoint } from "./types";

export const FINDINGS_SOURCE = "src-findings";
/** The OSM end of a pair whose official end is the finding's own marker. */
export const OSM_ENDS_SOURCE = "src-osm-ends";
export const PAIR_LINES_SOURCE = "src-pair-lines";
export const SELECTION_SOURCE = "src-selection";

export const FINDINGS_LAYER = "lyr-findings";
export const OSM_ENDS_LAYER = "lyr-osm-ends";
export const CLICKABLE_LAYERS = [FINDINGS_LAYER, OSM_ENDS_LAYER];

/** Pairs lie metres apart, so below street level both ends are one blob. */
const PAIR_MIN_ZOOM = 14.5;

type MapLayer = CircleLayerSpecification | LineLayerSpecification;
type Expression = NonNullable<
  NonNullable<CircleLayerSpecification["paint"]>["circle-color"]
>;

/**
 * Markers are drawn in this order, so what needs attention covers what does
 * not where they overlap.
 */
const DRAW_ORDER = [
  "matched",
  "onlyInOsm",
  "valueConflicts",
  "needsTagging",
  "missingInOsm",
] as const;

function bucketColor(theme: ResolvedTheme): Expression {
  return [
    "match",
    ["get", "bucket"],
    ...RESULT_BUCKET_IDS.flatMap((id) => [id, RESULT_BUCKETS[id].color[theme]]),
    "#888888",
  ] as unknown as Expression;
}

export function overlayLayers(theme: ResolvedTheme): MapLayer[] {
  const surface = theme === "dark" ? "#0c0d14" : "#ffffff";
  const ink = theme === "dark" ? "#ffffff" : "#131525";
  return [
    {
      id: "lyr-pair-lines",
      type: "line",
      source: PAIR_LINES_SOURCE,
      minzoom: PAIR_MIN_ZOOM,
      paint: { "line-color": bucketColor(theme), "line-width": 2 },
    },
    {
      id: OSM_ENDS_LAYER,
      type: "circle",
      source: OSM_ENDS_SOURCE,
      minzoom: PAIR_MIN_ZOOM,
      paint: {
        "circle-radius": 6,
        "circle-color": surface,
        "circle-stroke-width": 3,
        "circle-stroke-color": bucketColor(theme),
      },
    },
    {
      id: FINDINGS_LAYER,
      type: "circle",
      source: FINDINGS_SOURCE,
      layout: { "circle-sort-key": ["get", "order"] },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 13, 6, 17, 10],
        "circle-color": bucketColor(theme),
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 13, 2],
        "circle-stroke-color": surface,
      },
    },
    {
      id: "lyr-selection-line",
      type: "line",
      source: SELECTION_SOURCE,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": ink, "line-width": 2, "line-dasharray": [2, 1.5] },
    },
    {
      id: "lyr-selection-ring",
      type: "circle",
      source: SELECTION_SOURCE,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": ["match", ["get", "role"], "main", 15, 11],
        "circle-color": "transparent",
        "circle-stroke-width": ["match", ["get", "role"], "main", 3.5, 2],
        "circle-stroke-color": ink,
      },
    },
  ];
}

export function findingFeatures(
  findings: readonly Finding[],
): GeoJSON.FeatureCollection {
  return collection(
    findings.map((finding) => pointFeature(finding.point, markerProperties(finding))),
  );
}

export function osmEndFeatures(
  findings: readonly Finding[],
): GeoJSON.FeatureCollection {
  return collection(
    findings.flatMap((finding) =>
      finding.pair ? [pointFeature(finding.pair.osm, markerProperties(finding))] : [],
    ),
  );
}

export function pairLineFeatures(
  findings: readonly Finding[],
): GeoJSON.FeatureCollection {
  return collection(
    findings.flatMap((finding) =>
      finding.pair
        ? [
            lineFeature(finding.pair.official, finding.pair.osm, {
              bucket: finding.bucket,
            }),
          ]
        : [],
    ),
  );
}

/** The points a selected finding is about; the first is the finding itself. */
export function selectionPoints(finding: Finding): DatasetPoint[] {
  const other = finding.pair?.osm ?? finding.nearest?.osm;
  return other ? [finding.point, other] : [finding.point];
}

export function selectionFeatures(
  finding: Finding | undefined,
): GeoJSON.FeatureCollection {
  if (!finding) return collection([]);
  const [main, other] = selectionPoints(finding);
  const features: GeoJSON.Feature[] = [pointFeature(main, { role: "main" })];
  if (other) {
    features.push(pointFeature(other, { role: "other" }), lineFeature(main, other, {}));
  }
  return collection(features);
}

function markerProperties(finding: Finding): GeoJSON.GeoJsonProperties {
  return {
    id: finding.id,
    bucket: finding.bucket,
    order: DRAW_ORDER.indexOf(finding.bucket),
  };
}

function collection(features: GeoJSON.Feature[]): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features };
}

function pointFeature(
  point: DatasetPoint,
  properties: GeoJSON.GeoJsonProperties,
): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [point.lon, point.lat] },
    properties,
  };
}

function lineFeature(
  from: DatasetPoint,
  to: DatasetPoint,
  properties: GeoJSON.GeoJsonProperties,
): GeoJSON.Feature<GeoJSON.LineString> {
  return {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [from.lon, from.lat],
        [to.lon, to.lat],
      ],
    },
    properties,
  };
}
