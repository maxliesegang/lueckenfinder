import assert from "node:assert/strict";
import test from "node:test";
import { captureFirstGroup, isValidCapturePattern } from "../src/capture-pattern";

test("capture patterns give the same result as the built-in RegExp", () => {
  const cases: [pattern: string, value: string][] = [
    ["^([1-9][0-9]*(?:\\.[0-9]+)?)$", "2.10"],
    ["^([1-9][0-9]*(?:\\.[0-9]+)?)$", "0"],
    ["Covered: ([^;]+)", "Kind: rack; Covered: ja; Count: 4"],
    ["Höhe:\\s*(\\d+)", "Höhe:\u00a0215 cm"],
    ["(\\d+(?:\\.\\d+)*)", "v1.2.3"],
    ["a\\/(b)", "a/b"],
    ["x(a)?|b", "b"],
  ];
  for (const [pattern, value] of cases) {
    assert.equal(isValidCapturePattern(pattern), true, pattern);
    assert.equal(
      captureFirstGroup(pattern, value),
      new RegExp(pattern).exec(value)?.[1] ?? null,
      pattern,
    );
  }
});

test("a pattern built to backtrack forever finishes at once", () => {
  // The built-in RegExp would need longer than the age of the universe here.
  const started = performance.now();
  assert.equal(captureFirstGroup("(a+)+$", `${"a".repeat(20_000)}!`), null);
  assert.ok(performance.now() - started < 2_000);
});

test("patterns without a group, or that cannot run safely, are invalid", () => {
  for (const pattern of ["(", "no group", "(?:x)", "\\(x\\)", "(a)\\1", "(a)(?=b)"]) {
    assert.equal(isValidCapturePattern(pattern), false, pattern);
  }
  assert.equal(captureFirstGroup("(a)\\1", "aa"), null);
});
