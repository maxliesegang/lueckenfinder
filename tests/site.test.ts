import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { readSite } from "../scripts/read-site";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "site-"));
  mkdirSync(join(root, "cities"));
});
afterEach(() => rmSync(root, { recursive: true }));

function write(path: string, value: unknown): void {
  writeFileSync(join(root, path), JSON.stringify(value));
}

const config = { name: "Gap finder", cityPacks: "cities", defaultCity: "mannheim" };
const pack = (id: string) => ({ city: { id }, datasets: [] });

test("a site ships every pack in its folder, the default city first", () => {
  write("site.config.json", config);
  write("cities/bonn.json", pack("bonn"));
  write("cities/mannheim.json", pack("mannheim"));
  write("cities/topics.json", {});

  const { site, files } = readSite(root);
  assert.deepEqual(site, {
    name: "Gap finder",
    packs: [pack("mannheim"), pack("bonn")],
  });
  assert.equal(files.length, 3);
});

test("a broken site configuration names the problem", () => {
  assert.throws(() => readSite(root), /site\.config\.json could not be read/);

  write("site.config.json", { ...config, name: " " });
  assert.throws(() => readSite(root), /needs a "name"/);

  write("site.config.json", config);
  assert.throws(() => readSite(root), /no pack for defaultCity "mannheim"/);

  write("cities/mannheim.json", pack("bonn"));
  assert.throws(() => readSite(root), /mannheim\.json: the file name must match/);
});
