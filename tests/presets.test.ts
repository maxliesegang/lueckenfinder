import assert from "node:assert/strict";
import test from "node:test";

import { PRESET_PACKS } from "../src/presets";

test("dataset ids are unique across every shipped pack", () => {
  // Dataset ids are runtime identity: localStorage keys for custom datasets,
  // share links, and the reservation that stops an import from shadowing a
  // preset. Two cities reusing one id would collide in all three.
  const ids = PRESET_PACKS.flatMap((pack) =>
    pack.datasets.map((dataset) => dataset.id),
  );
  assert.equal(new Set(ids).size, ids.length);
});
