import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { itRefusesNonFinite, withoutKernel } from './helpers/refusedSize.js';
import {
  thread,
  cylinder,
  fuse,
  measureVolume,
  getBounds,
  isShape3D,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  getKernel,
  registerKernel,
  withKernel,
} from '@/index.js';
import type { KernelAdapter } from '@/kernel/types.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('a thread option that is not finite', () => {
  const codes = {
    radius: 'THREAD_INVALID_RADIUS',
    pitch: 'THREAD_INVALID_PITCH',
    height: 'THREAD_INVALID_HEIGHT',
    depth: 'THREAD_INVALID_DEPTH',
    toothHalfWidth: 'THREAD_INVALID_TOOTH_WIDTH',
    crest: 'THREAD_INVALID_CREST',
    sectionsPerTurn: 'THREAD_INVALID_SECTIONS',
  };
  for (const [option, code] of Object.entries(codes)) {
    // -Infinity sections are too few, which has its own code.
    const values = option === 'sectionsPerTurn' ? [NaN, Infinity] : undefined;
    const build = (value: number) => thread({ radius: 5, pitch: 1, height: 2, [option]: value });
    itRefusesNonFinite(option, ['makeLineEdge'], code, build, values);
  }
});

describe('a thread with too many sections', () => {
  it.each([
    ['a small pitch', { pitch: 0.001, height: 50 }, 1_000_000],
    ['a large height', { pitch: 1, height: 1e9 }, 20_000_000_000],
    ['a large sectionsPerTurn', { pitch: 1, height: 50, sectionsPerTurn: 1e6 }, 50_000_000],
    ['an infinite number of turns', { pitch: 1e-300, height: 1e300 }, Infinity],
  ])('refuses %s before the kernel runs', (_name, options, count) => {
    withoutKernel(['makeLineEdge'], () => {
      const error = unwrapErr(thread({ radius: 5, ...options }));
      expect(error).toMatchObject({ kind: 'VALIDATION', code: 'THREAD_TOO_MANY_SECTIONS' });
      expect(error.message).toContain(`${count} sections`);
    });
  });

  const LIMITS: Record<string, { sharp: number; flat: number }> = {
    'occt-wasm': { sharp: 19_000, flat: 14_500 },
    occt: { sharp: 19_500, flat: 14_500 },
    manifold: { sharp: 400_000, flat: 325_000 },
    brepkit: { sharp: 500_000, flat: 400_000 },
    'another id': { sharp: 500_000, flat: 400_000 },
  };

  it.each(Object.entries(LIMITS))('takes fewer sections than the limits of %s', (id, limits) => {
    const kernel = Object.create(getKernel(), { kernelId: { value: id } }) as KernelAdapter;
    registerKernel(`thread on ${id}`, kernel);
    withKernel(`thread on ${id}`, () => {
      for (const [crest, limit] of Object.entries(limits)) {
        const build = (sections: number) =>
          thread({
            radius: 5,
            pitch: 1,
            height: sections / 20,
            crest: crest === 'flat' ? 0.18 : 0,
          });
        expect(() => {
          withoutKernel(['makeLineEdge'], () => build(limit - 1));
        }).toThrow('the call reached kernel.makeLineEdge');
        withoutKernel(['makeLineEdge'], () => {
          const { message, suggestion } = unwrapErr(build(limit));
          expect(message).toBe(
            `height ${limit / 20} / pitch 1 * sectionsPerTurn 20 gives ${limit} sections. With a ${crest} crest on the ${id} kernel, there must be fewer than ${limit}`
          );
          expect(suggestion).toMatch(/larger pitch.*millimeters/);
        });
      }
    });
  });

  it('knows the id of the current kernel', () => {
    expect(Object.keys(LIMITS)).toContain(getKernel().kernelId);
  });
});

describe('thread', () => {
  it('builds an external thread ridge that projects to the major radius', () => {
    const r = thread({ radius: 6, pitch: 2.5, height: 7.5 });
    expect(isOk(r)).toBe(true);
    const ridge = unwrap(r);
    expect(isShape3D(ridge)).toBe(true);
    // depth defaults to 0.6 * pitch = 1.5 -> major radius 6 + 1.5 = 7.5
    expect(getBounds(ridge).xMax).toBeCloseTo(7.5, 0);
    expect(unwrap(measureVolume(ridge))).toBeGreaterThan(0);
  });

  it('fuses to a core to make a valid threaded rod', () => {
    const ridge = unwrap(thread({ radius: 6, pitch: 2.5, height: 7.5 }));
    const rod = fuse(cylinder(6.15, 7.5), ridge);
    expect(isOk(rod)).toBe(true);
    expect(unwrap(measureVolume(unwrap(rod)))).toBeGreaterThan(0);
  });

  it('builds an inward (internal) thread that stays within the nominal radius', () => {
    const r = thread({ radius: 4, pitch: 1, height: 4, inward: true });
    expect(isOk(r)).toBe(true);
    expect(getBounds(unwrap(r)).xMax).toBeLessThanOrEqual(4.5);
  });

  it('supports left-handed threads', () => {
    expect(isOk(thread({ radius: 6, pitch: 2.5, height: 5, lefthand: true }))).toBe(true);
  });

  it('builds a flat-crest (Acme/trapezoidal) thread ridge', () => {
    const r = thread({
      radius: 6,
      pitch: 4,
      height: 8,
      depth: 2,
      toothHalfWidth: 1.5,
      crest: 0.7,
    });
    expect(isOk(r)).toBe(true);
    const ridge = unwrap(r);
    expect(isShape3D(ridge)).toBe(true);
    // crest sits at radius + depth = 8
    expect(getBounds(ridge).xMax).toBeCloseTo(8, 0);
    expect(unwrap(measureVolume(ridge))).toBeGreaterThan(0);
  });

  it('rejects invalid parameters', () => {
    expect(isErr(thread({ radius: 0, pitch: 1, height: 2 }))).toBe(true);
    expect(isErr(thread({ radius: 5, pitch: 0, height: 2 }))).toBe(true);
    expect(isErr(thread({ radius: 5, pitch: 1, height: 0 }))).toBe(true);
    // crest must be < toothHalfWidth
    expect(isErr(thread({ radius: 5, pitch: 2, height: 2, toothHalfWidth: 0.8, crest: 0.8 }))).toBe(
      true
    );
  });
});
