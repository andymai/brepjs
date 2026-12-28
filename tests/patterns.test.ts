import { describe, expect, it, beforeAll } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import { itRefusesNonFinite } from './helpers/refusedSize.js';
import {
  box,
  fuseAll,
  rotate,
  linearPattern,
  circularPattern,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  measureVolume,
  translate,
  getBounds,
  rectangularPattern,
  getKernel,
  registerKernel,
  withKernel,
} from '@/index.js';
import type { Bounds3D, Result, Shape3D, Vec3 } from '@/index.js';
import { gridPattern } from '@/operations/patternFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('a pattern value that is not finite', () => {
  // `translate` starts with the first of these on the OCCT kernels, and with the second on brepkit.
  const move = ['composeTransform', 'translateWithHistory'] as const;
  const methods = ['linearPattern', 'circularPattern', 'gridPattern', ...move] as const;
  const X: Vec3 = [1, 0, 0];
  const Y: Vec3 = [0, 1, 0];
  const steps = { xDir: X, xCount: 2, xSpacing: 2, yDir: Y, yCount: 2, ySpacing: 2 };
  const rectangular = (change: object) => rectangularPattern(box(1, 1, 1), { ...steps, ...change });
  const cases: Record<string, [name: string, run: (value: number) => Result<Shape3D>][]> = {
    COUNT: [
      ['linear count', (n) => linearPattern(box(1, 1, 1), X, n, 2)],
      ['circular count', (n) => circularPattern(box(1, 1, 1), X, n)],
      ['grid count', (n) => gridPattern(box(1, 1, 1), X, Y, 2, n, 2, 2)],
      ['rectangular count', (xCount) => rectangular({ xCount })],
    ],
    DIRECTION: [
      ['linear direction', (x) => linearPattern(box(1, 1, 1), [x, 0, 0], 3, 2)],
      ['grid direction', (y) => gridPattern(box(1, 1, 1), X, [0, y, 0], 3, 2, 2, 2)],
      ['rectangular direction', (y) => rectangular({ yDir: [0, y, 0] })],
    ],
    SPACING: [
      ['linear spacing', (s) => linearPattern(box(1, 1, 1), X, 3, s)],
      ['grid spacing', (s) => gridPattern(box(1, 1, 1), X, Y, 3, 2, 2, s)],
      ['rectangular spacing', (ySpacing) => rectangular({ ySpacing })],
    ],
    AXIS: [
      ['circular axis', (x) => circularPattern(box(1, 1, 1), [x, 0, 0], 3)],
      ['circular center', (z) => circularPattern(box(1, 1, 1), X, 3, 360, [0, 0, z])],
    ],
    ANGLE: [['circular angle', (a) => circularPattern(box(1, 1, 1), X, 3, a)]],
  };
  for (const [value, runs] of Object.entries(cases)) {
    for (const [name, run] of runs) {
      itRefusesNonFinite(name, [...methods], `PATTERN_INVALID_${value}`, run);
    }
  }

  // The length of this axis is Infinity, and the kernel hangs on it as on an infinite axis.
  const overflow = (z: number) => circularPattern(box(1, 1, 1), [0, 0, z], 3);
  itRefusesNonFinite('axis length', [...methods], 'PATTERN_INVALID_AXIS', overflow, [1e200]);

  it('names the axis of a grid in the message', () => {
    const message = (result: Result<Shape3D>) => unwrapErr(result).message;
    expect(message(gridPattern(box(1, 1, 1), X, Y, 3, 2, NaN, 2))).toContain('Pattern X spacing');
    expect(message(gridPattern(box(1, 1, 1), X, Y, 3, NaN, 2, 2))).toContain('Pattern Y count');
    expect(message(rectangular({ xCount: NaN }))).toContain('Pattern X count');
    expect(message(rectangular({ yDir: [0, NaN, 0] }))).toContain('Pattern Y direction');
  });

  // A kernel with its own grid method gets each spacing, and refuses this one.
  it.skipIf(!currentKernel.startsWith('occt'))('has no effect on an axis with one copy', () => {
    const row = unwrap(gridPattern(box(1, 1, 1), X, Y, 2, 1, 2, NaN));
    expect(unwrap(measureVolume(row))).toBeCloseTo(2, 6);
  });

  it('is an error on an axis with one copy for a kernel with its own grid method', () => {
    const gridMethod = () => {
      throw new Error('the call reached kernel.gridPattern');
    };
    registerKernel(
      'own-grid',
      Object.assign(Object.create(getKernel()), { gridPattern: gridMethod })
    );
    using cube = box(1, 1, 1);
    const result = withKernel('own-grid', () => gridPattern(cube, X, Y, 2, 1, 2, NaN));
    expect(unwrapErr(result).code).toBe('PATTERN_INVALID_SPACING');
  });
});

describe('linearPattern', () => {
  it('creates a linear pattern of boxes', () => {
    const b = box(5, 5, 5);
    const result = linearPattern(b, [1, 0, 0], 3, 10);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    expect(pattern).toBeDefined();
    // 3 non-overlapping boxes (spacing=10 > box width=5)
    const vol = unwrap(measureVolume(pattern));
    expect(vol).toBeCloseTo(5 * 5 * 5 * 3, -1);
  });

  it('returns a copy of the shape when count is 1', () => {
    const b = box(5, 5, 5);
    const result = linearPattern(b, [1, 0, 0], 1, 10);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    const vol = unwrap(measureVolume(pattern));
    expect(vol).toBeCloseTo(5 * 5 * 5, -1);
  });

  it('returns error for count < 1', () => {
    const b = box(5, 5, 5);
    const result = linearPattern(b, [1, 0, 0], 0, 10);
    expect(isErr(result)).toBe(true);
  });

  it('returns error for zero direction', () => {
    const b = box(5, 5, 5);
    const result = linearPattern(b, [0, 0, 0], 3, 10);
    expect(isErr(result)).toBe(true);
  });
});

describe('circularPattern', () => {
  it('creates a circular pattern around Z axis', () => {
    // Create a box offset from the origin so copies don't overlap
    const b = translate(box(2, 2, 2), [10, 0, 0]);
    const result = circularPattern(b, [0, 0, 1], 4, 360);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    expect(pattern).toBeDefined();
    const vol = unwrap(measureVolume(pattern));
    expect(vol).toBeCloseTo(2 * 2 * 2 * 4, -1);
  });

  it('unions copies that overlap at the axis', () => {
    using bar0 = box(10, 2, 2);
    using bar = translate(bar0, [-1, -1, 0]);
    using pattern = unwrap(circularPattern(bar, [0, 0, 1], 6));
    const copies = [0, 1, 2, 3, 4, 5].map((i) => rotate(bar, i * 60, { axis: [0, 0, 1] }));
    try {
      using union = unwrap(fuseAll(copies));
      const expected = unwrap(measureVolume(union));
      expect(expected).toBeLessThan(6 * 10 * 2 * 2);
      expect(unwrap(measureVolume(pattern))).toBeCloseTo(expected, 2);
    } finally {
      for (const c of copies) c[Symbol.dispose]();
    }
  });

  it('creates a partial circular pattern', () => {
    const b = translate(box(2, 2, 2), [10, 0, 0]);
    const result = circularPattern(b, [0, 0, 1], 3, 180);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    expect(pattern).toBeDefined();
    const vol = unwrap(measureVolume(pattern));
    expect(vol).toBeCloseTo(2 * 2 * 2 * 3, -1);
  });

  // Volume is blind to where non-overlapping copies land, so placement is
  // checked against the bounds of the same copies rotated one by one. A full
  // turn steps by fullAngle / count; an open arc ends on fullAngle, so it steps
  // by fullAngle / (count - 1).
  it.each([
    { count: 4, fullAngle: 360, step: 90, axis: [0, 0, 1], center: [0, 0, 0] },
    { count: 3, fullAngle: -360, step: -120, axis: [0, 0, 1], center: [0, 0, 0] },
    { count: 3, fullAngle: 180, step: 90, axis: [0, 0, 1], center: [0, 0, 0] },
    { count: 5, fullAngle: 90, step: 22.5, axis: [0, 0, 1], center: [3, -2, 0] },
    { count: 3, fullAngle: 240, step: 120, axis: [1, 1, 0], center: [0, 0, 4] },
  ] as { count: number; fullAngle: number; step: number; axis: Vec3; center: Vec3 }[])(
    'steps $count copies over $fullAngle degrees by $step about $axis at $center',
    ({ count, fullAngle, step, axis, center }) => {
      using seed0 = box(2, 1, 1);
      using seed = translate(seed0, [10, 0.5, 0]);
      using pattern = unwrap(circularPattern(seed, axis, count, fullAngle, center));

      let expected: Bounds3D | undefined;
      for (let i = 0; i < count; i++) {
        using copy = rotate(seed, i * step, { axis, at: center });
        const b = getBounds(copy);
        expected = expected
          ? {
              xMin: Math.min(expected.xMin, b.xMin),
              xMax: Math.max(expected.xMax, b.xMax),
              yMin: Math.min(expected.yMin, b.yMin),
              yMax: Math.max(expected.yMax, b.yMax),
              zMin: Math.min(expected.zMin, b.zMin),
              zMax: Math.max(expected.zMax, b.zMax),
            }
          : b;
      }
      if (!expected) throw new Error('no copies');

      const actual = getBounds(pattern);
      for (const k of ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'] as const) {
        expect(actual[k]).toBeCloseTo(expected[k], 3);
      }
    }
  );

  it('puts the last copy at the end of an open arc', () => {
    // 4 copies over 90 degrees land at 0, 30, 60 and 90 degrees.
    using seed0 = box(2, 2, 2);
    using seed = translate(seed0, [10, -1, 0]);
    using pattern = unwrap(circularPattern(seed, [0, 0, 1], 4, 90));
    const b = getBounds(pattern);
    expect(b.yMax).toBeCloseTo(12, 3);
    expect(b.xMin).toBeCloseTo(-1, 3);
  });

  it('places two copies over a full turn opposite each other', () => {
    using seed0 = box(2, 2, 2);
    using seed = translate(seed0, [10, -1, 0]);
    using pattern = unwrap(circularPattern(seed, [0, 0, 1], 2));
    const b = getBounds(pattern);
    expect(b.xMin).toBeCloseTo(-12, 3);
    expect(b.xMax).toBeCloseTo(12, 3);
    expect(b.yMin).toBeCloseTo(-1, 3);
    expect(b.yMax).toBeCloseTo(1, 3);
  });

  it('returns error for count < 1', () => {
    const b = box(5, 5, 5);
    const result = circularPattern(b, [0, 0, 1], 0);
    expect(isErr(result)).toBe(true);
  });

  it('returns error for zero axis', () => {
    const b = box(5, 5, 5);
    const result = circularPattern(b, [0, 0, 0], 4);
    expect(isErr(result)).toBe(true);
  });

  it('returns a copy of the shape when count is 1', () => {
    const b = box(5, 5, 5);
    const result = circularPattern(b, [0, 0, 1], 1);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    const vol = unwrap(measureVolume(pattern));
    expect(vol).toBeCloseTo(5 * 5 * 5, -1);
  });
});

describe('gridPattern', () => {
  it('creates a 2x3 grid of boxes', () => {
    const b = box(2, 2, 2);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 2, 3, 5, 5);
    expect(isOk(result)).toBe(true);
    const pattern = unwrap(result);
    const vol = unwrap(measureVolume(pattern));
    // 6 non-overlapping boxes (spacing=5 > size=2)
    expect(vol).toBeCloseTo(2 * 2 * 2 * 6, -1);
  });

  it('returns a copy of the shape when both counts are 1', () => {
    const b = box(5, 5, 5);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 1, 1, 10, 10);
    expect(isOk(result)).toBe(true);
    const vol = unwrap(measureVolume(unwrap(result)));
    expect(vol).toBeCloseTo(5 * 5 * 5, -1);
  });

  it('returns error for countX < 1', () => {
    const b = box(5, 5, 5);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 0, 3, 10, 10);
    expect(isErr(result)).toBe(true);
  });

  it('returns error for countY < 1', () => {
    const b = box(5, 5, 5);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 3, 0, 10, 10);
    expect(isErr(result)).toBe(true);
  });

  it('returns error for zero directionX', () => {
    const b = box(5, 5, 5);
    const result = gridPattern(b, [0, 0, 0], [0, 1, 0], 2, 2, 10, 10);
    expect(isErr(result)).toBe(true);
  });

  it('returns error for zero directionY', () => {
    const b = box(5, 5, 5);
    const result = gridPattern(b, [1, 0, 0], [0, 0, 0], 2, 2, 10, 10);
    expect(isErr(result)).toBe(true);
  });

  it('creates a 1xN grid (single row)', () => {
    const b = box(2, 2, 2);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 1, 4, 5, 5);
    expect(isOk(result)).toBe(true);
    const vol = unwrap(measureVolume(unwrap(result)));
    expect(vol).toBeCloseTo(2 * 2 * 2 * 4, -1);
  });

  it('creates a Nx1 grid (single column)', () => {
    const b = box(2, 2, 2);
    const result = gridPattern(b, [1, 0, 0], [0, 1, 0], 3, 1, 5, 5);
    expect(isOk(result)).toBe(true);
    const vol = unwrap(measureVolume(unwrap(result)));
    expect(vol).toBeCloseTo(2 * 2 * 2 * 3, -1);
  });
});

describe('single-copy patterns', () => {
  // Disposing the result must leave the caller's shape alive: a count of 1 used
  // to hand back the input handle itself.
  it.each([
    ['linearPattern', (b: Shape3D) => linearPattern(b, [1, 0, 0], 1, 5)],
    ['linearPattern with no use for its spacing', (b) => linearPattern(b, [1, 0, 0], 1, NaN)],
    ['circularPattern with no use for its angle', (b) => circularPattern(b, [0, 0, 1], 1, NaN)],
    ['circularPattern over 360', (b: Shape3D) => circularPattern(b, [0, 0, 1], 1, 360)],
    ['circularPattern over 90', (b: Shape3D) => circularPattern(b, [0, 0, 1], 1, 90)],
    ['gridPattern 1x1', (b: Shape3D) => gridPattern(b, [1, 0, 0], [0, 1, 0], 1, 1, 5, 5)],
    ['gridPattern 1x3', (b: Shape3D) => gridPattern(b, [1, 0, 0], [0, 1, 0], 1, 3, 5, 5)],
    ['gridPattern 3x1', (b: Shape3D) => gridPattern(b, [1, 0, 0], [0, 1, 0], 3, 1, 5, 5)],
    [
      'rectangularPattern 1x1',
      (b: Shape3D) =>
        rectangularPattern(b, {
          xDir: [1, 0, 0],
          xCount: 1,
          xSpacing: 5,
          yDir: [0, 1, 0],
          yCount: 1,
          ySpacing: 5,
        }),
    ],
  ] as [string, (b: Shape3D) => Result<Shape3D>][])(
    '%s returns a shape the caller can dispose without losing the input',
    (_name, run) => {
      using b = box(2, 2, 2);
      const result = unwrap(run(b));
      expect(result).not.toBe(b);
      expect(result.wrapped).not.toBe(b.wrapped);
      result[Symbol.dispose]();
      expect(unwrap(measureVolume(b))).toBeCloseTo(8, 6);
    }
  );
});
