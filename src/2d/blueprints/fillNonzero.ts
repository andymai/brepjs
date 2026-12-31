import { unwrapOr } from '@/core/result.js';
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

/** Whether the kernel joins two ends. It leaves a wire open if the distance is larger than 1e-7. */
export const isJoined = (a: Point2D, b: Point2D) => samePoint(a, b, PRECISION_OFFSET * 10);

/** A step along a curve, which stays within `gap` of the line from `start` to `end`. */
type Step = { curve: Curve2D; from: number; to: number; start: Point2D; end: Point2D; gap: number };

/** How many times an outline goes around the points on each side of a piece. */
type Winding = [left: number, right: number];

/** A piece of an outline, with the winding of each outline and the sum of them. */
interface Piece {
  curve: Curve2D;
  windings: Winding[];
  sum: Point2D;
}

export const pointAt = (curve: Curve2D, fraction: number) =>
  curve.value(curve.firstParameter + fraction * (curve.lastParameter - curve.firstParameter));

export const hasLength = (c: Curve2D) =>
  ![c.lastPoint, pointAt(c, 0.5)].every((p) => isJoined(p, c.firstPoint));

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
  const limit = (gap + other.gap + PRECISION_INTERSECTION) * distance2d(line);
  const isOutside = (measure: typeof dotProduct2d, length: number) => {
    const values = [other.start, other.end].map((p) => measure(line, subtract2d(p, start)));
    return values.every((v) => v < -limit) || values.every((v) => v > length + limit);
  };
  return isOutside(crossProduct2d, 0) || isOutside(dotProduct2d, dotProduct2d(line, line));
}

/** The points where two curves can meet. The search goes on in each two steps that are near. */
function* meetings(first: Step[], second: Step[], before = Infinity): Generator<Point2D> {
  for (const a of first) {
    for (const b of second) {
      if (isApart(a, b) || isApart(b, a)) continue;
      const gap = a.gap + b.gap;
      // At large coordinates, a rounding error stays in the gap, and more steps do not help.
      if (gap > PRECISION_INTERSECTION / 10 && gap < before / 4) {
        yield* meetings(stepsAlong(a.curve, a.from, a.to), stepsAlong(b.curve, b.from, b.to), gap);
        continue;
      }
      const other = subtract2d(b.end, b.start);
      const cross = crossProduct2d(subtract2d(a.end, a.start), other);
      const fraction = cross && crossProduct2d(subtract2d(b.start, a.start), other) / cross;
      yield a.curve.value(a.from + Math.min(1, Math.max(0, fraction)) * (a.to - a.from));
    }
  }
}

/** The parameter of a point, or NaN if the point is not on the curve. */
function parameterOf(curve: Curve2D, point: Point2D): number {
  // At an end, the exact parameter makes sure that a cut leaves no very short piece.
  if (samePoint(point, curve.firstPoint, PRECISION_OFFSET)) return curve.firstParameter;
  if (samePoint(point, curve.lastPoint, PRECISION_OFFSET)) return curve.lastParameter;
  return unwrapOr(curve.parameter(point, PRECISION_OFFSET), NaN);
}

/** The points where two curves meet. Where they run together, only the ends of that part. */
function contactsOf(a: Curve2D, b: Curve2D, places: Generator<Point2D>): Point2D[] {
  let place = places.next();
  if (place.done) return [];
  const isOnBoth = (p: Point2D) => [a, b].every((c) => !isNaN(parameterOf(c, p)));
  const runTogether = (p: Point2D, q: Point2D) => {
    const [from, to] = [parameterOf(a, p), parameterOf(a, q)];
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
    const distance = dotProduct2d(ray, subtract2d(curve.value(to), middle)) / distance2d(ray);
    if (distance > PRECISION_OFFSET) left += side ? 1 : -1;
    if (distance > -PRECISION_OFFSET) right += side ? 1 : -1;
  });
  return [left, right];
}

/** Whether the area on one side of a piece is filled: 0 is the left side, and 1 is the right side. */
type IsFilled = (piece: Piece, side: 0 | 1) => boolean;

/** Copies of the pieces with the filled area on one side only, with that side on the right. */
function edgesOf(pieces: Piece[], owner: number, isFilled: IsFilled): Curve2D[] {
  return pieces.flatMap((piece) => {
    const { curve, windings } = piece;
    const isCopy = windings.slice(0, owner).some(([l, r]) => l !== r);
    const left = isFilled(piece, 0);
    if (isCopy || left === isFilled(piece, 1)) return [];
    const edge = curve.clone();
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
      const visited = path.findIndex((curve) => isJoined(curve.firstPoint, end));
      if (visited >= 0) loops.push(new Blueprint(path.splice(visited)));
      if (!path.length) break;
      // The filled area is counterclockwise from the way back, up to the next edge.
      const back = polarAngle2d(end, pointAt(edge, 0.98)) - 4 * Math.PI;
      const turn = (c: Curve2D) => (polarAngle2d(end, pointAt(c, 0.02)) - back) % (2 * Math.PI);
      const next = [...unused].filter((curve) => isJoined(curve.firstPoint, end));
      edge = next.sort((a, b) => turn(a) - turn(b))[0];
    }
    if (path.length) return null;
  }
  return loops;
}

export function deleteUnused(curves: Curve2D[], used: Curve2D[]): void {
  const kept = new Set(used);
  for (const curve of curves) if (!kept.has(curve)) curve.delete();
}

/** The parameters where the outlines touch or cross each other or themselves. */
function contactsBetween(outlines: Blueprint[]) {
  // The parameters where each curve is cut. The first one makes no cut, but `splitAt` needs one.
  const cuts = new Map(outlines.flatMap((o) => o.curves.map((c) => [c, [c.firstParameter]])));
  const traces = new Map<Curve2D, Step[]>();
  const traceOf = (c: Curve2D) => {
    const trace = traces.get(c) ?? stepsAlong(c, c.firstParameter, c.lastParameter);
    traces.set(c, trace);
    return trace;
  };
  const addContacts = (a: Curve2D, b: Curve2D) => {
    if (!isNear(a.boundingBox, b.boundingBox)) return;
    const contacts = contactsOf(a, b, meetings(traceOf(a), traceOf(b)));
    for (const c of [a, b]) cuts.get(c)?.push(...contacts.map((p) => parameterOf(c, p)));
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
  return { cuts, traceOf };
}

/** The outlines, cut at these parameters. `pieces` has each part with a length and its windings. */
function piecesOf(
  outlines: Blueprint[],
  cuts: Map<Curve2D, number[]>,
  traceOf: (curve: Curve2D) => Step[]
) {
  const pieceOf = (curve: Curve2D): Piece => {
    const windings = outlines.map(({ boundingBox: box, curves }): Winding =>
      isNear(box, curve.boundingBox) ? windingsAt(curve, curves.flatMap(traceOf)) : [0, 0]
    );
    return { curve, windings, sum: windings.reduce((a, b) => add2d(a, b), [0, 0]) };
  };
  const cut = (c: Curve2D) => c.splitAt(cuts.get(c) ?? [], PRECISION_INTERSECTION / 1000);
  const parts = outlines.map(({ curves }) => curves.flatMap(cut));
  const pieces = parts.map((own) => own.filter(hasLength).map(pieceOf));
  return { parts, pieces };
}

/**
 * The outlines of the area that `outlines` fill by the nonzero rule, which fonts use. Outlines
 * that only touch, or that are fully inside each other, come back unchanged. But an outline that
 * touches inside the filled area goes. Each curve must run along its outline. This function
 * deletes the curves of `outlines` that the result does not use.
 */
export function fillNonzero(outlines: Blueprint[]): Blueprint[] {
  const { cuts, traceOf } = contactsBetween(outlines);
  const isCut = (curve: Curve2D) => (cuts.get(curve)?.length ?? 0) > 1;
  if (![...cuts.keys()].some(isCut)) return outlines;

  const { parts, pieces } = piecesOf(outlines, cuts, traceOf);
  // An outline overlaps another one that is on the inner side of a piece, but not around each piece.
  const isOverlap = pieces.some((own, i) => {
    if (outlines[i]?.curves.some(isCut) && own.every(({ sum }) => sum.every(Boolean))) return true;
    return outlines.some((_, j) => {
      if (i === j) return new Set(own.map(({ windings: w }) => String(w[i]))).size > 1;
      const isInner = own.some(({ windings: w }) => w[j]?.[w[i]?.[0] ? 0 : 1]);
      return isInner && !own.every(({ windings: w }) => w[j]?.every(Boolean));
    });
  });
  const isFilled: IsFilled = ({ sum }, side) => sum[side] !== 0;
  const edges = isOverlap ? pieces.flatMap((own, i) => edgesOf(own, i, isFilled)) : [];
  const filled = (isOverlap && loopsOf(edges)) || outlines;
  deleteUnused(
    [...cuts.keys(), ...parts.flat(), ...edges],
    filled.flatMap(({ curves }) => curves)
  );
  return filled;
}

/**
 * The same as {@link fillNonzero}, but the direction also counts for an outline that is fully
 * inside another one. If both run in the same direction, the inner outline goes.
 */
export function fillNested(outlines: Blueprint[]): Blueprint[] {
  const filled = fillNonzero(outlines);
  if (filled !== outlines) return filled;
  const traces = outlines.map(({ curves }) =>
    curves.flatMap((c) => stepsAlong(c, c.firstParameter, c.lastParameter))
  );
  const kept = outlines.filter(({ curves: [curve] }, i) => {
    if (!curve) return false;
    const windings = outlines.map(({ boundingBox }, j) =>
      isNear(boundingBox, curve.boundingBox) ? windingsAt(curve, traces[j] ?? []) : [0, 0]
    );
    const inner = windings[i]?.[0] ? 0 : 1;
    const inside = windings.reduce((sum, winding) => sum + (winding[inner] ?? 0), 0);
    const around = inside - (windings[i]?.[inner] ?? 0);
    return (inside === 0) !== (around === 0);
  });
  const curvesOf = (all: Blueprint[]) => all.flatMap(({ curves }) => curves);
  deleteUnused(curvesOf(outlines), curvesOf(kept));
  return kept;
}

/**
 * The outlines of the area where `isIn` is true, or null if a loop stays open. `isIn` gets
 * whether a point is in each of the two outlines. Each curve must run along its outline.
 * The result has its own curves.
 */
export function combineOutlines(
  first: Blueprint,
  second: Blueprint,
  isIn: (inFirst: boolean, inSecond: boolean) => boolean
): Blueprint[] | null {
  const outlines = [first, second];
  const { cuts, traceOf } = contactsBetween(outlines);
  const isFilled: IsFilled = ({ windings: [a, b] }, side) => isIn(!!a?.[side], !!b?.[side]);
  const { parts, pieces } = piecesOf(outlines, cuts, traceOf);
  const edges = pieces.flatMap((own, i) => edgesOf(own, i, isFilled));
  const loops = loopsOf(edges);
  const used = loops ? loops.flatMap(({ curves }) => curves) : [];
  deleteUnused([...parts.flat(), ...edges], [...cuts.keys(), ...used]);
  return loops;
}
