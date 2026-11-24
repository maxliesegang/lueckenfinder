/**
 * A city's administrative boundary, used for one thing only: dropping OSM
 * objects outside the city from the "only in OSM" bucket.
 *
 * Overpass requests cover the official data's bounding box, and a rectangle
 * around a city holds parts of its neighbours. An exhaustive city list cannot
 * contain their recycling containers, so without clipping every one of them is
 * reported as a finding — about a fifth of Karlsruhe's OSM-only glass
 * containers. Matching is untouched: an official record near the border may
 * still pair with an object just across it.
 *
 * The boundary comes from OSM itself (the city's `boundary=administrative`
 * relation), fetched once per session, so a city pack only names a relation id
 * rather than shipping a polygon.
 */

import { type BBox, bboxOfPoints } from "./geo";
import { fetchOverpass, type OverpassOptions } from "./overpass";
import { isFiniteNumber, isRecord, isValidLat, isValidLon } from "./validation";

type Position = [lon: number, lat: number];

export interface Boundary {
  /** Closed rings, outer and inner alike; containment is even-odd. */
  rings: Position[][];
  bbox: BBox;
}

const BOUNDARY_TIMEOUT_SECONDS = 60;

export function boundaryQuery(relationId: number): string {
  return `[out:json][timeout:${BOUNDARY_TIMEOUT_SECONDS}];rel(${relationId});out geom;`;
}

export async function loadBoundary(
  relationId: number,
  options: OverpassOptions = {},
): Promise<Boundary> {
  if (!Number.isSafeInteger(relationId) || relationId <= 0) {
    throw new TypeError("Invalid boundary relation id");
  }
  return fetchOverpass(boundaryQuery(relationId), options, (json) =>
    parseBoundary(json, relationId),
  );
}

/** Validate an `out geom` response and assemble the relation's rings. */
export function parseBoundary(value: unknown, relationId: number): Boundary {
  if (!isRecord(value) || !Array.isArray(value.elements)) {
    throw new TypeError("Invalid boundary response");
  }
  const relation = value.elements.find(
    (element) =>
      isRecord(element) && element.type === "relation" && element.id === relationId,
  );
  if (!isRecord(relation) || !Array.isArray(relation.members)) {
    throw new TypeError("Boundary relation not found");
  }

  const ways: Position[][] = [];
  for (const member of relation.members) {
    if (!isRecord(member) || member.type !== "way") continue;
    if (member.role !== "outer" && member.role !== "inner" && member.role !== "") {
      continue;
    }
    const line = parseLine(member.geometry);
    if (line) ways.push(line);
  }

  const rings = stitchRings(ways);
  if (rings.length === 0) throw new TypeError("Boundary has no closed ring");
  return {
    rings,
    bbox: bboxOfPoints(rings.flat().map(([lon, lat]) => ({ lon, lat }))),
  };
}

export function isInsideBoundary(
  boundary: Boundary,
  point: { lon: number; lat: number },
): boolean {
  const [minLon, minLat, maxLon, maxLat] = boundary.bbox;
  if (
    point.lon < minLon ||
    point.lon > maxLon ||
    point.lat < minLat ||
    point.lat > maxLat
  ) {
    return false;
  }

  let inside = false;
  for (const ring of boundary.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [lonI, latI] = ring[i];
      const [lonJ, latJ] = ring[j];
      if (
        latI > point.lat !== latJ > point.lat &&
        point.lon < ((lonJ - lonI) * (point.lat - latI)) / (latJ - latI) + lonI
      ) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function parseLine(value: unknown): Position[] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const line: Position[] = [];
  for (const node of value) {
    if (!isRecord(node) || !isValidLon(node.lon) || !isValidLat(node.lat)) return null;
    line.push([node.lon, node.lat]);
  }
  return line;
}

/**
 * Join member ways end to end into closed rings. Boundary relations list their
 * ways in no guaranteed order or direction, so each open chain grows by any way
 * sharing an end node, reversed where needed. Chains that never close are
 * dropped: a broken relation should clip nothing rather than clip wrongly.
 */
function stitchRings(ways: Position[][]): Position[][] {
  const remaining = [...ways];
  const rings: Position[][] = [];

  while (remaining.length > 0) {
    let chain = remaining.shift() ?? [];
    let grew = true;
    while (!isClosed(chain) && grew) {
      grew = false;
      for (let index = 0; index < remaining.length; index += 1) {
        const way = remaining[index];
        const end = chain[chain.length - 1];
        if (samePosition(end, way[0])) {
          chain = chain.concat(way.slice(1));
        } else if (samePosition(end, way[way.length - 1])) {
          chain = chain.concat([...way].reverse().slice(1));
        } else {
          continue;
        }
        remaining.splice(index, 1);
        grew = true;
        break;
      }
    }
    if (isClosed(chain) && chain.length >= 4) rings.push(chain);
  }
  return rings;
}

function isClosed(chain: Position[]): boolean {
  return chain.length > 1 && samePosition(chain[0], chain[chain.length - 1]);
}

function samePosition(a: Position, b: Position): boolean {
  return isFiniteNumber(a[0]) && a[0] === b[0] && a[1] === b[1];
}
