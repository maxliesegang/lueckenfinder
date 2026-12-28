import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isRecord, nonEmptyString, safeId } from "../src/validation.ts";

const CONFIG_FILE = "site.config.json";
/** The topic catalog shares the default folder but is not a pack. */
const TOPICS_FILE = "topics.json";

/** What one deployment of the app is called and which cities it ships. */
export interface Site {
  name: string;
  /** Unvalidated packs, the default city first; src/presets.ts parses them. */
  packs: unknown[];
}

/** The site plus every file it was read from, for the dev server to watch. */
export interface SiteFiles {
  site: Site;
  files: string[];
}

/** Read `site.config.json` below `root` and the city packs it points to. */
export function readSite(root: string): SiteFiles {
  const configPath = join(root, CONFIG_FILE);
  const config = readJson(configPath);
  const name = isRecord(config) ? nonEmptyString(config.name) : null;
  const folder = isRecord(config) ? nonEmptyString(config.cityPacks) : null;
  const defaultCity = isRecord(config) ? safeId(config.defaultCity) : null;
  if (name === null || folder === null || defaultCity === null) {
    throw new TypeError(
      `${CONFIG_FILE} needs a "name", a "cityPacks" folder and a "defaultCity" id`,
    );
  }

  const packsDir = join(root, folder);
  const packPaths = readdirSync(packsDir)
    .filter((fileName) => fileName.endsWith(".json") && fileName !== TOPICS_FILE)
    .sort()
    .map((fileName) => join(packsDir, fileName));
  const packs = packPaths.map((path) => {
    const pack = readJson(path);
    const cityId = basename(path, ".json");
    if (!isRecord(pack) || !isRecord(pack.city) || pack.city.id !== cityId) {
      throw new TypeError(`${path}: the file name must match its city.id`);
    }
    return { cityId, pack };
  });

  const first = packs.find(({ cityId }) => cityId === defaultCity);
  if (!first) {
    throw new TypeError(
      `${CONFIG_FILE}: there is no pack for defaultCity "${defaultCity}" in ${folder}/`,
    );
  }
  const ordered = [first, ...packs.filter((entry) => entry !== first)];
  return {
    site: { name, packs: ordered.map(({ pack }) => pack) },
    files: [configPath, ...packPaths],
  };
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${path} could not be read as JSON`, { cause: error });
  }
}
