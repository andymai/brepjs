import { describe, expect, it, beforeAll } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  sketchRectangle,
  sketchCircle,
  castShape,
  translate,
  loft,
  measureArea,
  measureVolume,
  isShape3D,
  isShell,
  isWire,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  line,
  outerWire,
  polygon,
  wire,
  type AnyShape,
  type Dimension,
  type Vec3,
  type Wire,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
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

  it.each([
    ['on a corner of', [5, 5]],
    ['on an edge of', [5, 1]],
    ['beside, but in line with an edge of', [20, 5]],
  ] as const)('returns for an end point %s the profile next to it', (_, [x, y]) => {
    const w1 = wireOf(castShape(sketchRectangle(10, 10).wire.wrapped));
    const w2 = wireOf(translate(w1, [0, 0, 20]));
    const kernel = getKernel().kernelId;
    for (const [wires, options] of [
      [[w1], { startPoint: [x, y, 0] }],
      [[w1], { endPoint: [x, y, 0] }],
      [[w1, w2], { startPoint: [x, y, 0] }],
      [[w1, w2], { endPoint: [x, y, 20] }],
      [[w1, w2], { endPoint: [x, y, 20], ruled: false }],
    ] as const) {
      const result = loft([...wires], options);
      if (kernel === 'occt-wasm') expect(unwrapErr(result).code).toBe('LOFT_FAILED');
    }
  });

  it('returns for an end point in line with an upright edge', () => {
    const corners: Vec3[] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 0, 10],
      [0, 5, 10],
    ];
    const edges = corners.map((corner, i) => line(corner, corners[(i + 1) % 4] ?? corner));
    const result = loft([unwrap(wire(edges))], { endPoint: [10, 0, 20] });
    if (getKernel().kernelId === 'occt-wasm') {
      expect(String(unwrapErr(result).cause)).toContain('end point is in line with an edge');
    }
  });

  it.each([
    [10, 5e5],
    [0.001, 5],
  ])('refuses for an edge of %s a point in line with it at %s', (size, distance) => {
    const at = (x: number, y: number): Vec3 => {
      const angle = Math.PI / 6;
      return [
        10 + x * Math.cos(angle) - y * Math.sin(angle),
        10 + x * Math.sin(angle) + y * Math.cos(angle),
        0,
      ];
    };
    const corners = [at(0, 0), at(size, 0), at(size, size), at(0, size)];
    const result = loft([outerWire(unwrap(polygon(corners)))], { startPoint: at(distance, 0) });
    if (getKernel().kernelId === 'occt-wasm') expect(unwrapErr(result).code).toBe('LOFT_FAILED');
  });

  it('keeps an end point that is very near the line of a short edge', () => {
    const size = 0.001;
    const w = wireOf(castShape(sketchRectangle(size, size).wire.wrapped));
    const height = 1e-6 * size;
    const result = loft([w], { startPoint: [size / 2, size / 5, height] });
    if (getKernel().kernelId === 'occt-wasm') {
      const volume = unwrap(measureVolume(unwrap(result)));
      expect(volume / ((size * size * height) / 3)).toBeCloseTo(1, 4);
    }
  });

  it('keeps an end point that is near a corner, or that is on an arc', () => {
    const w1 = wireOf(castShape(sketchRectangle(10, 10).wire.wrapped));
    const w2 = wireOf(translate(w1, [0, 0, 20]));
    expect(isOk(loft([w1, w2], { endPoint: [5, 5, 20.001] }))).toBe(true);
    const circle = wireOf(castShape(sketchCircle(5).wire.wrapped));
    if (getKernel().kernelId === 'occt-wasm') {
      expect(isOk(loft([circle], { startPoint: [5, 0, 0] }))).toBe(true);
    }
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

  describe('with open wires', () => {
    const openWire = (z: number): Wire => {
      using front = line([0, 0, z], [4, 0, z]);
      using side = line([4, 0, z], [4, 2, z]);
      return unwrap(wire([front, side]));
    };
    // brepkit makes a sheet from open wires: see openWireSheets.test.ts.
    const refuses = it.skipIf(currentKernel === 'brepkit');

    refuses.each([
      ['a ruled loft', { ruled: true }],
      ['a smooth loft', { ruled: false }],
    ])('gives an error for %s', (_name, config) => {
      using bottom = openWire(0);
      using top = openWire(5);
      const error = unwrapErr(loft([bottom, top], config));
      expect(error.code).toBe('WIRE_NOT_CLOSED');
      expect(error.message).toBe('Cannot loft an open wire');
    });

    refuses('gives an error when only one of the wires is open', () => {
      using bottom = sketchRectangle(4, 2).wire;
      using top = openWire(5);
      expect(unwrapErr(loft([bottom, top])).code).toBe('WIRE_NOT_CLOSED');
    });

    refuses('gives an error for an open wire and a point', () => {
      using bottom = openWire(0);
      expect(unwrapErr(loft([bottom], { endPoint: [2, 1, 5] })).code).toBe('WIRE_NOT_CLOSED');
    });

    it.runIf(currentKernel === 'occt-wasm')('gives a shell when the caller asks for one', () => {
      using bottom = openWire(0);
      using top = openWire(5);
      using sheet = unwrap(loftDirect([bottom, top], {}, true));
      expect(isShell(sheet)).toBe(true);
      expect(unwrap(measureArea(sheet))).toBeCloseTo((4 + 2) * 5, 6);
    });

    it.skipIf(currentKernel === 'brepkit' || currentKernel === 'manifold')(
      'gives an error from loftAll()',
      () => {
        using closedBottom = sketchRectangle(4, 2).wire;
        using closedTop = translate(closedBottom, [0, 0, 5]);
        using bottom = openWire(0);
        using top = openWire(5);
        const result = loftAll([{ wires: [closedBottom, closedTop] }, { wires: [bottom, top] }]);
        expect(unwrapErr(result).code).toBe('WIRE_NOT_CLOSED');
      }
    );

    it.runIf(currentKernel === 'occt-wasm')(
      'does not name an open wire when a different entry of loftAll() fails',
      () => {
        using square = sketchRectangle(4, 2).wire;
        using bottom = openWire(0);
        using top = openWire(5);
        const result = loftAll([
          { wires: [square], endPoint: [0, 1, 0] },
          { wires: [bottom, top] },
        ]);
        expect(unwrapErr(result).code).toBe('LOFT_ALL_FAILED');
      }
    );
  });

  it('lofts with custom tolerance', () => {
    const w1 = castShape(sketchCircle(5).wire.wrapped);
    const w2 = translate(castShape(sketchCircle(5).wire.wrapped), [0, 0, 10]);
    const result = loft([wireOf(w1), wireOf(w2)], { tolerance: 1e-4 });
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });
});
