import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  sketchRectangle,
  sketchCircle,
  castShape,
  translate,
  loft,
  measureVolume,
  isShape3D,
  isWire,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  type AnyShape,
  type Dimension,
  type Wire,
} from '@/index.js';
import { loft as loftDirect, loftAll } from '@/operations/loftFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

function wireOf(shape: AnyShape<Dimension>): Wire<Dimension> {
  if (!isWire(shape)) throw new Error('expected a wire');
  return shape;
}

describe('loft', () => {
  it('lofts two rectangular wires', () => {
    const w1 = castShape(sketchRectangle(10, 10).wire.wrapped);
    const w2 = translate(
      castShape(sketchRectangle(10, 10, { origin: [0, 0], plane: 'XY' }).wire.wrapped),
      [0, 0, 20]
    );
    const result = loft([wireOf(w1), wireOf(w2)]);
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
    // Loft of two identical rectangles at different heights = box-like solid
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(10 * 10 * 20, -1);
  });

  it('lofts with startPoint', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { startPoint: [0, 0, -5] });
    expect(isOk(result)).toBe(true);
  });

  it('lofts with endPoint', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { endPoint: [0, 0, 15] });
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('lofts with ruled: false', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { ruled: false });
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('returns error for empty wires', () => {
    const result = loft([]);
    expect(isErr(result)).toBe(true);
  });

  it.each([
    ['a solid', {}, false],
    ['a shell', {}, true],
    ['a guided loft', { start: 'normal' }, false],
  ] as const)('refuses one profile for %s', (_name, config, returnShell) => {
    using circle = sketchCircle(5).wire;
    const error = unwrapErr(loftDirect([circle], config, returnShell));
    expect(error).toMatchObject({ kind: 'VALIDATION', code: 'LOFT_INSUFFICIENT_SECTIONS' });
  });

  it.each([
    ['startPoint', { startPoint: [0, 0, -5] }],
    ['endPoint', { endPoint: [0, 0, 5] }],
  ] as const)('lofts one profile to a %s', (_name, config) => {
    using circle = sketchCircle(5).wire;
    using cone = unwrap(loft([circle], { ...config }));
    expect(unwrap(measureVolume(cone))).toBeCloseTo((Math.PI * 25 * 5) / 3, 3);
  });

  it('names the loftAll entry that has one profile', () => {
    using bottom = sketchCircle(5).wire;
    using top = translate(bottom, [0, 0, 10]);
    const error = unwrapErr(loftAll([{ wires: [bottom, top] }, { wires: [bottom] }]));
    expect(error).toMatchObject({ kind: 'VALIDATION', code: 'LOFT_INSUFFICIENT_SECTIONS' });
    expect(error.message).toContain('entry 1');
  });

  it('lofts with startPoint and endPoint', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { startPoint: [0, 0, -5], endPoint: [0, 0, 15] });
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('lofts with returnShell', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loftDirect([wireOf(w1), wireOf(w2)], {}, true);
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('lofts with custom tolerance', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { tolerance: 1e-4 });
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });
});
