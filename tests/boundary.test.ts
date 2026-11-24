import assert from "node:assert/strict";
import test from "node:test";
import { boundaryQuery, isInsideBoundary, parseBoundary } from "../src/boundary";

/** An `out geom` member way through the given [lon, lat] corners. */
function way(role: string, ...corners: [number, number][]) {
  return { type: "way", role, geometry: corners.map(([lon, lat]) => ({ lon, lat })) };
}

function response(members: unknown[], id = 1) {
  return { elements: [{ type: "relation", id, members }] };
}

test("member ways are stitched into rings whatever their order and direction", () => {
  // A 10×10 square split into three ways, shuffled, one of them reversed,
  // around a 2×2 hole — the shape a real boundary relation arrives in.
  const boundary = parseBoundary(
    response([
      way("outer", [10, 10], [0, 10]),
      way("outer", [0, 0], [10, 0]),
      way("outer", [10, 10], [10, 0]),
      way("outer", [0, 10], [0, 0]),
      way("inner", [4, 4], [6, 4], [6, 6], [4, 6], [4, 4]),
      { type: "node", role: "admin_centre", lon: 5, lat: 5 },
    ]),
    1,
  );

  assert.equal(boundary.rings.length, 2);
  assert.deepEqual(boundary.bbox, [0, 0, 10, 10]);
  assert.equal(isInsideBoundary(boundary, { lon: 1, lat: 1 }), true);
  assert.equal(isInsideBoundary(boundary, { lon: 5, lat: 5 }), false, "in the hole");
  assert.equal(isInsideBoundary(boundary, { lon: 11, lat: 5 }), false);
  assert.equal(isInsideBoundary(boundary, { lon: 9, lat: -1 }), false);
});

test("an exclave counts as inside", () => {
  const boundary = parseBoundary(
    response([
      way("outer", [0, 0], [2, 0], [2, 2], [0, 2], [0, 0]),
      way("outer", [5, 5], [6, 5], [6, 6], [5, 6], [5, 5]),
    ]),
    1,
  );
  assert.equal(isInsideBoundary(boundary, { lon: 5.5, lat: 5.5 }), true);
  assert.equal(isInsideBoundary(boundary, { lon: 3.5, lat: 3.5 }), false);
});

test("a boundary that never closes clips nothing rather than clipping wrongly", () => {
  assert.throws(
    () => parseBoundary(response([way("outer", [0, 0], [1, 0], [1, 1])]), 1),
    /no closed ring/,
  );
  assert.throws(() => parseBoundary(response([], 2), 1), /not found/);
  assert.throws(() => parseBoundary({ nope: true }, 1), /Invalid boundary/);
});

test("the boundary query names only the relation", () => {
  assert.equal(boundaryQuery(62518), "[out:json][timeout:60];rel(62518);out geom;");
});
