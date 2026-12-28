import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  createResultBucketVisibility,
  initialResultBucketVisibility,
  isExhaustiveSource,
  RESULT_BUCKET_IDS,
  RESULT_BUCKETS,
} from "../src/result-buckets";

test("result bucket visibility includes every bucket with the requested state", () => {
  assert.deepEqual(
    Object.keys(createResultBucketVisibility()).sort(),
    [...RESULT_BUCKET_IDS].sort(),
  );
  assert.deepEqual(createResultBucketVisibility(false), {
    missingInOsm: false,
    needsTagging: false,
    valueConflicts: false,
    matched: false,
    onlyInOsm: false,
  });
});

test("a source is exhaustive unless it says otherwise", () => {
  assert.equal(isExhaustiveSource(undefined), true);
  assert.equal(isExhaustiveSource({}), true);
  assert.equal(isExhaustiveSource({ exhaustive: true }), true);
  assert.equal(isExhaustiveSource({ exhaustive: false }), false);
});

test("a comparison starts with what someone can act on", () => {
  assert.deepEqual(initialResultBucketVisibility({}), {
    missingInOsm: true,
    needsTagging: true,
    valueConflicts: true,
    matched: false,
    onlyInOsm: true,
  });
  assert.equal(initialResultBucketVisibility({ exhaustive: false }).onlyInOsm, false);
});

test("matches are shown when there is nothing else to show", () => {
  const counts = {
    missingInOsm: 0,
    needsTagging: 0,
    valueConflicts: 0,
    matched: 5,
    onlyInOsm: 3,
  };
  const partial = { exhaustive: false };
  assert.equal(initialResultBucketVisibility(partial, counts).matched, true);
  assert.equal(initialResultBucketVisibility({}, counts).matched, false);
});

test("the stylesheet and the map colour the buckets alike", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  for (const id of RESULT_BUCKET_IDS) {
    const values = [...css.matchAll(new RegExp(`--bucket-${id}: (#\\w+);`, "g"))];
    const { light, dark } = RESULT_BUCKETS[id].color;
    assert.deepEqual(
      values.map((match) => match[1]),
      [light, dark],
    );
  }
});
