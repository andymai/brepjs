import { unwrap } from '@/core/result.js';
import type { BoundingBox2d, Curve2D, Point2D } from '@/2d/lib/index.js';
import {
  add2d,
  crossProduct2d,
  distance2d,
  dotProduct2d,
  polarAngle2d,
  samePoint,
  scalarMultiply2d,
  subtract2d,
} from '@/2d/lib/index.js';
import { PRECISION_INTERSECTION, PRECISION_OFFSET, PRECISION_POINT } from '@/2d/lib/precision.js';
import Blueprint from './blueprint.js';

/** A step along a curve, which stays within `gap` of the line from `start` to `end`. */
interface Step {
  curve: Curve2D;
  from: number;
  to: number;
  start: Point2D;
  end: Point2D;
  gap: number;
}

/** How many times an outline goes around the points on each side of a piece. */
type Winding = [left: number, right: number];

/** A piece of an outline, with the winding of each outline and the sum of them. */
interface Piece {
  curve: Curve2D;
  windings: Winding[];
  sum: Point2D;
}

const pointAt = (curve: Curve2D, fraction: number) =>
  curve.value(curve.firstParameter + fraction * (curve.lastParameter - curve.firstParameter));

/** Whether two boxes overlap or touch. A shared side is not exactly the same in both boxes. */
function isNear(a: BoundingBox2d, b: BoundingBox2d): boolean {
  const [[aLeft, aLow], [aRight, aHigh]] = a.bounds;
  const [[bLeft, bLow], [bRight, bHigh]] = b.bounds;
  return Math.max(aLeft - bRight, bLeft - aRight, aLow - bHigh, bLow - aHigh) < PRECISION_POINT;
}

function stepsAlong(curve: Curve2D, first: number, last: number): Step[] {
  const count = curve.geomType === 'LINE' ? 1 : 16;
  const at = (i: number) => first + (i / count) * (last - first);
  const steps = Array.from({ length: count }, (_, i) => {
    const [from, to] = [at(i), at(i + 1)];
    return { curve, from, to, start: curve.value(from), end: curve.value(to) };
  });
  // The factor of 2 covers a step that bends more at its ends than in the middle.
  const gaps = steps.map(({ from, to, start, end }) =>
    distance2d(scalarMultiply2d(curve.value((from + to) / 2), 2), add2d(start, end))
  );
  return steps.map((step) => ({ ...step, gap: Math.max(...gaps) }));
}

/** Whether one step is fully beside, before or after the other one. */
function isApart({ start, end, gap }: Step, other: Step): boolean {
  const line = subtract2d(end, start);
  const limit = (gap + other.gap + PRECISION_INTERSECTION) * Math.hypot(...line);
  const isOutside = (measure: typeof dotProduct2d, length: number) => {
    const values = [other.start, other.end].map((p) => measure(line, subtract2d(p, start)));
    return values.every((v) => v < -limit) || values.every((v) => v > length + limit);
  };
  return isOutside(crossProduct2d, 0) || isOutside(dotProduct2d, dotProduct2d(line, line));
}

/** The points where two curves can meet. The search goes on in each two steps that are near. */
function* meetings(first: Step[], second: Step[]): Generator<Point2D> {
  for (const a of first) {
    for (const b of second) {
      if (isApart(a, b) || isApart(b, a)) continue;
      if (a.gap + b.gap > PRECISION_INTERSECTION / 10) {
        yield* meetings(stepsAlong(a.curve, a.from, a.to), stepsAlong(b.curve, b.from, b.to));
        continue;
      }
      const other = subtract2d(b.end, b.start);
      const cross = crossProduct2d(subtract2d(a.end, a.start), other);
      const fraction = cross && crossProduct2d(subtract2d(b.start, a.start), other) / cross;
      yield a.curve.value(a.from + Math.min(1, Math.max(0, fraction)) * (a.to - a.from));
    }
  }
}

/** The points where two curves meet. Where they run together, only the ends of that part. */
function contactsOf(a: Curve2D, b: Curve2D, places: Generator<Point2D>): Point2D[] {
  let place = places.next();
  if (place.done) return [];
  const isOnBoth = (p: Point2D) => [a, b].every((c) => c.distanceFrom(p) < PRECISION_OFFSET);
  const runTogether = (p: Point2D, q: Point2D) => {
    const from = unwrap(a.parameter(p, PRECISION_OFFSET));
    const to = unwrap(a.parameter(q, PRECISION_OFFSET));
    return [0.3, 0.6].every((f) => isOnBoth(a.value(from + f * (to - from))));
  };
  const found = [a.firstPoint, a.lastPoint, b.firstPoint, b.lastPoint].filter(isOnBoth);
  if (found.some((p) => found.some((q) => !samePoint(p, q) && runTogether(p, q)))) return found;
  for (; !place.done; place = places.next()) {
    const p = place.value;
    if (isOnBoth(p) && !found.some((q) => runTogether(p, q))) found.push(p);
  }
  return found;
}

/** The pieces of a curve between the points. */
function cutAt(curve: Curve2D, points: Point2D[] = []): Curve2D[] {
  if (!points.length) return [curve];
  const parameters = points.map((point) => unwrap(curve.parameter(point, PRECISION_OFFSET)));
  const all = curve.splitAt(parameters, PRECISION_INTERSECTION / 1000);
  return all.filter((c) => [c.firstPoint, c.lastPoint].some((p) => !samePoint(p, pointAt(c, 0.5))));
}

/** The winding of an outline on the left and on the right of the middle of a piece. */
function windingsAt(piece: Curve2D, outline: Step[]): Winding {
  const middle = pointAt(piece, 0.5);
  const [x, y] = subtract2d(pointAt(piece, 0.51), pointAt(piece, 0.49));
  // From the middle to the left. It meets the piece, and each outline that shares it, at 0.
  const ray: Point2D = [-y, x];
  const isLeft = (p: Point2D) => crossProduct2d(ray, subtract2d(p, middle)) >= 0;
  let [left, right] = [0, 0];
  outline.forEach(({ curve, from, to, start }, i) => {
    const side = isLeft(outline[(i + 1) % outline.length]?.start ?? start);
    if (side === isLeft(start)) return;
    for (let n = 0; n < 40; n++) {
      const half = (from + to) / 2;
      if (isLeft(curve.value(half)) === side) to = half;
      else from = half;
    }
    const distance = dotProduct2d(ray, subtract2d(curve.value(to), middle)) / Math.hypot(x, y);
    if (distance > PRECISION_OFFSET) left += side ? 1 : -1;
    if (distance > -PRECISION_OFFSET) right += side ? 1 : -1;
  });
  return [left, right];
}

/** The pieces with the filled area on one side only, once each, with that side on the right. */
function edgesOf(pieces: Piece[], owner: number): Curve2D[] {
  return pieces.flatMap(({ curve, windings, sum: [left, right] }) => {
    const isCopy = windings.slice(0, owner).some(([l, r]) => l !== r);
    if (isCopy || (left === 0) === (right === 0)) return [];
    const edge = left ? curve.clone() : curve;
    if (left) edge.reverse();
    return [edge];
  });
}

/** The closed loops of `edges`, or null if a loop stays open. The right of each edge is filled. */
function loopsOf(edges: Curve2D[]): Blueprint[] | null {
  const unused = new Set(edges);
  const loops: Blueprint[] = [];
  const path: Curve2D[] = [];
  for (const start of unused) {
    let edge: Curve2D | undefined = start;
    while (edge) {
      unused.delete(edge);
      path.push(edge);
      const end: Point2D = edge.lastPoint;
      const visited = path.findIndex((curve) => samePoint(curve.firstPoint, end));
      if (visited >= 0) loops.push(new Blueprint(path.splice(visited)));
      if (!path.length) break;
      // The filled area is counterclockwise from the way back, up to the next edge.
      const back = polarAngle2d(end, pointAt(edge, 0.98)) - 4 * Math.PI;
      const turn = (c: Curve2D) => (polarAngle2d(end, pointAt(c, 0.02)) - back) % (2 * Math.PI);
      const next = [...unused].filter((curve) => samePoint(curve.firstPoint, end));
      edge = next.sort((a, b) => turn(a) - turn(b))[0];
    }
    if (path.length) return null;
  }
  return loops;
}

/**
 * The outlines of the area that `outlines` fill by the nonzero rule, which fonts use. Outlines
 * that only touch, or that are fully inside each other, come back unchanged. But an outline that
 * touches inside the filled area goes. Each curve must run along its outline.
 */
export function fillNonzero(outlines: Blueprint[]): Blueprint[] {
  const cuts = new Map(outlines.flatMap(({ curves }) => curves.map((c) => [c, [] as Point2D[]])));
  const traces = new Map<Curve2D, Step[]>();
  const traceOf = (c: Curve2D) => {
    const trace = traces.get(c) ?? stepsAlong(c, c.firstParameter, c.lastParameter);
    traces.set(c, trace);
    return trace;
  };
  const addContacts = (a: Curve2D, b: Curve2D) => {
    if (!isNear(a.boundingBox, b.boundingBox)) return;
    const contacts = contactsOf(a, b, meetings(traceOf(a), traceOf(b)));
    for (const curve of [a, b]) cuts.get(curve)?.push(...contacts);
  };
  outlines.forEach((first, i) => {
    first.curves.forEach((a, n) => {
      // The curves next to each other in one outline always meet, so they do not count.
      for (const b of first.curves.slice(n + 2, n ? undefined : -1)) addContacts(a, b);
    });
    for (const second of outlines.slice(i + 1)) {
      if (!isNear(first.boundingBox, second.boundingBox)) continue;
      for (const a of first.curves) for (const b of second.curves) addContacts(a, b);
    }
  });
  if ([...cuts.values()].every((points) => !points.length)) return outlines;

  const pieceOf = (curve: Curve2D): Piece => {
    const windings = outlines.map(({ boundingBox: box, curves }): Winding =>
      isNear(box, curve.boundingBox) ? windingsAt(curve, curves.flatMap(traceOf)) : [0, 0]
    );
    return { curve, windings, sum: windings.reduce((a, b) => add2d(a, b), [0, 0]) };
  };
  const pieces = outlines.map((o) => o.curves.flatMap((c) => cutAt(c, cuts.get(c))).map(pieceOf));
  // An outline overlaps another one that is on the inner side of a piece, but not around each piece.
  const isOverlap = pieces.some((own, i) => {
    const isTouching = outlines[i]?.curves.some((curve) => cuts.get(curve)?.length);
    if (isTouching && own.every(({ sum }) => sum.every(Boolean))) return true;
    return outlines.some((_, j) => {
      if (i === j) return new Set(own.map(({ windings: w }) => String(w[i]))).size > 1;
      const isInner = own.some(({ windings: w }) => w[j]?.[w[i]?.[0] ? 0 : 1]);
      return isInner && !own.every(({ windings: w }) => w[j]?.every(Boolean));
    });
  });
  const edges = isOverlap ? pieces.flatMap(edgesOf) : [];
  const filled = (isOverlap && loopsOf(edges)) || outlines;
  const kept = new Set([...cuts.keys(), ...filled.flatMap(({ curves }) => curves)]);
  for (const curve of [...edges, ...pieces.flat().map((piece) => piece.curve)])
    if (!kept.has(curve)) curve.delete();
  return filled;
}
