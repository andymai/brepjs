import { getKernel } from '@/kernel/index.js';
import type { BoundingBox2d, Point2D } from '@/2d/lib/index.js';
import {
  add2d,
  crossProduct2d,
  Curve2D,
  distance2d,
  make2dSegmentCurve,
  polarToCartesian,
  samePoint,
  subtract2d,
} from '@/2d/lib/index.js';

const MAX_LINES = 16;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** The kernels accept a crossing that is up to this far past the end of a curve. */
const REACH = 1e-6;

/** Says if the line through the points has the full box on one side, with more than `REACH` between. */
function lineMisses(box: BoundingBox2d, point: Point2D, target: Point2D): boolean {
  const [[xMin, yMin], [xMax, yMax]] = box.bounds;
  const direction = subtract2d(target, point);
  const corners: Point2D[] = [
    [xMin, yMin],
    [xMin, yMax],
    [xMax, yMin],
    [xMax, yMax],
  ];
  const sides = corners.map((corner) => crossProduct2d(direction, subtract2d(corner, point)));
  const reach = REACH * distance2d(direction);
  return Math.min(...sides) > reach || Math.max(...sides) < -reach;
}

/** Says if the point is on one of the curves. */
export function isPointOnOutline(curves: Curve2D[], [x, y]: Point2D): boolean {
  return curves.some((curve) => {
    const [[xMin, yMin], [xMax, yMax]] = curve.boundingBox.bounds;
    const outside = Math.max(xMin - x, x - xMax, yMin - y, y - yMax);
    return outside < REACH && curve.isOnCurve([x, y]);
  });
}

/** Targets outside the box, in directions that are far from each other. */
function* outsidePoints(box: BoundingBox2d): Generator<Point2D> {
  yield box.outsidePoint();
  const radius = distance2d([box.width, box.height]) * 0.51;
  for (let i = 1; i < MAX_LINES; i++) {
    yield add2d(box.center, polarToCartesian(radius, i * GOLDEN_ANGLE));
  }
}

/**
 * Count the crossings of the outline with the line from `point` to `target`.
 *
 * The count is not `clear` when the line meets a corner, runs along a curve, or is almost a
 * tangent. The kernel can then find one crossing or two, whichever side the outline goes to.
 */
function crossings(curves: Curve2D[], point: Point2D, target: Point2D) {
  const kernel = getKernel();
  using line = make2dSegmentCurve(point, target);
  const length = distance2d(point, target);
  const nearEnd = Math.max(1e-5 * length, 2 * REACH);

  const seen: Point2D[] = [];
  let clear = true;
  for (const curve of curves) {
    if (curve.boundingBox.isOut(line.boundingBox)) continue;
    if (lineMisses(curve.boundingBox, point, target)) continue;
    const { points, segments } = kernel.intersectCurves2d(line.wrapped, curve.wrapped, 1e-9);
    if (segments.length) clear = false;
    for (const segment of segments) new Curve2D(segment).delete();

    for (const hit of points) {
      if (seen.some((s) => samePoint(s, hit, 1e-9))) continue;
      seen.push(hit);
      if (!clear) continue;
      const foot = kernel.projectPointOnCurve2d(curve.wrapped, hit[0], hit[1]);
      const tangent: Point2D = foot
        ? kernel.evaluateCurve2dD1(curve.wrapped, foot.param).tangent
        : [0, 0];
      const across = crossProduct2d(subtract2d(target, point), tangent);
      clear =
        distance2d(hit, curve.firstPoint) > nearEnd &&
        distance2d(hit, curve.lastPoint) > nearEnd &&
        Math.abs(across) > 0.01 * length * distance2d(tangent);
    }
  }
  return { odd: seen.length % 2 === 1, clear };
}

/**
 * Test whether a point that is not on the outline lies inside it.
 *
 * Take the answer of the first line with a clear count. If no line has one, take the answer of
 * the majority.
 */
export function isPointInside(curves: Curve2D[], box: BoundingBox2d, point: Point2D): boolean {
  let votes = 0;
  for (const target of outsidePoints(box)) {
    const { odd, clear } = crossings(curves, point, target);
    if (clear) return odd;
    votes += odd ? 1 : -1;
  }
  return votes > 0;
}
