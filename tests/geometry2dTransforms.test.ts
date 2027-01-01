/**
 * Pure-TS geometry2d transform contract: transforming a curve must commute
 * with evaluation — evaluate(T(c), t) === T(evaluate(c, t)) for every t in
 * the parameter range. Trimmed circles are the hard case: the circle model
 * carries no frame angle, so rotations and mirrors must land in the trim
 * range instead of being silently dropped (the toSVGPathD reversed-arc bug).
 */

import { describe, expect, it } from 'vitest';
import {
  evaluateCurve2d,
  makeCircle2d,
  makeEllipse2d,
  makeLine2d,
  mirrorAtPoint,
  mirrorAcrossAxis,
  rotateCurve2d,
  type Curve2dObj,
} from '@/kernel/geometry2d.js';
import * as brepkit2d from '@/kernel/brepkit/kernel2dOps.js';
import * as occt2d from '@/kernel/occt/kernel2dOps.js';
import * as occtWasm2d from '@/kernel/occtWasm/kernel2dOps.js';

type Pt = [number, number];

function trimmed(basis: Curve2dObj, tStart: number, tEnd: number): Curve2dObj {
  return { __bk2d: 'trimmed', basis, tStart, tEnd };
}

const SAMPLES = [0, 0.2, 0.5, 0.8, 1];

function expectCommutes(
  c: Curve2dObj,
  transform: (c: Curve2dObj) => Curve2dObj,
  mapPoint: (p: Pt) => Pt
): void {
  const tc = transform(c);
  for (const t of SAMPLES) {
    const [ex, ey] = mapPoint(evaluateCurve2d(c, t));
    const [ax, ay] = evaluateCurve2d(tc, t);
    expect(ax, `x at t=${t}`).toBeCloseTo(ex, 9);
    expect(ay, `y at t=${t}`).toBeCloseTo(ey, 9);
  }
}

const rotatePt =
  (angle: number, cx: number, cy: number) =>
  ([x, y]: Pt): Pt => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
  };

const reflectPt =
  (ox: number, oy: number, dx: number, dy: number) =>
  ([x, y]: Pt): Pt => {
    const len = Math.hypot(dx, dy);
    const nx = dx / len;
    const ny = dy / len;
    const rx = x - ox;
    const ry = y - oy;
    const dot = rx * nx + ry * ny;
    return [ox + 2 * dot * nx - rx, oy + 2 * dot * ny - ry];
  };

const pointReflect =
  (cx: number, cy: number) =>
  ([x, y]: Pt): Pt => [2 * cx - x, 2 * cy - y];

describe('rotateCurve2d', () => {
  it('rotates a trimmed circle arc about the circle center (not a no-op)', () => {
    const arc = trimmed(makeCircle2d(10, 5, 3), 0.3, 1.4);
    expectCommutes(arc, (c) => rotateCurve2d(c, Math.PI / 2, 10, 5), rotatePt(Math.PI / 2, 10, 5));
  });

  it('rotates a trimmed circle arc about an external point', () => {
    const arc = trimmed(makeCircle2d(-4, 2, 5), -0.5, 2.0);
    expectCommutes(arc, (c) => rotateCurve2d(c, 1.1, 7, -3), rotatePt(1.1, 7, -3));
  });

  it('rotates a clockwise (sense=false) trimmed circle arc', () => {
    const arc = trimmed(makeCircle2d(0, 0, 2, false), 0.2, 1.0);
    expectCommutes(arc, (c) => rotateCurve2d(c, 0.7, 1, 1), rotatePt(0.7, 1, 1));
  });
});

describe('mirrorAtPoint', () => {
  it('point-mirrors a trimmed circle arc exactly', () => {
    const arc = trimmed(makeCircle2d(-15, -10, 5), 0, 1);
    expectCommutes(arc, (c) => mirrorAtPoint(c, 0, 0), pointReflect(0, 0));
  });

  it('point-mirrors a trimmed ellipse arc exactly', () => {
    const arc = trimmed(makeEllipse2d(3, 2, 6, 2, 0.4), 0.1, 1.3);
    expectCommutes(arc, (c) => mirrorAtPoint(c, 1, -2), pointReflect(1, -2));
  });

  it('point-mirrors a line exactly', () => {
    const line = makeLine2d(1, 1, 5, 3);
    expectCommutes(line, (c) => mirrorAtPoint(c, 2, 2), pointReflect(2, 2));
  });
});

describe('mirrorAcrossAxis', () => {
  it('mirrors a trimmed circle arc across the x-axis (the SVG y-flip)', () => {
    const arc = trimmed(makeCircle2d(-15, 10, 5), 0.4, 1.9);
    expectCommutes(arc, (c) => mirrorAcrossAxis(c, 0, 0, 1, 0), reflectPt(0, 0, 1, 0));
  });

  it('mirrors a trimmed circle arc across a diagonal axis', () => {
    const arc = trimmed(makeCircle2d(4, 1, 2.5), -0.3, 1.1);
    expectCommutes(arc, (c) => mirrorAcrossAxis(c, 1, 2, 1, 1), reflectPt(1, 2, 1, 1));
  });

  it('mirrors a clockwise trimmed circle arc across a diagonal axis', () => {
    const arc = trimmed(makeCircle2d(0, 3, 4, false), 0.5, 2.2);
    expectCommutes(arc, (c) => mirrorAcrossAxis(c, -1, 0, 2, 1), reflectPt(-1, 0, 2, 1));
  });

  it('mirrors a trimmed ellipse arc across a diagonal axis', () => {
    const arc = trimmed(makeEllipse2d(2, -1, 5, 2, 0.9), 0.2, 1.5);
    expectCommutes(arc, (c) => mirrorAcrossAxis(c, 0, 1, 3, 2), reflectPt(0, 1, 3, 2));
  });
});

const adapters = { brepkit: brepkit2d, occt: occt2d, 'occt-wasm': occtWasm2d };

describe('the 2D functions of the adapters', () => {
  it.each(Object.entries(adapters))(
    'splits a curve and does not sort the list of the caller (%s)',
    (_name, ops) => {
      const params = [3, 1, 2];
      const pieces = ops.splitCurve2d(ops.makeLine2d(0, 0, 10, 0), params);
      expect(params).toEqual([3, 1, 2]);
      [1, 2, 3, 10].forEach((end, i) => {
        expect(ops.evaluateCurve2d(pieces[i], 1)[0]).toBeCloseTo(end, 9);
      });
    }
  );

  it.each(Object.entries(adapters))(
    'keeps a curve that is mirrored on an axis without a direction (%s)',
    (_name, ops) => {
      const mirror = ops.createMirrorGTrsf2d(0, 0, 'axis', 1, 2, 0, 0);
      const line = ops.transformCurve2dGeneral(ops.makeLine2d(1, 2, 4, 6), mirror);
      const [x, y] = ops.evaluateCurve2d(line, 5);
      expect(x).toBeCloseTo(4, 9);
      expect(y).toBeCloseTo(6, 9);
    }
  );

  it.each(Object.entries(adapters))(
    'mirrors on an axis through the origin when the call gives no point (%s)',
    (_name, ops) => {
      const mirror = ops.createMirrorGTrsf2d(3, 4, 'axis', undefined, undefined, 1, 0);
      const line = ops.transformCurve2dGeneral(ops.makeLine2d(1, 2, 4, 6), mirror);
      const [x, y] = ops.evaluateCurve2d(line, 0);
      expect(x).toBeCloseTo(1, 9);
      expect(y).toBeCloseTo(-2, 9);
    }
  );

  it.each(Object.entries(adapters))(
    'finds a point on a piece that runs against its curve (%s)',
    (_name, ops) => {
      const line = ops.trimCurve2d(ops.makeLine2d(0, 0, 10, 0), 8, 2);
      expect(ops.projectPointOnCurve2d(line, 5, 1).param).toBeCloseTo(0.5, 9);
      const arc = ops.trimCurve2d(ops.makeCircle2d(0, 0, 10), Math.PI, 0);
      expect(ops.projectPointOnCurve2d(arc, 0, 9).param).toBeCloseTo(0.5, 9);
      expect(ops.projectPointOnCurve2d(arc, 0, 9).distance).toBeCloseTo(1, 9);
    }
  );

  it.each(Object.entries(adapters))(
    'approximates a piece that is not in the range of its curve (%s)',
    (_name, ops) => {
      const bezier = ops.makeBezier2d([
        [0, 0],
        [1, 2],
        [3, 0],
      ]);
      for (const [from, to] of [
        [2, 3],
        [0.5, 2],
      ] as const) {
        const piece = ops.trimCurve2d(bezier, from, to);
        const spline = ops.approximateCurve2dAsBSpline(piece, 1e-4, 'C0', 200);
        const { first, last } = ops.getCurve2dBounds(spline);
        for (const [end, t] of [
          [first, from],
          [last, to],
        ] as const) {
          const [x, y] = ops.evaluateCurve2d(spline, end);
          const [ex, ey] = ops.evaluateCurve2d(bezier, t);
          expect(Math.hypot(x - ex, y - ey)).toBeCloseTo(0, 6);
        }
      }
    }
  );

  it.each(Object.entries(adapters))(
    'gives Bezier curves for a piece that is not in the range of its spline (%s)',
    (_name, ops) => {
      const bezier = ops.makeBezier2d([
        [0, 0],
        [1, 2],
        [3, 0],
      ]);
      const spline = ops.approximateCurve2dAsBSpline(bezier, 1e-4, 'C0', 200);
      const pieces = ops.decomposeBSpline2dToBeziers(ops.trimCurve2d(spline, 0.5, 2));
      expect(new Set(pieces.map((piece) => ops.getCurve2dType(piece)))).toEqual(
        new Set(['BEZIER_CURVE'])
      );
    }
  );

  it.each(Object.entries(adapters))('reads the data of a B-spline (%s)', (_name, ops) => {
    const spline = ops.makeBSpline2d([
      [0, 0],
      [1, 2],
      [3, 3],
      [5, 0],
    ]);
    const data = ops.getCurve2dBSplineData(ops.trimCurve2d(spline, 0.2, 0.8));
    expect(data).toMatchObject({ degree: 3, isPeriodic: false });
    expect(data?.poles).toHaveLength(4);
  });
});

describe('a trim is independent of its source curve', () => {
  it.each(Object.entries(adapters))(
    'keeps the pieces of a split when the source is reversed (%s)',
    (_name, ops) => {
      const circle = ops.makeCircle2d(0, 0, 10, true);
      const pieces = [
        ops.trimCurve2d(circle, 0, Math.PI / 2),
        ...ops.splitCurve2d(circle, [Math.PI / 2]),
      ];
      const middles = () => pieces.flatMap((p) => ops.evaluateCurve2d(p, 0.5));
      const before = middles();
      ops.reverseCurve2d(circle);
      const after = middles();
      before.forEach((value, i) => {
        expect(after[i]).toBeCloseTo(value, 9);
      });
    }
  );

  it.each(Object.entries(adapters))(
    'evaluates a B-spline correctly after it is reversed (%s)',
    (_name, ops) => {
      const spline = ops.makeBSpline2d([
        [0, 0],
        [1, 2],
        [2, 0],
        [9, 5],
        [30, 0],
        [31, 9],
      ]);
      const { first, last } = ops.getCurve2dBounds(spline);
      const at = (u: number) => ops.evaluateCurve2d(spline, first + (last - first) * u);
      const samples = [0, 0.1, 0.3, 0.5, 0.8, 1];
      const before = samples.map(at);
      ops.reverseCurve2d(spline);
      samples.forEach((u, i) => {
        expect(at(1 - u)[0]).toBeCloseTo(before[i]?.[0] ?? NaN, 9);
        expect(at(1 - u)[1]).toBeCloseTo(before[i]?.[1] ?? NaN, 9);
      });
    }
  );

  it.each(Object.entries(adapters))('trims the shared segment of two lines (%s)', (_name, ops) => {
    const a = ops.makeLine2d(0, 0, 10, 0);
    const b = ops.makeLine2d(5, 0, 15, 0);
    const [shared] = ops.intersectCurves2d(a, b, 1e-9).segments;
    if (!shared) throw new Error('expected a shared segment');
    const { first, last } = ops.getCurve2dBounds(shared);
    const half = ops.trimCurve2d(shared, first, (first + last) / 2);
    expect(ops.evaluateCurve2d(half, 1)[0]).toBeCloseTo(7.5, 9);
  });
});
