import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSite, type Site } from "../scripts/read-site";

/**
 * This deployment's name and cities, from `site.config.json`.
 *
 * This file only runs under Node, in the tests and scripts. In the app,
 * `scripts/site-plugin.ts` replaces it with the same value read at build time,
 * so it must not export anything but `SITE`.
 */
export const SITE: Site = readSite(
  join(dirname(fileURLToPath(import.meta.url)), ".."),
).site;
