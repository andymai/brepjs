import { getKernel } from '@/kernel/index.js';
import { getAtOrThrow } from '@/utils/arrayAccess.js';
import { Curve2D } from './curve2D.js';
import type { Point2D } from './definitions.js';
import { PRECISION_INTERSECTION, PRECISION_POINT } from './precision.js';
import { angle2d, distance2d, samePoint, subtract2d } from './vectorOperations.js';

/** A turn is not permitted when it moves a point of the curve by more than this many gaps. */
const MAX_MOVE = 10;

function movePole(curve: Curve2D, end: Point2D): Curve2D | null {
  if (curve.geomType !== 'BEZIER_CURVE') return null;
  const poles = getKernel().getCurve2dBezierPoles(curve.wrapped);
  const [first, last] = [poles?.[0], poles?.at(-1)];
  if (!poles || !first || !last) return null;
  // A trimmed curve gives the poles of the curve below it.
  if (distance2d(first, curve.firstPoint) > PRECISION_INTERSECTION) return null;
  if (distance2d(last, curve.lastPoint) > PRECISION_INTERSECTION) return null;
  return new Curve2D(getKernel().makeBezier2d([...poles.slice(0, -1), end]));
}

function turn(curve: Curve2D, end: Point2D): Curve2D | null {
  const { firstPoint, lastPoint } = curve;
  const [from, to] = [subtract2d(lastPoint, firstPoint), subtract2d(end, firstPoint)];
  const [chord, newChord] = [distance2d(from), distance2d(to)];
  const [min, max] = curve.boundingBox.bounds;
  if (newChord < PRECISION_INTERSECTION || distance2d(min, max) > MAX_MOVE * chord) return null;
  const [x, y] = firstPoint;
  const turned = new Curve2D(getKernel().rotateCurve2d(curve.wrapped, angle2d(from, to), x, y));
  try {
    return new Curve2D(getKernel().scaleCurve2d(turned.wrapped, newChord / chord, x, y));
  } finally {
    turned.delete();
  }
}

const withEndAt = (curve: Curve2D, end: Point2D) => movePole(curve, end) ?? turn(curve, end);

function withStartAt(curve: Curve2D, start: Point2D): Curve2D | null {
  const reversed = curve.clone();
  try {
    reversed.reverse();
    const moved = withEndAt(reversed, start);
    moved?.reverse();
    return moved;
  } finally {
    reversed.delete();
  }
}

/**
 * The curves of an outline without the small gaps between neighbours. The kernels join two points
 * only when they are nearer to each other than {@link samePoint} asks for. A curve that does not
 * change is the same object in the result.
 */
export function closeGaps(curves: readonly Curve2D[], largestGap = PRECISION_POINT): Curve2D[] {
  const result = [...curves];
  const replace = (index: number, moved: Curve2D) => {
    const old = getAtOrThrow(result, index);
    if (old !== curves[index]) old.delete();
    result[index] = moved;
  };
  for (let i = 0; i < result.length; i++) {
    const nextIndex = (i + 1) % result.length;
    const [curve, next] = [getAtOrThrow(result, i), getAtOrThrow(result, nextIndex)];
    const [end, start] = [curve.lastPoint, next.firstPoint];
    const gap = distance2d(end, start);
    if (gap <= PRECISION_INTERSECTION || !samePoint(end, start, largestGap)) continue;
    const moved = withEndAt(curve, start);
    if (moved) {
      replace(i, moved);
      continue;
    }
    const movedNext = withStartAt(next, end);
    if (movedNext) replace(nextIndex, movedNext);
  }
  return result;
}

/** Call `use` with the curves of {@link closeGaps}, and then delete the new ones. */
export function withClosedGaps<T>(curves: readonly Curve2D[], use: (closed: Curve2D[]) => T): T {
  const closed = closeGaps(curves);
  try {
    return use(closed);
  } finally {
    closed.forEach((curve, i) => {
      if (curve !== curves[i]) curve.delete();
    });
  }
}
