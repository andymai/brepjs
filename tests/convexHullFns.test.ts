import { describe, it, expect, beforeAll } from 'vitest';
import { initKernel, currentKernel } from './setup.js';
import {
  convexHull,
  getVertices,
  measureVolume,
  isSolid,
  isOk,
  isErr,
  isValid,
  unwrap,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('convexHull', () => {
  it('returns error for fewer than 4 points', () => {
    const result = convexHull([
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ]);
    expect(isErr(result)).toBe(true);
  });

  it('builds a tetrahedron from 4 points', () => {
    const result = convexHull([
      [0, 0, 0],
      [10, 0, 0],
      [0, 10, 0],
      [0, 0, 10],
    ]);
    expect(isOk(result)).toBe(true);
    const solid = unwrap(result);
    expect(isSolid(solid)).toBe(true);
    // Tetrahedron volume = (1/6) * |a · (b × c)| = (1/6) * 1000 ≈ 166.67
    expect(unwrap(measureVolume(solid))).toBeCloseTo(1000 / 6, 0);
  });

  it('builds a box-shaped hull from 8 corner points', () => {
    const result = convexHull([
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
      [0, 0, 10],
      [10, 0, 10],
      [10, 10, 10],
      [0, 10, 10],
    ]);
    expect(isOk(result)).toBe(true);
    const solid = unwrap(result);
    expect(isSolid(solid)).toBe(true);
    expect(unwrap(measureVolume(solid))).toBeCloseTo(1000, 0);
  });

  it('builds a hull that is smaller than 0.1', () => {
    using solid = unwrap(
      convexHull([
        [0, 0, 0],
        [0.05, 0, 0],
        [0, 0.05, 0],
        [0, 0, 0.05],
      ])
    );
    expect(isValid(solid)).toBe(true);
    expect(unwrap(measureVolume(solid)) / (0.05 ** 3 / 6)).toBeCloseTo(1, 6);
  });

  it('keeps a corner that is near another corner', () => {
    using solid = unwrap(
      convexHull([
        [0, 0, 0],
        [10, 0, 0],
        [0, 10, 0],
        [0, 0, 10],
        [0.05, 10, 0],
      ])
    );
    expect(getVertices(solid)).toHaveLength(5);
    expect(unwrap(measureVolume(solid))).toBeCloseTo(167.5, 6);
  });

  // brepkit's hull takes no tolerance.
  it.skipIf(currentKernel === 'brepkit')('makes one corner from points nearer than 1e-7', () => {
    using solid = unwrap(
      convexHull([
        [0, 0, 0],
        [10, 0, 0],
        [0, 10, 0],
        [0, 0, 10],
        [10, 0, 1e-9],
        [0, 0, 10],
      ])
    );
    expect(getVertices(solid)).toHaveLength(4);
    expect(unwrap(measureVolume(solid))).toBeCloseTo(1000 / 6, 6);
  });
});
