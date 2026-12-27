import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  line2d,
  circle2d,
  arc2d,
  arc2dTangent,
  ellipse2d,
  ellipseArc2d,
  bezier2d,
  bspline2d,
  translateCurve2d,
  rotateCurve2d,
  scaleCurve2d,
  mirrorCurve2d,
  mirrorCurve2dAcrossAxis,
  offsetCurve2d,
  evaluateCurve2d,
  tangentCurve2d,
  boundsCurve2d,
  typeCurve2d,
  intersectCurves2d,
  projectPointOnCurve2d,
  distanceBetweenCurves2d,
  liftCurve2dToPlane,
  extractCurve2dFromEdge,
  trimCurve2d,
  copyCurve2d,
  splitCurve2d,
} from '@/2d/curve2dGeometryFns.js';
import type { Curve2DHandle } from '@/core/curve2dHandle.js';
import type { Point2D } from '@/2d/lib/definitions.js';
import { getKernel2D } from '@/kernel/index.js';
import { unwrap, isOk, isErr } from '@/core/result.js';
import { makePlane } from '@/core/planeOps.js';
import { box } from '@/topology/primitiveFns.js';
import { getFaces, getEdges } from '@/topology/shapeFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

// ═══════════════════════════════════════════════════════════════════════════
// Constructors
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve constructors', () => {
  it('creates a 2D line segment', () => {
    const result = line2d([0, 0], [10, 5]);
    expect(isOk(result)).toBe(true);
    using curve = unwrap(result);
    expect(curve.disposed).toBe(false);
  });

  it('creates a 2D circle', () => {
    using curve = unwrap(circle2d([0, 0], 5));
    const type = unwrap(typeCurve2d(curve));
    expect(type.toUpperCase()).toContain('CIRCLE');
  });

  it('rejects circle with non-positive radius', () => {
    expect(isErr(circle2d([0, 0], 0))).toBe(true);
    expect(isErr(circle2d([0, 0], -1))).toBe(true);
  });

  it('creates a 2D arc from 3 points', () => {
    using curve = unwrap(arc2d([0, 0], [5, 5], [10, 0]));
    expect(curve.disposed).toBe(false);
  });

  it('creates a 2D tangent arc', () => {
    using curve = unwrap(arc2dTangent([0, 0], [1, 0], [5, 5]));
    expect(curve.disposed).toBe(false);
  });

  it('creates a 2D ellipse', () => {
    using curve = unwrap(ellipse2d([0, 0], 10, 5));
    const type = unwrap(typeCurve2d(curve));
    expect(type.toUpperCase()).toContain('ELLIPSE');
  });

  it('rejects ellipse with minor > major', () => {
    expect(isErr(ellipse2d([0, 0], 5, 10))).toBe(true);
  });

  it('creates a 2D ellipse arc', () => {
    using curve = unwrap(ellipseArc2d([0, 0], 10, 5, 0, Math.PI / 2));
    expect(curve.disposed).toBe(false);
  });

  it('creates a 2D Bezier curve', () => {
    using curve = unwrap(
      bezier2d([
        [0, 0],
        [3, 5],
        [7, 3],
        [10, 0],
      ])
    );
    expect(curve.disposed).toBe(false);
  });

  it('rejects Bezier with fewer than 2 points', () => {
    expect(isErr(bezier2d([[0, 0]]))).toBe(true);
  });

  it('creates a 2D B-spline through points', () => {
    using curve = unwrap(
      bspline2d([
        [0, 0],
        [3, 5],
        [7, 3],
        [10, 0],
      ])
    );
    expect(curve.disposed).toBe(false);
  });

  describe('B-spline through points', () => {
    const points: Point2D[] = [
      [0, 0],
      [3, 5],
      [7, 3],
      [10, 0],
      [14, 6],
    ];
    const distanceTo = (curve: Curve2DHandle, point: Point2D) =>
      unwrap(projectPointOnCurve2d(curve, point))?.distance;

    it('passes through every point', () => {
      using curve = unwrap(bspline2d(points));
      for (const p of points) expect(distanceTo(curve, p)).toBeLessThan(1e-6);
    });

    it('passes through every point when a point is repeated', () => {
      using curve = unwrap(bspline2d(points.flatMap((p) => [p, p])));
      for (const p of points) expect(distanceTo(curve, p)).toBeLessThan(1e-6);
    });

    it('takes its degree from degMax', () => {
      const midpoints = points.slice(1).map(([x, y], i): Point2D => {
        const [px, py] = points[i] ?? [0, 0];
        return [(x + px) / 2, (y + py) / 2];
      });
      using polyline = unwrap(bspline2d(points, { degMax: 1 }));
      using smooth = unwrap(bspline2d(points, { degMax: 3 }));
      for (const m of midpoints) {
        expect(distanceTo(polyline, m)).toBeLessThan(1e-6);
        expect(distanceTo(smooth, m)).toBeGreaterThan(1e-2);
      }
    });
  });

  it('rejects B-spline with fewer than 2 points', () => {
    expect(isErr(bspline2d([[0, 0]]))).toBe(true);
  });

  it.each([true, false])(
    'makes an ellipse arc for any end angle (counterclockwise: %s)',
    (sense) => {
      const kernel = getKernel2D();
      for (const end of [-1e20, 1e20, -5 * Math.PI, 5 * Math.PI]) {
        const arc = kernel.makeEllipseArc2d(0, 0, 10, 5, 0, end, 1, 0, sense);
        const { first, last } = kernel.getCurve2dBounds(arc);
        expect(last).toBeGreaterThan(first);
      }
    }
  );
});

// ═══════════════════════════════════════════════════════════════════════════
// Transforms
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve transforms', () => {
  it('translates a 2D curve', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    using moved = unwrap(translateCurve2d(curve, 5, 3));
    const pt = unwrap(evaluateCurve2d(moved, 0));
    expect(pt[0]).toBeCloseTo(5, 5);
    expect(pt[1]).toBeCloseTo(3, 5);
  });

  it('rotates a 2D curve by 90 degrees', () => {
    using curve = unwrap(line2d([1, 0], [2, 0]));
    using rotated = unwrap(rotateCurve2d(curve, Math.PI / 2));
    const pt = unwrap(evaluateCurve2d(rotated, 0));
    expect(pt[0]).toBeCloseTo(0, 5);
    expect(pt[1]).toBeCloseTo(1, 5);
  });

  it('scales a 2D curve', () => {
    using curve = unwrap(line2d([1, 0], [2, 0]));
    using scaled = unwrap(scaleCurve2d(curve, 3));
    const pt = unwrap(evaluateCurve2d(scaled, 0));
    expect(pt[0]).toBeCloseTo(3, 5);
    expect(pt[1]).toBeCloseTo(0, 5);
  });

  it('mirrors a 2D curve across a point', () => {
    using curve = unwrap(line2d([1, 0], [2, 0]));
    using mirrored = unwrap(mirrorCurve2d(curve, [0, 0]));
    const pt = unwrap(evaluateCurve2d(mirrored, 0));
    expect(pt[0]).toBeCloseTo(-1, 5);
    expect(pt[1]).toBeCloseTo(0, 5);
  });

  it('mirrors a 2D curve across an axis', () => {
    using curve = unwrap(line2d([1, 1], [2, 1]));
    using mirrored = unwrap(mirrorCurve2dAcrossAxis(curve, [0, 0], [1, 0]));
    const pt = unwrap(evaluateCurve2d(mirrored, 0));
    expect(pt[0]).toBeCloseTo(1, 5);
    expect(pt[1]).toBeCloseTo(-1, 5);
  });

  it('offsets a 2D circle', () => {
    using curve = unwrap(circle2d([0, 0], 5));
    using offset = unwrap(offsetCurve2d(curve, 2));
    expect(offset.disposed).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Queries
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve queries', () => {
  it('evaluates a point on a 2D line', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const bounds = unwrap(boundsCurve2d(curve));
    const midParam = (bounds.first + bounds.last) / 2;
    const pt = unwrap(evaluateCurve2d(curve, midParam));
    expect(pt[0]).toBeCloseTo(5, 5);
    expect(pt[1]).toBeCloseTo(0, 5);
  });

  it('evaluates tangent on a 2D line', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const bounds = unwrap(boundsCurve2d(curve));
    const result = unwrap(tangentCurve2d(curve, bounds.first));
    expect(result.point[0]).toBeCloseTo(0, 5);
    expect(result.point[1]).toBeCloseTo(0, 5);
    expect(result.tangent[0]).toBeCloseTo(1, 5);
    expect(result.tangent[1]).toBeCloseTo(0, 5);
  });

  it('gets parameter bounds of a 2D curve', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const bounds = unwrap(boundsCurve2d(curve));
    expect(bounds.first).toBeDefined();
    expect(bounds.last).toBeDefined();
    expect(bounds.last).toBeGreaterThan(bounds.first);
  });

  it('gets the type of a 2D curve', () => {
    using line = unwrap(line2d([0, 0], [10, 0]));
    const lineType = unwrap(typeCurve2d(line));
    expect(lineType.toUpperCase()).toContain('LINE');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Intersection
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve intersection', () => {
  it('finds intersection of two crossing lines', () => {
    using c1 = unwrap(line2d([0, 0], [10, 10]));
    using c2 = unwrap(line2d([0, 10], [10, 0]));
    const result = unwrap(intersectCurves2d(c1, c2));
    expect(result.points.length).toBeGreaterThanOrEqual(1);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- length asserted above
    const pt = result.points[0]!;
    expect(pt[0]).toBeCloseTo(5, 4);
    expect(pt[1]).toBeCloseTo(5, 4);
    result.segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });

  it('finds no intersection for parallel lines', () => {
    using c1 = unwrap(line2d([0, 0], [10, 0]));
    using c2 = unwrap(line2d([0, 5], [10, 5]));
    const result = unwrap(intersectCurves2d(c1, c2));
    expect(result.points).toHaveLength(0);
  });

  it('projects a point onto a 2D curve', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const result = unwrap(projectPointOnCurve2d(curve, [5, 3]));
    expect(result).not.toBeNull();
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- asserted above
    expect(result!.distance).toBeCloseTo(3, 5);
  });

  it('computes distance between two circles', () => {
    // Circles have well-defined bounds, avoiding infinite-range issues with lines
    using c1 = unwrap(circle2d([0, 0], 2));
    using c2 = unwrap(circle2d([10, 0], 3));
    const dist = unwrap(distanceBetweenCurves2d(c1, c2));
    // Distance between circles: gap = 10 - 2 - 3 = 5
    expect(dist).toBeCloseTo(5, 4);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 2D-3D Bridge
// ═══════════════════════════════════════════════════════════════════════════

describe('2D-3D bridge', () => {
  it('lifts a 2D line to a 3D edge on XY plane', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const plane = makePlane('XY');
    using edge = unwrap(liftCurve2dToPlane(curve, plane));
    expect(edge.disposed).toBe(false);
  });

  it('lifts a 2D line to an offset plane', () => {
    using curve = unwrap(line2d([0, 0], [10, 0]));
    const plane = makePlane('XY', [0, 0, 5]);
    using edge = unwrap(liftCurve2dToPlane(curve, plane));
    expect(edge.disposed).toBe(false);
  });

  it('extracts a 2D curve from a 3D edge on a face', () => {
    const solid = box(10, 10, 10);
    const faces = getFaces(solid);
    expect(faces.length).toBeGreaterThan(0);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- length asserted above
    const face = faces[0]!;
    const edges = getEdges(face);
    expect(edges.length).toBeGreaterThan(0);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- length asserted above
    const edge = edges[0]!;
    using curve = unwrap(extractCurve2dFromEdge(edge, face));
    // Verify the extracted curve is usable
    const type = unwrap(typeCurve2d(curve));
    expect(type).toBeDefined();
    const bounds = unwrap(boundsCurve2d(curve));
    expect(bounds.last).toBeGreaterThan(bounds.first);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Circle-circle intersection
// ═══════════════════════════════════════════════════════════════════════════

describe('circle-circle intersection', () => {
  it('finds intersection of line with circle', () => {
    // Line-circle intersection uses the analytic path
    using line = unwrap(line2d([0, 0], [10, 0]));
    using circ = unwrap(circle2d([5, 0], 3));
    const result = unwrap(intersectCurves2d(line, circ));
    expect(result.points.length).toBeGreaterThanOrEqual(1);
    result.segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });

  it('finds no intersection for separated circles', () => {
    using c1 = unwrap(circle2d([0, 0], 3));
    using c2 = unwrap(circle2d([20, 0], 3));
    const result = unwrap(intersectCurves2d(c1, c2));
    expect(result.points).toHaveLength(0);
  });

  it('finds no intersection for concentric circles', () => {
    using c1 = unwrap(circle2d([0, 0], 5));
    using c2 = unwrap(circle2d([0, 0], 3));
    const result = unwrap(intersectCurves2d(c1, c2));
    expect(result.points).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Numerical intersection (line-bezier, bezier-bezier)
// ═══════════════════════════════════════════════════════════════════════════

describe('numerical intersection', () => {
  it('finds line-bezier intersection', () => {
    using line = unwrap(line2d([0, 2], [10, 2]));
    using bez = unwrap(
      bezier2d([
        [2, 0],
        [4, 6],
        [6, 6],
        [8, 0],
      ])
    );
    const result = unwrap(intersectCurves2d(line, bez));
    expect(result.points.length).toBeGreaterThanOrEqual(1);
    result.segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });

  it('finds bezier-circle intersection', () => {
    using bez = unwrap(
      bezier2d([
        [0, 0],
        [5, 10],
        [10, 0],
      ])
    );
    using circ = unwrap(circle2d([5, 3], 4));
    const result = unwrap(intersectCurves2d(bez, circ));
    expect(result.points.length).toBeGreaterThanOrEqual(1);
    result.segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });

  it('finds line-circle intersection via numerical path', () => {
    // Use arcs (trimmed circles) which trigger the numerical path
    using arc = unwrap(arc2d([0, 5], [5, 0], [10, 5]));
    using bez = unwrap(
      bezier2d([
        [0, 0],
        [10, 10],
      ])
    );
    const result = unwrap(intersectCurves2d(arc, bez));
    expect(result.points.length).toBeGreaterThanOrEqual(1);
    result.segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Modification
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve modification', () => {
  it('trims a curve so its endpoints match the original at the trim params', () => {
    using curve = unwrap(circle2d([0, 0], 5));
    const bounds = unwrap(boundsCurve2d(curve));
    const mid = (bounds.first + bounds.last) / 2;
    const startPt = unwrap(evaluateCurve2d(curve, bounds.first));
    const midPt = unwrap(evaluateCurve2d(curve, mid));
    using trimmed = unwrap(trimCurve2d(curve, bounds.first, mid));
    const tb = unwrap(boundsCurve2d(trimmed));
    const trimStart = unwrap(evaluateCurve2d(trimmed, tb.first));
    const trimEnd = unwrap(evaluateCurve2d(trimmed, tb.last));
    expect(trimStart[0]).toBeCloseTo(startPt[0], 4);
    expect(trimStart[1]).toBeCloseTo(startPt[1], 4);
    expect(trimEnd[0]).toBeCloseTo(midPt[0], 4);
    expect(trimEnd[1]).toBeCloseTo(midPt[1], 4);
  });

  it('copies a curve into an independent handle', () => {
    using curve = unwrap(line2d([0, 0], [10, 5]));
    using copy = unwrap(copyCurve2d(curve));
    const original = unwrap(boundsCurve2d(curve));
    const copied = unwrap(boundsCurve2d(copy));
    expect(copied.first).toBeCloseTo(original.first, 5);
    expect(copied.last).toBeCloseTo(original.last, 5);
  });

  it('splits a curve at interior parameters into ordered segments', () => {
    using curve = unwrap(circle2d([0, 0], 5));
    const bounds = unwrap(boundsCurve2d(curve));
    const range = bounds.last - bounds.first;
    const segments = unwrap(
      splitCurve2d(curve, [bounds.first + range / 3, bounds.first + (2 * range) / 3])
    );
    expect(segments.length).toBe(3);
    segments.forEach((s) => {
      s[Symbol.dispose]();
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Serialization
// ═══════════════════════════════════════════════════════════════════════════

describe('2D curve serialization', () => {
  it('round-trips a line through serialize/deserialize', () => {
    const kernel = getKernel2D();
    using curve = unwrap(line2d([1, 2], [5, 7]));
    const data = kernel.serializeCurve2d(curve.raw);
    expect(typeof data).toBe('string');
    const restored = kernel.deserializeCurve2d(data);
    const pt = kernel.evaluateCurve2d(restored, 0);
    expect(pt[0]).toBeCloseTo(1, 5);
    expect(pt[1]).toBeCloseTo(2, 5);
  });

  it('round-trips a circle through serialize/deserialize', () => {
    const kernel = getKernel2D();
    using curve = unwrap(circle2d([3, 4], 7));
    const data = kernel.serializeCurve2d(curve.raw);
    const restored = kernel.deserializeCurve2d(data);
    const type = kernel.getCurve2dType(restored);
    expect(type.toUpperCase()).toContain('CIRCLE');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Bounding box
// ═══════════════════════════════════════════════════════════════════════════

describe('2D bounding box', () => {
  it('computes bounding box of a circle', () => {
    const kernel = getKernel2D();
    using curve = unwrap(circle2d([5, 5], 3));
    const bbox = kernel.createBoundingBox2d();
    kernel.addCurveToBBox2d(bbox, curve.raw, 0.01);
    const bounds = kernel.getBBox2dBounds(bbox);
    expect(bounds.xMin).toBeCloseTo(2, 0);
    expect(bounds.xMax).toBeCloseTo(8, 0);
    expect(bounds.yMin).toBeCloseTo(2, 0);
    expect(bounds.yMax).toBeCloseTo(8, 0);
  });

  it('merges two bounding boxes', () => {
    const kernel = getKernel2D();
    using c1 = unwrap(circle2d([0, 0], 1));
    using c2 = unwrap(circle2d([10, 10], 1));
    const bbox1 = kernel.createBoundingBox2d();
    const bbox2 = kernel.createBoundingBox2d();
    kernel.addCurveToBBox2d(bbox1, c1.raw, 0.01);
    kernel.addCurveToBBox2d(bbox2, c2.raw, 0.01);
    kernel.mergeBBox2d(bbox1, bbox2);
    const bounds = kernel.getBBox2dBounds(bbox1);
    expect(bounds.xMin).toBeCloseTo(-1, 0);
    expect(bounds.xMax).toBeCloseTo(11, 0);
  });

  it('reports point outside bbox', () => {
    const kernel = getKernel2D();
    using curve = unwrap(circle2d([0, 0], 1));
    const bbox = kernel.createBoundingBox2d();
    kernel.addCurveToBBox2d(bbox, curve.raw, 0.01);
    expect(kernel.isBBox2dOutPoint(bbox, 100, 100)).toBe(true);
    expect(kernel.isBBox2dOutPoint(bbox, 0, 0)).toBe(false);
  });

  it('reports non-overlapping bboxes as out', () => {
    const kernel = getKernel2D();
    using c1 = unwrap(circle2d([0, 0], 1));
    using c2 = unwrap(circle2d([100, 100], 1));
    const bbox1 = kernel.createBoundingBox2d();
    const bbox2 = kernel.createBoundingBox2d();
    kernel.addCurveToBBox2d(bbox1, c1.raw, 0.01);
    kernel.addCurveToBBox2d(bbox2, c2.raw, 0.01);
    expect(kernel.isBBox2dOut(bbox1, bbox2)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Ellipse evaluation
// ═══════════════════════════════════════════════════════════════════════════

describe('2D ellipse evaluation', () => {
  it('evaluates points on an ellipse', () => {
    using curve = unwrap(ellipse2d([0, 0], 10, 5));
    // At t=0, should be at (majorRadius, 0)
    const pt0 = unwrap(evaluateCurve2d(curve, 0));
    expect(pt0[0]).toBeCloseTo(10, 3);
    expect(pt0[1]).toBeCloseTo(0, 3);
    // At t=π/2, should be at (0, minorRadius)
    const ptHalf = unwrap(evaluateCurve2d(curve, Math.PI / 2));
    expect(ptHalf[0]).toBeCloseTo(0, 3);
    expect(ptHalf[1]).toBeCloseTo(5, 3);
  });

  it('evaluates tangent on an ellipse', () => {
    using curve = unwrap(ellipse2d([0, 0], 10, 5));
    const result = unwrap(tangentCurve2d(curve, 0));
    // At t=0 (rightmost point), tangent should be vertical
    expect(result.tangent[0]).toBeCloseTo(0, 3);
  });
});
