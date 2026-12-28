import type { GeoJSONSource, Map as MlMap, PointLike } from "maplibre-gl";
import type { Finding } from "./findings";
import {
  CLICKABLE_LAYERS,
  FINDINGS_SOURCE,
  findingFeatures,
  OSM_ENDS_SOURCE,
  osmEndFeatures,
  overlayLayers,
  PAIR_LINES_SOURCE,
  pairLineFeatures,
  SELECTION_SOURCE,
  selectionFeatures,
  selectionPoints,
} from "./map-layers";
import maplibregl from "./maplibre";
import type { ResolvedTheme } from "./theme";
import type { CityDefinition, DatasetPoint } from "./types";

export interface MapViewState {
  longitude: number;
  latitude: number;
  zoom: number;
}

/** Fallback view used only when no city pack is available. */
const DEFAULT_MAP_VIEW_STATE: MapViewState = {
  longitude: 8.4037,
  latitude: 49.0069,
  zoom: 12,
};

/** Around a finger or cursor, how far off a marker still counts as hit. */
const HIT_TOLERANCE_PX = 12;
const HOVER_TOLERANCE_PX = 3;

/** The initial map view for a city, or the fallback when there is none. */
export function cityViewState(city: CityDefinition | undefined): MapViewState {
  if (!city) return { ...DEFAULT_MAP_VIEW_STATE };
  const [longitude, latitude] = city.center;
  return { longitude, latitude, zoom: city.zoom };
}

export const MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

const SOURCES = [FINDINGS_SOURCE, OSM_ENDS_SOURCE, PAIR_LINES_SOURCE, SELECTION_SOURCE];

export interface MapHandlers {
  /** A marker was picked, or `null` for a click on the bare map. */
  onSelect: (findingId: string | null) => void;
  /** The tooltip for a marker under the cursor. */
  describe: (findingId: string) => string | null;
}

/** Add the overlay layers and wire interaction. Call once per loaded map. */
export function initializeMap(
  map: MlMap,
  theme: ResolvedTheme,
  handlers: MapHandlers,
): void {
  for (const id of SOURCES) {
    map.addSource(id, { type: "geojson", data: selectionFeatures(undefined) });
  }
  for (const layer of overlayLayers(theme)) map.addLayer(layer);
  applyMapTheme(map, theme);

  map.on("click", (event) => {
    handlers.onSelect(findingAt(map, event.point, HIT_TOLERANCE_PX));
  });

  const tooltip = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    className: "map-tooltip",
    offset: 14,
  });
  map.on("mousemove", (event) => {
    const id = findingAt(map, event.point, HOVER_TOLERANCE_PX);
    const text = id === null ? null : handlers.describe(id);
    map.getCanvas().style.cursor = id === null ? "" : "pointer";
    if (text === null) tooltip.remove();
    else tooltip.setLngLat(event.lngLat).setText(text).addTo(map);
  });
  map.on("mouseout", () => tooltip.remove());
}

/**
 * Tone the basemap down so the markers are what stands out, fading its colours
 * back in at street level, where a mapper reads it for detail. In the dark
 * theme the tiles are inverted (minimum brightness above the maximum).
 */
export function applyMapTheme(map: MlMap, theme: ResolvedTheme): void {
  const dark = theme === "dark";
  map.setPaintProperty(
    "osm",
    "raster-saturation",
    dark ? -0.9 : ["interpolate", ["linear"], ["zoom"], 13, -0.75, 17, -0.25],
  );
  map.setPaintProperty("osm", "raster-brightness-min", dark ? 0.85 : 0.12);
  map.setPaintProperty("osm", "raster-brightness-max", dark ? 0.05 : 1);
  for (const layer of overlayLayers(theme)) {
    for (const [name, value] of Object.entries(layer.paint ?? {})) {
      map.setPaintProperty(layer.id, name as "circle-color", value as string);
    }
  }
}

export function renderFindings(map: MlMap, findings: readonly Finding[]): void {
  setData(map, FINDINGS_SOURCE, findingFeatures(findings));
  setData(map, OSM_ENDS_SOURCE, osmEndFeatures(findings));
  setData(map, PAIR_LINES_SOURCE, pairLineFeatures(findings));
}

export function renderSelection(map: MlMap, finding: Finding | undefined): void {
  setData(map, SELECTION_SOURCE, selectionFeatures(finding));
}

/** Show a whole result. OSM-only outliers must not dictate the extent. */
export function fitFindings(map: MlMap, findings: readonly Finding[]): void {
  const official = findings.filter((finding) => finding.official);
  fitPoints(
    map,
    (official.length > 0 ? official : findings).map((finding) => finding.point),
    16,
  );
}

/** Zoom to one finding, together with the OSM object it is compared to. */
export function focusFinding(map: MlMap, finding: Finding): void {
  fitPoints(map, selectionPoints(finding), 18);
}

function fitPoints(map: MlMap, points: readonly DatasetPoint[], maxZoom: number): void {
  if (points.length === 0) return;
  const bounds = new maplibregl.LngLatBounds();
  for (const point of points) bounds.extend([point.lon, point.lat]);
  const { clientWidth, clientHeight } = map.getContainer();
  const padding = Math.min(56, clientWidth / 6, clientHeight / 6);
  map.fitBounds(bounds, { padding, maxZoom, duration: 500 });
}

function setData(map: MlMap, sourceId: string, data: GeoJSON.FeatureCollection): void {
  map.getSource<GeoJSONSource>(sourceId)?.setData(data);
}

/** The closest marker within `tolerance` pixels of a screen position. */
function findingAt(
  map: MlMap,
  { x, y }: { x: number; y: number },
  tolerance: number,
): string | null {
  const box: [PointLike, PointLike] = [
    [x - tolerance, y - tolerance],
    [x + tolerance, y + tolerance],
  ];
  let closest: string | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const feature of map.queryRenderedFeatures(box, { layers: CLICKABLE_LAYERS })) {
    if (feature.geometry.type !== "Point") continue;
    const [lon, lat] = feature.geometry.coordinates;
    const position = map.project([lon, lat]);
    const distance = Math.hypot(position.x - x, position.y - y);
    // Features arrive topmost first, so an overlap keeps the visible marker.
    if (distance < closestDistance) {
      closest = String(feature.properties.id);
      closestDistance = distance;
    }
  }
  return closest;
}
