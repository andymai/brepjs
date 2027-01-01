/**
 * Triangles for a flat area with holes, by ear clipping.
 *
 * @module
 */

import type { Vec3 } from '@/utils/vec3.js';

/** A corner in the plane of the face, with the index of its 3D point. */
type Corner = { x: number; y: number; index: number };

/** The normal of a flat area, and the indices of its triangles into the points of all outlines. */
export type FlatTriangles = { normal: Vec3; triangles: number[] };

const turn = (a: Corner, b: Corner, c: Corner) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const isSamePlace = (a: Corner, b: Corner) => a.x === b.x && a.y === b.y;

const pairsOf = (ring: Corner[]) =>
  ring.map((a, i): [Corner, Corner] => [a, ring[(i + 1) % ring.length] ?? a]);

const doubleArea = (ring: Corner[]) =>
  pairsOf(ring).reduce((sum, [a, b]) => sum + a.x * b.y - a.y * b.x, 0);

/** Whether the line from `a` to `b` meets an edge that does not start or end at `a` or `b`. */
function isBlocked(a: Corner, b: Corner, edges: [Corner, Corner][]): boolean {
  return edges.some(([c, d]) => {
    if ([c, d].some((p) => isSamePlace(p, a) || isSamePlace(p, b))) return false;
    // Two lines on one straight line pass the turn tests, also with a gap between them.
    const isApart = (['x', 'y'] as const).some(
      (k) =>
        Math.max(a[k], b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(a[k], b[k])
    );
    if (isApart) return false;
    return turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
  });
}

/**
 * Whether the area at a corner of the ring opens to `p`. The two ends of a bridge are in the ring
 * twice, and only one of the copies does.
 */
function opensTo(ring: Corner[], at: number, p: Corner): boolean {
  const corner = ring[at] ?? p;
  const before = ring.at(at - 1) ?? p;
  const after = ring[(at + 1) % ring.length] ?? p;
  const [isLeftOfIn, isLeftOfOut] = [turn(before, corner, p) > 0, turn(corner, after, p) > 0];
  return turn(before, corner, after) > 0 ? isLeftOfIn && isLeftOfOut : isLeftOfIn || isLeftOfOut;
}

/**
 * One ring that goes around the outer outline and, over a bridge, around each hole. A bridge starts
 * at the rightmost corner of its hole. The holes further to the right are then already in the ring,
 * so that corner always sees a corner of the ring.
 */
function joinHoles(outer: Corner[], holes: Corner[][]): Corner[] | null {
  const open = holes.map((hole) => {
    const right = hole.reduce((best, p) => (p.x > best.x ? p : best));
    const at = hole.indexOf(right);
    return { right, corners: [...hole.slice(at), ...hole.slice(0, at)] };
  });
  open.sort((p, q) => q.right.x - p.right.x);
  let ring = outer;
  for (let hole = open.shift(); hole; hole = open.shift()) {
    const { right, corners } = hole;
    const edges = [ring, corners, ...open.map((o) => o.corners)].flatMap(pairsOf);
    const nearest = ring
      .map((p, at) => ({ p, at, distance: Math.hypot(p.x - right.x, p.y - right.y) }))
      .sort((p, q) => p.distance - q.distance);
    const bridge = nearest.find(
      ({ p, at }) => opensTo(ring, at, right) && !isBlocked(p, right, edges)
    );
    if (!bridge) return null;
    const { p, at } = bridge;
    ring = [...ring.slice(0, at), p, ...corners, right, ...ring.slice(at)];
  }
  return ring;
}

/** Cut off one corner after the other. */
function clipEars(corners: Corner[]): number[] | null {
  const ring = [...corners];
  const triangles: number[] = [];
  while (ring.length > 2) {
    const ear = ring.findIndex((b, i) => {
      const a = ring.at(i - 1) ?? b;
      const c = ring[(i + 1) % ring.length] ?? b;
      if (turn(a, b, c) <= 0) return false;
      return !ring.some(
        (p) =>
          ![a, b, c].some((q) => isSamePlace(p, q)) &&
          turn(a, b, p) >= 0 &&
          turn(b, c, p) >= 0 &&
          turn(c, a, p) >= 0
      );
    });
    if (ear < 0) return null;
    const around = [ring.at(ear - 1), ring[ear], ring[(ear + 1) % ring.length]];
    triangles.push(...around.flatMap((p) => p?.index ?? []));
    ring.splice(ear, 1);
  }
  return triangles;
}

function trianglesOf(rings: Corner[][]): number[] | null {
  const [outer, ...others] = rings.filter((ring) => doubleArea(ring) > 0);
  if (!outer || others.length) return null;
  const ring = joinHoles(
    outer,
    rings.filter((hole) => hole !== outer && hole.length > 2)
  );
  return ring && clipEars(ring);
}

/** The ring without its short edges, or the ring itself if nothing is left of it. */
function withoutShortEdges(ring: Corner[], shortest: number): Corner[] {
  const kept: Corner[] = [];
  const isNear = (p: Corner, q: Corner | undefined) =>
    q !== undefined && Math.hypot(p.x - q.x, p.y - q.y) <= shortest;
  for (const p of ring) if (!isNear(p, kept.at(-1)) && !isNear(p, kept[0])) kept.push(p);
  return kept.length > 2 ? kept : ring;
}

/**
 * The corners of the outlines in their plane, with the area on the left side, and its normal. The
 * normal of an area of 0 is the Z axis.
 */
function flatten(outlines: Vec3[][]) {
  let [nx, ny, nz] = [0, 0, 0];
  for (const outline of outlines) {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length] ?? p;
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
    });
  }
  const length = Math.hypot(nx, ny, nz);
  const normal: Vec3 = length > 0 ? [nx / length, ny / length, nz / length] : [0, 0, 1];

  // Leave out the longest component of the normal, and keep the area on the left side.
  const sizes = normal.map(Math.abs);
  const drop = sizes.indexOf(Math.max(...sizes));
  const axes = [(drop + 1) % 3, (drop + 2) % 3];
  const [u = 0, v = 0] = (normal[drop] ?? 0) > 0 ? axes : axes.reverse();
  let index = 0;
  const rings = outlines.map((outline) =>
    outline.map((p): Corner => ({ x: p[u] ?? 0, y: p[v] ?? 0, index: index++ }))
  );
  return { normal, length, rings };
}

/**
 * Triangles for a flat area. Each outline is closed, and the area is on its left side.
 *
 * @returns The normal, and the indices into the points of all outlines. Null if the outlines cross.
 */
export function triangulateFlat(outlines: Vec3[][]): FlatTriangles | null {
  const { normal, length, rings } = flatten(outlines);
  // An outline with very short edges can cross itself there, by less than the kernel tolerance.
  const shortest = Math.sqrt(length) * 1e-5;
  const triangles =
    trianglesOf(rings) ?? trianglesOf(rings.map((ring) => withoutShortEdges(ring, shortest)));
  return triangles && { normal, triangles };
}

/** Cut off the corner with the shortest third side first, so that a narrow ring gets short triangles. */
function clipNarrowRing(ring: Corner[]): number[] {
  const triangles: number[] = [];
  while (ring.length > 2) {
    const all = ring.map((b, at) => {
      const a = ring.at(at - 1) ?? b;
      const c = ring[(at + 1) % ring.length] ?? b;
      return { at, abc: [a, b, c], turn: turn(a, b, c), side: Math.hypot(a.x - c.x, a.y - c.y) };
    });
    // Where two sides cross, the corner to cut off can turn a little to the right.
    const ears = all.filter((corner) => corner.turn >= -0.1 * corner.side ** 2);
    const ear = (ears.length ? ears : all).reduce((p, q) => (q.side < p.side ? q : p));
    triangles.push(...ear.abc.map((p) => p.index));
    ring.splice(ear.at, 1);
  }
  return triangles;
}

/**
 * The triangles `own` of a flat area, and triangles for the parts that they leave out. `own` has
 * three points for each triangle, and each of them is a point of an outline.
 *
 * Each edge of the result has a triangle on its left side, also where the outlines cross. Null if
 * one of the parts goes around a hole.
 */
export function completeFlat(outlines: Vec3[][], own: Vec3[]): FlatTriangles | null {
  const { normal, rings } = flatten(outlines);
  const corners = rings.flat();
  const keyOf = (p: Vec3) => String(p.map(Math.fround));
  const indices = new Map(outlines.flat().map((p, i) => [keyOf(p), i]));
  const indexOf = (p: Vec3) => indices.get(keyOf(p)) ?? -1;
  const triangles = own.map(indexOf);
  if (triangles.includes(-1)) return null;

  const edge = (from: number, to: number) => from * corners.length + to;
  const sides = outlines.map((outline) =>
    outline.map((p, i) => edge(indexOf(p), indexOf(outline[(i + 1) % outline.length] ?? p)))
  );
  // The edges that have no triangle on their left side.
  const open = new Set(sides.flat());
  triangles.forEach((from, i) => {
    const to = triangles[i % 3 < 2 ? i + 1 : i - 2] ?? from;
    if (!open.delete(edge(from, to))) open.add(edge(to, from));
  });
  if (sides.length > 1 && sides.some((side) => side.every((e) => open.has(e)))) return null;

  const startOf = (e: number) => Math.floor(e / corners.length);
  for (const first of open) {
    const ring: Corner[] = [];
    let at = first;
    let to = -1;
    while (to !== startOf(first)) {
      open.delete(at);
      const corner = corners[startOf(at)];
      if (corner) ring.push(corner);
      to = at % corners.length;
      if (to !== startOf(first)) at = [...open].find((e) => startOf(e) === to) ?? -1;
      if (at < 0) return null;
    }
    triangles.push(...clipNarrowRing(ring));
  }
  return { normal, triangles };
}
