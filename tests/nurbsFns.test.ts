import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { isBrepkit, shouldSkipSuite, skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  box,
  cylinder,
  line,
  circle,
  interpolateCurve,
  getFaces,
  getNurbsCurveData,
  getNurbsSurfaceData,
  isFace,
  isOk,
  nurbsSurface,
  surfaceFromGrid,
  unwrap,
} from '@/index.js';
import type { NurbsSurfaceInput, Vec3 } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('getNurbsCurveData', () => {
  it('returns null for a line edge, and its exact form on brepkit', () => {
    using edge = line([0, 0, 0], [10, 0, 0]);
    const data = getNurbsCurveData(edge);
    if (isBrepkit) {
      expect(data).toMatchObject({ degree: 1, isRational: false });
      expect(data?.poles).toEqual([
        [0, 0, 0],
        [10, 0, 0],
      ]);
    } else {
      expect(data).toBeNull();
    }
  });

  it('returns null for a circle edge, and its exact form on brepkit', () => {
    using edge = circle(5);
    const data = getNurbsCurveData(edge);
    if (isBrepkit) {
      expect(data).toMatchObject({ degree: 2, isRational: true });
      for (const [i, [x, y]] of (data?.poles ?? []).entries()) {
        const w = data?.weights[i] ?? 0;
        expect(Math.hypot(x, y) * w).toBeCloseTo(5, 9);
      }
    } else {
      expect(data).toBeNull();
    }
  });

  it('extracts data from a BSpline edge', () => {
    const pts: Vec3[] = [
      [0, 0, 0],
      [5, 5, 0],
      [10, 0, 0],
      [15, 5, 0],
    ];
    const result = interpolateCurve(pts);
    expect(isOk(result)).toBe(true);
    const edge = unwrap(result);
    const data = getNurbsCurveData(edge);
    expect(data).not.toBeNull();
    if (data) {
      expect(data.degree).toBeGreaterThanOrEqual(2);
      expect(data.poles.length).toBeGreaterThanOrEqual(4);
      expect(data.knots.length).toBeGreaterThan(0);
      expect(data.multiplicities.length).toBe(data.knots.length);
      expect(data.weights.length).toBe(data.poles.length);
      expect(typeof data.isPeriodic).toBe('boolean');
      expect(typeof data.isRational).toBe('boolean');
      for (const pole of data.poles) {
        expect(pole).toHaveLength(3);
      }
    }
  });
});

describe('getNurbsSurfaceData', () => {
  it('returns null for a planar face', () => {
    using b = box(10, 10, 10);
    const faces = getFaces(b);
    expect(faces).toHaveLength(6);
    for (const face of faces) expect(getNurbsSurfaceData(face)).toBeNull();
  });

  it('returns null for the side and the caps of a cylinder', () => {
    using cyl = cylinder(5, 10);
    const faces = getFaces(cyl);
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) expect(getNurbsSurfaceData(face)).toBeNull();
  });

  it('extracts data from a BSpline face', (ctx) => {
    skipIfDiverges(ctx, 'nurbsFns.bsplineSurface');
    using surface = unwrap(
      surfaceFromGrid([
        [0, 1, 0],
        [1, 3, 1],
        [0, 1, 2],
        [2, 0, 1],
      ])
    );
    if (!isFace(surface)) throw new Error('expected a face');
    const data = getNurbsSurfaceData(surface);
    if (!data) throw new Error('expected NURBS data');
    expect(data.degreeU).toBeGreaterThanOrEqual(1);
    expect(data.degreeV).toBeGreaterThanOrEqual(1);
    expect(data.poles).toHaveLength(data.nbPolesU);
    expect(data.weights).toHaveLength(data.nbPolesU);
    for (const row of data.poles) expect(row).toHaveLength(data.nbPolesV);
    for (const row of data.weights) expect(row).toEqual(row.map(() => 1));
    expect(data.isRational).toBe(false);
    expect(data.isPeriodicU).toBe(false);
    expect(data.isPeriodicV).toBe(false);
    expect(data.multiplicitiesU).toHaveLength(data.knotsU.length);
    expect(data.multiplicitiesV).toHaveLength(data.knotsV.length);
    const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
    expect(sum(data.multiplicitiesU)).toBe(data.nbPolesU + data.degreeU + 1);
    expect(sum(data.multiplicitiesV)).toBe(data.nbPolesV + data.degreeV + 1);
  });
});

describe.skipIf(shouldSkipSuite('primitiveFns.nurbsSurface'))(
  'getNurbsSurfaceData round trip',
  () => {
    const patch: NurbsSurfaceInput = {
      degreeU: 2,
      degreeV: 1,
      poles: [0, 1, 2, 3].map((i) => [0, 1, 2].map((j): Vec3 => [2 * i, 3 * j, i * j - i])),
      knotsU: [0, 1, 3],
      multiplicitiesU: [3, 1, 3],
      knotsV: [0, 0.5, 2],
      multiplicitiesV: [2, 1, 2],
    };
    const ones = patch.poles.map((row) => row.map(() => 1));
    const uneven = patch.poles.map((row, i) => row.map((_, j) => 1 + i + 0.5 * j));
    const expectClose = (
      actual: readonly number[] | undefined,
      expected: readonly number[]
    ): void => {
      expect(actual).toHaveLength(expected.length);
      expected.forEach((value, i) => {
        expect(actual?.[i]).toBeCloseTo(value, 9);
      });
    };

    it.each([
      { name: 'a plain surface', weights: undefined },
      { name: 'a rational surface', weights: uneven },
    ])('reads back $name that nurbsSurface built', ({ weights }) => {
      using face = unwrap(nurbsSurface({ ...patch, weights }));
      const data = getNurbsSurfaceData(face);
      expect(data).toMatchObject({
        degreeU: 2,
        degreeV: 1,
        nbPolesU: 4,
        nbPolesV: 3,
        multiplicitiesU: patch.multiplicitiesU,
        multiplicitiesV: patch.multiplicitiesV,
        isPeriodicU: false,
        isPeriodicV: false,
        isRational: weights !== undefined,
      });
      expectClose(data?.poles.flat(2), patch.poles.flat(2));
      expectClose(data?.weights.flat(), (weights ?? ones).flat());
      expectClose(data?.knotsU, patch.knotsU);
      expectClose(data?.knotsV, patch.knotsV);
    });
  }
);
