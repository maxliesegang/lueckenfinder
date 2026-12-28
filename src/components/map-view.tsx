import type { Map as MlMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  GeolocateControl,
  NavigationControl,
  Map as ReactMap,
  ScaleControl,
} from "react-map-gl/maplibre";
import type { Finding } from "../findings";
import {
  applyMapTheme,
  cityViewState,
  fitFindings,
  focusFinding,
  initializeMap,
  MAP_STYLE,
  renderFindings,
  renderSelection,
} from "../map";
import maplibregl from "../maplibre";
import type { ResolvedTheme } from "../theme";
import type { CityDefinition } from "../types";

interface MapViewProps {
  city: CityDefinition | undefined;
  /** Every finding of the result; decides the extent shown at first. */
  allFindings: readonly Finding[] | undefined;
  /** The findings to draw. */
  findings: readonly Finding[];
  selected: Finding | undefined;
  onSelect: (findingId: string | null) => void;
  describe: (findingId: string) => string | null;
  theme: ResolvedTheme;
}

/**
 * React boundary around the imperative MapLibre map: findings, selection and
 * theme flow in as props, clicks flow out as finding ids.
 */
export function MapView({
  city,
  allFindings,
  findings,
  selected,
  onSelect,
  describe,
  theme,
}: MapViewProps) {
  const [map, setMap] = useState<MlMap | null>(null);
  // initialViewState only applies on mount; a result then sets its own extent.
  const initialViewState = useRef(cityViewState(city)).current;
  const handlers = useRef({ onSelect, describe });
  handlers.current = { onSelect, describe };
  // A marker clicked on the map is in view already, so the map stays put.
  const pickedOnMap = useRef<string | null>(null);
  const fitted = useRef(false);

  function handleStyleData(target: MlMap) {
    if (map) return;
    initializeMap(target, theme, {
      onSelect: (id) => {
        pickedOnMap.current = id;
        handlers.current.onSelect(id);
      },
      describe: (id) => handlers.current.describe(id),
    });
    setMap(target);
  }

  useEffect(() => {
    if (map) applyMapTheme(map, theme);
  }, [map, theme]);

  useEffect(() => {
    if (map) renderFindings(map, findings);
  }, [map, findings]);

  useEffect(() => {
    if (!map || !allFindings || fitted.current) return;
    fitted.current = true;
    if (!selected) fitFindings(map, allFindings);
  }, [map, allFindings, selected]);

  useEffect(() => {
    if (!map) return;
    renderSelection(map, selected);
    if (selected && selected.id !== pickedOnMap.current) focusFinding(map, selected);
    pickedOnMap.current = null;
  }, [map, selected]);

  return (
    <ReactMap
      id="map"
      mapLib={maplibregl}
      mapStyle={MAP_STYLE}
      initialViewState={initialViewState}
      onStyleData={(event) => handleStyleData(event.target)}
    >
      <NavigationControl position="top-right" showCompass={false} />
      <GeolocateControl position="top-right" />
      <ScaleControl position="bottom-right" unit="metric" />
    </ReactMap>
  );
}
