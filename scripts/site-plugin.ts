import { join } from "node:path";
import { normalizePath, type Plugin } from "vite";
import { readSite } from "./read-site.ts";

/**
 * Bakes the site into the bundle: the browser cannot read files, so
 * `src/site.ts` is replaced with the result of what it does under Node.
 */
export function sitePlugin(root: string): Plugin {
  const siteModule = normalizePath(join(root, "src", "site.ts"));
  return {
    name: "lueckenfinder-site",
    enforce: "pre",
    load(id) {
      if (id !== siteModule) return null;
      const { site, files } = readSite(root);
      for (const file of files) this.addWatchFile(file);
      return `export const SITE = ${JSON.stringify(site)};`;
    },
    transformIndexHtml(html) {
      const name = readSite(root).site.name.replace(
        /[&<>]/g,
        (character) => `&#${character.charCodeAt(0)};`,
      );
      return html.replaceAll("%SITE_NAME%", () => name);
    },
  };
}
