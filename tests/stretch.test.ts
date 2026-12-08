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
  getSurfaceType,
  isErr,
  makePlane,
  measureVolume,
  stretch,
  stretchWithEvolution,
  tagFaces,
  unwrap,
  unwrapErr,
} from '@/index.js';
import type { Face, Shape3D } from '@/core/shapeTypes.js';
import type { ValidSolid } from '@/core/validityTypes.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

/** The 20 x 18 x 4 box of #605 (occt-wasm), with R3 rounds on its vertical edges. */
function roundedBox(): ValidSolid {
  using b = box(20, 18, 4);
  return unwrap(fillet(b, (e) => e.inDirection('Z'), 3));
}

/** A 20 x 18 x 4 plate with a vertical R2 hole at x = 10. */
function plateWithHole(): ValidSolid {
  using plate = box(20, 18, 4);
  using hole = cylinder(2, 8, { at: [10, 9, -2] });
  return unwrap(cut(plate, hole));
}

/**
 * The planar face of a box-like solid at x = `x`. The face belongs to the
 * solid's face cache, so the caller must not dispose it.
 */
function faceAtX(shape: Shape3D, x: number): Face {
  const face = getFaces(shape).find((f) => {
    const b = getBounds(f);
    return Math.abs(b.xMin - x) < 1e-6 && Math.abs(b.xMax - x) < 1e-6;
  });
  if (face === undefined) throw new Error(`no face at x = ${x}`);
  return face;
}

function cylinders(shape: Shape3D): Face[] {
  return getFaces(shape).filter((f) => {
    const type = getSurfaceType(f);
    return !isErr(type) && type.value === 'CYLINDRE';
  });
}

function volume(shape: Shape3D): number {
  return unwrap(measureVolume(shape));
}

describe.skipIf(shouldSkipSuite('stretch.occtWasm'))('stretch', () => {
  it('shortens the end of a rounded box and keeps the radius of its rounds', () => {
    using part = roundedBox();
    const end = faceAtX(part, 20);
    using shorter = unwrap(stretch(part, end, -0.15));
    const bounds = getBounds(shorter);
    expect(bounds.xMin).toBeCloseTo(0, 6);
    expect(bounds.xMax).toBeCloseTo(19.85, 6);
    expect(bounds.yMax).toBeCloseTo(18, 6);
    expect(volume(shorter)).toBeCloseTo(volume(part) - 18 * 4 * 0.15, 6);
    expect(getFaces(shorter)).toHaveLength(getFaces(part).length);
    const movedRounds = cylinders(shorter).filter((f) => getBounds(f).xMax > 19);
    expect(movedRounds).toHaveLength(2);
    for (const round of movedRounds) {
      expect(getBounds(round).xMax - getBounds(round).xMin).toBeCloseTo(3, 6);
    }
  });

  it('moves the part past a plane along its normal', () => {
    using part = roundedBox();
    using longer = unwrap(stretch(part, makePlane('YZ', 10), 5));
    expect(getBounds(longer).xMin).toBeCloseTo(0, 6);
    expect(getBounds(longer).xMax).toBeCloseTo(25, 6);
    expect(volume(longer)).toBeCloseTo(volume(part) + 18 * 4 * 5, 6);
    expect(getFaces(longer)).toHaveLength(getFaces(part).length);
  });

  it('takes the name of a plane through the origin', () => {
    using b = box(10, 10, 10, { centered: true });
    using longer = unwrap(stretch(b, 'YZ', 2));
    expect(getBounds(longer).xMin).toBeCloseTo(-5, 6);
    expect(getBounds(longer).xMax).toBeCloseTo(7, 6);
    expect(volume(longer)).toBeCloseTo(1200, 6);
  });

  it('finds the face with a finder', () => {
    using part = roundedBox();
    using shorter = unwrap(stretch(part, (f) => f.inDirection('X').atDistance(0, [20, 9, 2]), -1));
    expect(getBounds(shorter).xMax).toBeCloseTo(19, 6);
  });

  it('refuses a finder that matches more than one face', () => {
    using part = roundedBox();
    expect(unwrapErr(stretch(part, (f) => f.inDirection('X'), -1)).code).toBe('FINDER_NOT_UNIQUE');
  });

  it('leaves a hole behind the moved face where it is', () => {
    using plate = plateWithHole();
    using shorter = unwrap(stretch(plate, faceAtX(plate, 20), -0.5));
    expect(getBounds(shorter).xMax).toBeCloseTo(19.5, 6);
    const [hole] = cylinders(shorter);
    expect(hole).toBeDefined();
    expect(getBounds(hole as Face).xMin).toBeCloseTo(8, 6);
    expect(getBounds(hole as Face).xMax).toBeCloseTo(12, 6);
  });

  it('reports a plane where the shape is not a prism', () => {
    using plate = plateWithHole();
    const error = unwrapErr(stretch(plate, makePlane('YZ', 10), 1));
    expect(error.code).toBe('STRETCH_FAILED');
    expect(error.message).toMatch(/not a prism there/);
  });

  it('reports a face that is not planar', () => {
    using part = roundedBox();
    const [round] = cylinders(part);
    const error = unwrapErr(stretch(part, round as Face, 1));
    expect(error.code).toBe('STRETCH_FAILED');
    expect(error.message).toMatch(/not planar/);
  });

  it('refuses a face of another shape', () => {
    using part = roundedBox();
    using other = box(20, 18, 4);
    expect(unwrapErr(stretch(part, faceAtX(other, 20), 1)).code).toBe('FACE_NOT_IN_SHAPE');
  });

  it('returns a solid of the same volume when the distance is 0', () => {
    using part = roundedBox();
    using same = unwrap(stretch(part, makePlane('YZ', 10), 0));
    expect(same).not.toBe(part);
    expect(volume(same)).toBeCloseTo(volume(part), 6);
  });

  it('carries face tags to the moved faces', () => {
    using part = roundedBox();
    tagFaces(part, [faceAtX(part, 20)], 'end');
    const { shape, evolution } = unwrap(stretchWithEvolution(part, faceAtX(part, 20), -0.15));
    using shorter = shape;
    expect(evolution.modified.size).toBe(getFaces(part).length);
    expect(evolution.generated.size).toBe(0);
    const tagged = getFaceTags(shorter).get('end') ?? [];
    expect(tagged).toHaveLength(1);
    expect(getBounds(tagged[0] as Face).xMin).toBeCloseTo(19.85, 6);
  });

  it('reports the history of a solid without metadata', () => {
    using part = roundedBox();
    const end = faceAtX(part, 20);
    const { shape, evolution } = unwrap(stretchWithEvolution(part, makePlane('YZ', 10), 2));
    using longer = shape;
    expect(evolution.modified.size).toBe(getFaces(part).length);
    expect(evolution.modified.get(getHashCode(end))).toHaveLength(1);
    expect(getBounds(longer).xMax).toBeCloseTo(22, 6);
  });
});

describe('stretch on any kernel', () => {
  it('rejects a distance that is not finite', () => {
    using b = box(10, 10, 10);
    expect(unwrapErr(stretch(b, makePlane('YZ', 5), NaN)).code).toBe('STRETCH_INVALID_DISTANCE');
    expect(unwrapErr(stretch(b, makePlane('YZ', 5), Infinity)).code).toBe(
      'STRETCH_INVALID_DISTANCE'
    );
  });
});

describe.runIf(shouldSkipSuite('stretch.occtWasm'))('stretch without kernel support', () => {
  it('reports UNSUPPORTED_CAPABILITY', () => {
    using b = box(10, 10, 10);
    expect(unwrapErr(stretch(b, makePlane('YZ', 5), 1)).code).toBe('UNSUPPORTED_CAPABILITY');
  });
});
