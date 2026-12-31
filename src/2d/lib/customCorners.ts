import { Curve2D } from './curve2D.js';
import type { Point2D } from './definitions.js';
import { isPoint2D } from './definitions.js';
import { intersectCurves } from './intersections.js';
import { unwrap, isOk } from '@/core/result.js';
import {
  make2dArcFromCenter,
  make2dCircle,
  make2dSegmentCurve,
  make2dThreePointArc,
} from './makeCurves.js';
import { make2dOffset } from './offset.js';
import { PRECISION_POINT } from './precision.js';
import {
  add2d,
  crossProduct2d,
  normalize2d,
  samePoint,
  scalarMultiply2d,
  squareDistance2d,
} from './vectorOperations.js';

/**
 * The offset curves of a corner can cross more than once (a line and an arc
 * meeting at both ends of a semicircle); the fillet center is the crossing
 * nearest the corner, whatever order the intersector reports them in.
 */
function nearestTo(points: Point2D[], corner: Point2D): Point2D | undefined {
  let best: Point2D | undefined;
  for (const p of points) {
    if (!best || squareDistance2d(p, corner) < squareDistance2d(best, corner)) best = p;
  }
  return best;
}

/** Unwrap an intersection, discarding the common-segment curves the caller does not use. */
function intersectionPoints(first: Curve2D, second: Curve2D): Point2D[] {
  const result = unwrap(intersectCurves(first, second));
  result.commonSegments.forEach((c) => {
    c.delete();
  });
  return result.intersections;
}

/**
 * Delete the split pieces the caller is discarding. `splitAt` returns the curve
 * itself when there is nothing to split, so the source is never deleted here.
 */
function disposeSplitPieces(pieces: Curve2D[], source: Curve2D, kept?: Curve2D): void {
  pieces.forEach((piece) => {
    if (piece !== source && piece !== kept) piece.delete();
  });
}

/**
 * Run `split` and, if it throws, dispose the pieces an earlier split already
 * produced. Splitting the second curve of a corner can fail (its parameter may
 * not project onto the offset), stranding the first curve's pieces.
 */
function splitOrDiscard(
  split: () => Curve2D[],
  earlier: { pieces: Curve2D[]; source: Curve2D }
): Curve2D[] {
  try {
    return split();
  } catch (e) {
    disposeSplitPieces(earlier.pieces, earlier.source);
    throw e;
  }
}

/** The sine of the angle from the end of the first curve to the start of the second one. */
function turnBetween(first: Curve2D, second: Curve2D): number {
  const [from, to] = [first.tangentAt(1), second.tangentAt(0)];
  const lengths = Math.hypot(...from) * Math.hypot(...to);
  return lengths && crossProduct2d(from, to) / lengths;
}

/** Whether the two curves are in line, as near as the coordinates of a point can say. */
export function isInLine(first: Curve2D, second: Curve2D): boolean {
  return Math.abs(turnBetween(first, second)) < PRECISION_POINT;
}

/**
 * The part of a curve that a corner leaves: from its start to `point`, or from `point` to its end.
 * `null` when the corner needs the whole curve.
 */
function trimAt(curve: Curve2D, point: Point2D, keep: 'start' | 'end'): Curve2D | null {
  if (samePoint(point, keep === 'start' ? curve.firstPoint : curve.lastPoint)) return null;
  const pieces = curve.splitAt([unwrap(curve.parameter(point, 1e-6))]);
  const kept = keep === 'start' ? pieces[0] : pieces.at(-1);
  disposeSplitPieces(pieces, curve, kept);
  return kept ?? null;
}

function removeCorner(firstCurve: Curve2D, secondCurve: Curve2D, radius: number) {
  if (isInLine(firstCurve, secondCurve)) return null;

  const orientationCorrection = turnBetween(firstCurve, secondCurve) > 0 ? -1 : 1;
  const offset = Math.abs(radius) * orientationCorrection;

  let firstOffset: ReturnType<typeof make2dOffset> | null = null;
  let secondOffset: ReturnType<typeof make2dOffset> | null = null;

  try {
    firstOffset = make2dOffset(firstCurve, offset);
    secondOffset = make2dOffset(secondCurve, offset);

    if (!(firstOffset instanceof Curve2D) || !(secondOffset instanceof Curve2D)) {
      return null;
    }
    const firstOffsetCurve: Curve2D = firstOffset;
    const secondOffsetCurve: Curve2D = secondOffset;

    const intersectionResult = intersectCurves(firstOffsetCurve, secondOffsetCurve, 1e-9);
    if (!isOk(intersectionResult)) {
      return null;
    }
    intersectionResult.value.commonSegments.forEach((c) => {
      c.delete();
    });

    const potentialCenter = nearestTo(intersectionResult.value.intersections, firstCurve.lastPoint);
    if (!isPoint2D(potentialCenter)) {
      return null;
    }
    const center = potentialCenter;

    const tangentPoint = (offsetCurve: Curve2D): Point2D => {
      const [x, y] = offsetCurve.tangentAt(center);
      return add2d(center, scalarMultiply2d(normalize2d([-y, x]), offset));
    };
    const start = tangentPoint(firstOffsetCurve);
    const end = tangentPoint(secondOffsetCurve);
    if (samePoint(start, end)) return null;

    const first = trimAt(firstCurve, start, 'start');
    try {
      const second = trimAt(secondCurve, end, 'end');
      return {
        first,
        second,
        start: first ? first.lastPoint : firstCurve.firstPoint,
        end: second ? second.firstPoint : secondCurve.lastPoint,
        center,
      };
    } catch (e) {
      if (first !== firstCurve) first?.delete();
      throw e;
    }
  } finally {
    if (firstOffset instanceof Curve2D) firstOffset.delete();
    if (secondOffset instanceof Curve2D) secondOffset.delete();
  }
}

/** A new corner. `first` or `second` is `null` when the corner uses the whole curve. */
export interface CornerParts {
  first: Curve2D | null;
  joint: Curve2D;
  second: Curve2D | null;
}

export const cornerCurves = ({ first, joint, second }: CornerParts): Curve2D[] =>
  [first, joint, second].filter((curve) => curve !== null);

function makeCornerParts(
  firstCurve: Curve2D,
  secondCurve: Curve2D,
  radius: number,
  makeJoint: (start: Point2D, end: Point2D, center: Point2D) => Curve2D
): CornerParts | null {
  const cornerRemoved = removeCorner(firstCurve, secondCurve, radius);
  if (!cornerRemoved) return null;
  const { first, second, start, end, center } = cornerRemoved;
  try {
    return { first, joint: makeJoint(start, end, center), second };
  } catch (e) {
    if (first !== firstCurve) first?.delete();
    if (second !== secondCurve) second?.delete();
    throw e;
  }
}

/** The arc of a fillet between two curves, or `null` when there is no corner to round. */
export const filletParts = (first: Curve2D, second: Curve2D, radius: number) =>
  makeCornerParts(first, second, radius, make2dArcFromCenter);

/** The line of a chamfer between two curves, or `null` when there is no corner to cut. */
export const chamferParts = (first: Curve2D, second: Curve2D, radius: number) =>
  makeCornerParts(first, second, radius, make2dSegmentCurve);

/**
 * Insert a circular fillet arc at the corner between two curves.
 *
 * Trims both curves and inserts a tangent arc of the given radius. A curve that the arc uses
 * completely is not in the result. Returns the original curves unmodified when they are collinear.
 *
 * @example
 * ```ts
 * const segments = filletCurves(line1, line2, 5);
 * // [trimmedLine1, filletArc, trimmedLine2]
 * ```
 */
export function filletCurves(firstCurve: Curve2D, secondCurve: Curve2D, radius: number) {
  const parts = filletParts(firstCurve, secondCurve, radius);
  return parts ? cornerCurves(parts) : [firstCurve, secondCurve];
}

/**
 * Insert a straight chamfer segment at the corner between two curves.
 *
 * Trims both curves and connects them with a line segment. A curve that the chamfer uses
 * completely is not in the result. Returns the original curves unmodified when they are collinear.
 */
export function chamferCurves(firstCurve: Curve2D, secondCurve: Curve2D, radius: number) {
  const parts = chamferParts(firstCurve, secondCurve, radius);
  return parts ? cornerCurves(parts) : [firstCurve, secondCurve];
}

/**
 * Insert a dogbone fillet at an inner corner for CNC milling clearance.
 *
 * Creates a circular arc that extends past the original corner so that a
 * round end-mill of the given radius can fully reach the corner.
 */
export function dogboneFilletCurves(firstCurve: Curve2D, secondCurve: Curve2D, radius: number) {
  const tgt1 = normalize2d(firstCurve.tangentAt(1));
  const tgt2 = normalize2d(secondCurve.tangentAt(0));

  const sinAngle = crossProduct2d(tgt1, tgt2);
  const a = Math.asin(sinAngle);
  // This cover the case when the curves are colinear
  if (Math.abs(sinAngle) < 1e-10) return [firstCurve, secondCurve];
  const orientationCorrection = sinAngle > 0 ? -1 : 1;

  const offset = Math.abs(radius) * Math.sin(a / 2) * orientationCorrection;

  let firstOffset: ReturnType<typeof make2dOffset> | null = null;
  let secondOffset: ReturnType<typeof make2dOffset> | null = null;
  let circle: Curve2D | null = null;

  try {
    firstOffset = make2dOffset(firstCurve, offset);
    secondOffset = make2dOffset(secondCurve, offset);

    if (!(firstOffset instanceof Curve2D) || !(secondOffset instanceof Curve2D)) {
      return [firstCurve, secondCurve];
    }

    const intersectionResult2 = intersectCurves(firstOffset, secondOffset, 1e-9);
    if (!isOk(intersectionResult2)) {
      return [firstCurve, secondCurve];
    }
    intersectionResult2.value.commonSegments.forEach((c) => {
      c.delete();
    });
    const potentialCenter = nearestTo(
      intersectionResult2.value.intersections,
      firstCurve.lastPoint
    );
    if (!isPoint2D(potentialCenter)) {
      return [firstCurve, secondCurve];
    }

    circle = make2dCircle(radius, potentialCenter);
    const firstInt = intersectionPoints(firstCurve, circle)[0];
    const secondInt = intersectionPoints(secondCurve, circle).at(-1);

    if (!firstInt || !secondInt) return [firstCurve, secondCurve];

    const firstSplit = firstCurve.splitAt([firstInt]);
    const secondSplit = splitOrDiscard(() => secondCurve.splitAt([secondInt]), {
      pieces: firstSplit,
      source: firstCurve,
    });
    const firstPart = firstSplit[0];
    const secondPart = secondSplit[secondSplit.length - 1];

    if (!firstPart || !secondPart) {
      disposeSplitPieces(firstSplit, firstCurve);
      disposeSplitPieces(secondSplit, secondCurve);
      return [firstCurve, secondCurve];
    }

    disposeSplitPieces(firstSplit, firstCurve, firstPart);
    disposeSplitPieces(secondSplit, secondCurve, secondPart);

    try {
      return [
        firstPart,
        make2dThreePointArc(firstPart.lastPoint, firstCurve.lastPoint, secondPart.firstPoint),
        secondPart,
      ];
    } catch {
      if (firstPart !== firstCurve) firstPart.delete();
      if (secondPart !== secondCurve) secondPart.delete();
      return [firstCurve, secondCurve];
    }
  } finally {
    if (firstOffset instanceof Curve2D) firstOffset.delete();
    if (secondOffset instanceof Curve2D) secondOffset.delete();
    circle?.delete();
  }
}
