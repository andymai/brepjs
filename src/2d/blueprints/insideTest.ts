import { getKernel } from '@/kernel/index.js';
import type { BoundingBox2d, Curve2D, Point2D } from '@/2d/lib/index.js';
import { distance2d, make2dSegmentCurve, samePoint } from '@/2d/lib/index.js';

/** Targets in different directions, so that no corner is near the line to each of them. */
function outsidePoints(box: BoundingBox2d): Point2D[] {
  const [[xMin, yMin], [xMax, yMax]] = box.bounds;
  const at = (u: number, v: number): Point2D => [
    xMin + u * (xMax - xMin),
    yMin + v * (yMax - yMin),
  ];
  return [
    box.outsidePoint(),
    at(-0.01, 0.3819),
    at(0.4142, 1.01),
    at(1.01, 0.2718),
    at(0.618, -0.01),
  ];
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
  // The kernels accept a crossing that is up to 1e-6 past the end of a curve.
  const nearEnd = Math.max(1e-5 * length, 2e-6);

  const seen: Point2D[] = [];
  let clear = true;
  for (const curve of curves) {
    if (curve.boundingBox.isOut(line.boundingBox)) continue;
    const { points, segments } = kernel.intersectCurves2d(line.wrapped, curve.wrapped, 1e-9);
    if (segments.length) clear = false;
    for (const segment of segments) segment.delete();

    for (const hit of points) {
      if (seen.some((s) => samePoint(s, hit, 1e-9))) continue;
      seen.push(hit);
      if (!clear) continue;
      const foot = kernel.projectPointOnCurve2d(curve.wrapped, hit[0], hit[1]);
      const [tx, ty] = foot ? kernel.evaluateCurve2dD1(curve.wrapped, foot.param).tangent : [0, 0];
      const across = (target[0] - point[0]) * ty - (target[1] - point[1]) * tx;
      clear =
        distance2d(hit, curve.firstPoint) > nearEnd &&
        distance2d(hit, curve.lastPoint) > nearEnd &&
        Math.abs(across) > 0.01 * length * Math.hypot(tx, ty);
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
