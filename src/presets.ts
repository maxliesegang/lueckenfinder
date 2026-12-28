import { datasetsFromPack, parseCityPack } from "./city-pack";
import { SITE } from "./site";
import type { CityDefinition, CityPack, Dataset } from "./types";

/**
 * Shipped, read-only city packs: every file in the folder `site.config.json`
 * names. To change one or add a city, open a pull request against it — that is
 * the deliberate "uneditable in the app, editable via review" contribution
 * path. See presets/README.md for the pack format.
 *
 * Shipping a pack here (rather than loading it from a URL at runtime) also
 * gets it build-time caching: scripts/fetch-presets.ts writes each geojsonUrl
 * to public/presets-data/<city>/<id>.geojson so the app can load it
 * same-origin, which is the only way to use sources that do not send CORS
 * headers.
 *
 * LICENCE: verify each source's terms before adding it. Display attribution
 * through the `attribution` field, and confirm OSM compatibility before using
 * source data for edits. Frame suggestions as "go verify on the ground", not
 * "copy this".
 */
export const PRESET_PACKS: readonly CityPack[] = Object.freeze(
  SITE.packs.map((raw) => {
    const pack = parseCityPack(raw);
    if (!pack) {
      const { id } = (raw as { city: { id: string } }).city;
      throw new TypeError(`Shipped city pack "${id}" is invalid`);
    }
    return pack;
  }),
);

export const PRESET_CITIES: readonly CityDefinition[] = Object.freeze(
  PRESET_PACKS.map((pack) => pack.city),
);

export const PRESET_DATASETS: readonly Dataset[] = Object.freeze(
  PRESET_PACKS.flatMap((pack) => datasetsFromPack(pack)),
);

/**
 * IDs the app ships with. Custom datasets and imported packs are checked
 * against these so nothing loaded at runtime can shadow curated, reviewed data.
 */
export const PRESET_CITY_IDS: ReadonlySet<string> = new Set(
  PRESET_CITIES.map((city) => city.id),
);

export const PRESET_DATASET_IDS: ReadonlySet<string> = new Set(
  PRESET_DATASETS.map((dataset) => dataset.id),
);
