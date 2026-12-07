import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import {
  box,
  cut,
  cylinder,
  fillet,
  getBounds,
  getFaces,
  getFaceTags,
  getHashCode,
  isErr,
  measureVolume,
  moveFaces,
  moveFacesWithEvolution,
  tagFaces,
  unwrap,
  unwrapErr,
} from '@/index.js';
import type { Face, Shape3D } from '@/core/shapeTypes.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

type Side = 'xMin' | 'xMax' | 'zMin' | 'zMax';

/**
 * The planar face of a box-like solid that lies on the given side of its bounds.
 * The face belongs to the solid's face cache, so the caller must not dispose it.
 */
function faceOn(shape: Shape3D, side: Side): Face {
  const bounds = getBounds(shape);
  const axis = side[0] as 'x' | 'z';
  const at = bounds[side];
  const face = getFaces(shape).find((f) => {
    const b = getBounds(f);
    const lo = axis === 'x' ? b.xMin : b.zMin;
    const hi = axis === 'x' ? b.xMax : b.zMax;
    return Math.abs(lo - at) < 1e-6 && Math.abs(hi - at) < 1e-6;
  });
  if (face === undefined) throw new Error(`no face on ${side}`);
  return face;
}

function volume(shape: Shape3D): number {
  return unwrap(measureVolume(shape));
}

describe.skipIf(shouldSkipSuite('moveFaces.occtWasm'))('moveFaces', () => {
  it('moves the top face of a box up and stretches the sides to meet it', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    using moved = unwrap(moveFaces(b, [top], 5));
    expect(volume(moved)).toBeCloseTo(9000, 3);
    expect(getBounds(moved).zMax).toBeCloseTo(15, 6);
    expect(getBounds(moved).xMax).toBeCloseTo(30, 6);
  });

  it('moves each face by its own distance from a callback', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    const bottom = faceOn(b, 'zMin');
    using moved = unwrap(moveFaces(b, [top, bottom], (face) => (face === top ? 2 : 1)));
    expect(getBounds(moved).zMin).toBeCloseTo(-1, 6);
    expect(getBounds(moved).zMax).toBeCloseTo(12, 6);
    expect(volume(moved)).toBeCloseTo(7800, 3);
  });

  it('opens a bore found with a finder', () => {
    using plate = box(20, 20, 10);
    using bore = cylinder(4, 14, { at: [10, 10, -2] });
    using bored = unwrap(cut(plate, bore));
    using opened = unwrap(moveFaces(bored, (f) => f.ofSurfaceType('CYLINDRE'), -0.2));
    expect(volume(opened)).toBeCloseTo(4000 - Math.PI * 4.2 ** 2 * 10, 3);
  });

  it('moves every other face by options.others', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    using moved = unwrap(moveFaces(b, [top], 0, { others: 1 }));
    expect(getBounds(moved).zMax).toBeCloseTo(10, 6);
    expect(volume(moved)).toBeCloseTo(32 * 22 * 11, 3);
  });

  it('moves the faces tangent to a selected face with it', () => {
    using b = box(30, 20, 10);
    using rounded = unwrap(fillet(b, (e) => e.inDirection('Z'), 2));
    const xMax = faceOn(rounded, 'xMax');
    using moved = unwrap(moveFaces(rounded, [xMax], 1));
    const bounds = getBounds(moved);
    expect(bounds.xMin).toBeCloseTo(-1, 6);
    expect(bounds.xMax).toBeCloseTo(31, 6);
    expect(bounds.yMax).toBeCloseTo(21, 6);
    expect(bounds.zMax).toBeCloseTo(10, 6);
  });

  it('refuses two faces of one tangent chain with different distances', () => {
    using b = box(30, 20, 10);
    using rounded = unwrap(fillet(b, (e) => e.inDirection('Z'), 2));
    const xMax = faceOn(rounded, 'xMax');
    const xMin = faceOn(rounded, 'xMin');
    const result = moveFaces(rounded, [xMax, xMin], (face) => (face === xMax ? 1 : 2));
    expect(isErr(result)).toBe(true);
    const error = unwrapErr(result);
    expect(error.code).toBe('MOVE_FACES_FAILED');
    expect(error.message).toMatch(/one tangent chain/);
  });

  it('reports a face moved through the solid', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    const result = moveFaces(b, [top], -15);
    expect(isErr(result)).toBe(true);
    const error = unwrapErr(result);
    expect(error.code).toBe('MOVE_FACES_FAILED');
    expect(error.message).toMatch(/nothing is left of the solid/);
  });

  it('returns a copy of the solid when nothing moves', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    using moved = unwrap(moveFaces(b, [top], 0));
    expect(moved).not.toBe(b);
    expect(volume(moved)).toBeCloseTo(6000, 6);
  });

  it('rejects a distance that is not finite', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    expect(unwrapErr(moveFaces(b, [top], () => NaN)).code).toBe('MOVE_FACES_INVALID_DISTANCE');
    expect(unwrapErr(moveFaces(b, [top], 1, { others: Infinity })).code).toBe(
      'MOVE_FACES_INVALID_DISTANCE'
    );
  });

  it('carries face tags to the moved faces', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    tagFaces(b, [top], 'top');
    const { shape, evolution } = unwrap(moveFacesWithEvolution(b, [top], 5));
    using moved = shape;
    expect(evolution.modified.size).toBe(6);
    expect(evolution.generated.size).toBe(0);
    const tagged = getFaceTags(moved).get('top') ?? [];
    expect(tagged).toHaveLength(1);
    const movedTop = tagged[0] as Face;
    expect(getBounds(movedTop).zMin).toBeCloseTo(15, 6);
  });

  it('reports the history of a solid without metadata', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    const { shape, evolution } = unwrap(moveFacesWithEvolution(b, [top], 5));
    using moved = shape;
    expect(evolution.modified.size).toBe(6);
    expect(evolution.modified.get(getHashCode(top))).toHaveLength(1);
    expect(volume(moved)).toBeCloseTo(9000, 3);
  });
});

describe('moveFaces on any kernel', () => {
  it('rejects an empty face list', () => {
    using b = box(10, 10, 10);
    expect(unwrapErr(moveFaces(b, [], 1)).code).toBe('NO_FACES');
  });
});

describe.runIf(shouldSkipSuite('moveFaces.occtWasm'))('moveFaces without kernel support', () => {
  it('reports UNSUPPORTED_CAPABILITY', () => {
    using b = box(30, 20, 10);
    const top = faceOn(b, 'zMax');
    const error = unwrapErr(moveFaces(b, [top], 1));
    expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
  });
});
