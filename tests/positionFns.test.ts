import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  box,
  circle,
  curvePointAt,
  curveTangentAt,
  getBounds,
  line,
  positionOnCurve,
  isOk,
  unwrap,
  unwrapErr,
  measureVolume,
  wire,
  type Edge,
  type Vec3,
  type Wire,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

function positionedCenter(spine: Edge | Wire, param: number): Vec3 {
  using b = box(1, 1, 1, { centered: true });
  using placed = unwrap(positionOnCurve(b, spine, param));
  const { xMin, xMax, yMin, yMax, zMin, zMax } = getBounds(placed);
  return [(xMin + xMax) / 2, (yMin + yMax) / 2, (zMin + zMax) / 2];
}

function expectVec(actual: Vec3, expected: Vec3): void {
  actual.forEach((v, i) => {
    expect(v).toBeCloseTo(expected[i] ?? NaN, 5);
  });
}

describe('positionOnCurve', () => {
  it('keeps the volume of the shape', () => {
    using b = box(2, 2, 2);
    using spine = line([0, 0, 0], [10, 0, 0]);
    using placed = unwrap(positionOnCurve(b, spine, 0.5));
    expect(unwrap(measureVolume(placed))).toBeCloseTo(8, 5);
  });

  it.each([
    [0, 0],
    [0.5, 5],
    [1, 10],
  ])('places the shape at fraction %s of a 10 mm line', (param, x) => {
    using spine = line([0, 0, 0], [10, 0, 0]);
    expectVec(positionedCenter(spine, param), [x, 0, 0]);
  });

  it.each([
    [0, 0],
    [0.5, 5],
    [1, 10],
  ])('places the shape at fraction %s of a wire with one edge', (param, x) => {
    using edge = line([0, 0, 0], [10, 0, 0]);
    using spine = unwrap(wire([edge]));
    expectVec(positionedCenter(spine, param), [x, 0, 0]);
  });

  it('places the shape at the end of a wire with two edges', () => {
    using a = line([0, 0, 0], [10, 0, 0]);
    using b = line([10, 0, 0], [10, 4, 0]);
    using spine = unwrap(wire([a, b]));
    expectVec(positionedCenter(spine, 1), [10, 4, 0]);
  });

  it.each([0, 0.25, 0.5, 0.8])('agrees with curvePointAt at fraction %s of a circle', (param) => {
    using spine = circle(5);
    expectVec(positionedCenter(spine, param), curvePointAt(spine, param));
  });

  it('turns the Z axis of the shape to the tangent at the fraction', (ctx) => {
    skipIfDiverges(ctx, 'positionFns.tangent');
    using spine = circle(50);
    using rod = box(0.01, 0.01, 2);
    using placed = unwrap(positionOnCurve(rod, spine, 0.125));
    const start = curvePointAt(spine, 0.125);
    const tangent = curveTangentAt(spine, 0.125);
    const { xMin, xMax, yMin, yMax } = getBounds(placed);
    const length = Math.hypot(tangent[0], tangent[1], tangent[2]);
    expect((xMin + xMax) / 2).toBeCloseTo(start[0] + tangent[0] / length, 1);
    expect((yMin + yMax) / 2).toBeCloseTo(start[1] + tangent[1] / length, 1);
  });

  it.each([NaN, Infinity, -Infinity])('refuses the parameter %s', (param) => {
    using b = box(1, 1, 1);
    using spine = line([0, 0, 0], [10, 0, 0]);
    const result = positionOnCurve(b, spine, param);
    expect(isOk(result)).toBe(false);
    expect(unwrapErr(result)).toMatchObject({ kind: 'VALIDATION', code: 'VALIDATION_FAILED' });
  });
});
