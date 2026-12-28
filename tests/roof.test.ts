import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { polygon, outerWire, measureVolume, roof, isValid, getFaces, normalAt } from '@/index.js';
import type { ClosedWire, Dimension } from '@/core/shapeTypes.js';
import type { PlanarWire } from '@/core/validityTypes.js';
import { unwrap } from '@/core/result.js';
import { makeLine } from '@/topology/curveBuilders.js';
import { box, wire } from '@/topology/primitiveFns.js';

type RoofWire = ClosedWire<Dimension> & PlanarWire<Dimension>;
type Corners = Array<[number, number]>;

const corners = (text: string): Corners =>
  text.split(' ').map((pair) => pair.split(',').map(Number) as [number, number]);

const regular = (n: number): Corners =>
  Array.from({ length: n }, (_, i) => {
    const turn = (2 * Math.PI * i) / n;
    return [10 * Math.cos(turn), 10 * Math.sin(turn)];
  });

/** A pyramid on a regular polygon: a third of the area times the inner radius. */
const regularVolume = (n: number): number =>
  ((n / 2) * 100 * Math.sin((2 * Math.PI) / n) * 10 * Math.cos(Math.PI / n)) / 3;

/** The volume of a hip roof of 45 degrees on a rectangle, with w <= d. */
const hipVolume = (w: number, d: number): number => (w * w * (3 * d - w)) / 12;

const ROUNDED_RECTANGLE = '0,0 19696.16,3472.96 17959.67,13321.04 -1736.48,9848.08';
const ROUNDED_CROSS =
  '-0.161,2.996 -0.375,6.99 -3.371,6.829 -3.531,9.825 -7.526,9.611 -7.365,6.615 -10.361,6.454 -10.146,2.46 -7.151,2.621 -6.99,-0.375 -2.996,-0.161 -3.156,2.835';

/** Each footprint with the volume of its roof at 45 degrees. */
const footprints: Array<[string, Corners, number]> = [
  ['square', corners('0,0 10,0 10,10 0,10'), hipVolume(10, 10)],
  ['wide rectangle', corners('0,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  ['deep rectangle', corners('0,0 12,0 12,14 0,14'), hipVolume(12, 14)],
  ['rectangle with a point on a side', corners('0,0 8,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  ['regular pentagon', regular(5), regularVolume(5)],
  ['regular hexagon', regular(6), regularVolume(6)],
  // The triangle 0,0 16,0 0,12 has the area 96 and the inner radius 4, so its roof has the volume
  // 96 * 4 / 3. The line x + y = 2 cuts its right corner. At the height h the cut has the leg
  // 2 - (2 - sqrt(2)) * h, and the integral of leg * leg / 2 is 8 / (6 * (2 - sqrt(2))).
  ['quadrilateral', corners('2,0 16,0 0,12 0,2'), 128 - 8 / (6 * (2 - Math.SQRT2))],
  // The roof is the higher one of two hip roofs, each on an arm of 12 x 4. On the common square of
  // 4 x 4, the lower one of the two is the pyramid of that square.
  ['L shape', corners('0,0 12,0 12,4 4,4 4,12 0,12'), 2 * hipVolume(4, 12) - hipVolume(4, 4)],
  // The notch splits the wavefront at 8,2. Each half is the triangle 0,0 14,0 0,10.5 without its tip
  // at x > 8. The triangle gives 73.5 * 3.5 / 3. In the tip, the section at x has the base
  // Y = (42 - 3 * x) / 4 and the area 2 * Y * Y / 9, so the tip gives 9.
  ['notched rectangle', corners('0,0 16,0 16,10.5 8,4.5 0,10.5'), 2 * ((73.5 * 3.5) / 3 - 9)],
  // Turned and then rounded, so no two edges are quite parallel. The cross is two hip roofs of
  // 10 x 4, as in the L shape.
  ['rounded rectangle', corners(ROUNDED_RECTANGLE), hipVolume(1e4, 2e4)],
  ['rounded cross', corners(ROUNDED_CROSS), 2 * hipVolume(4, 10) - hipVolume(4, 4)],
];

const roofWire = (footprint: Corners): RoofWire =>
  outerWire(unwrap(polygon(footprint.map(([x, y]) => [x, y, 0])))) as RoofWire;

/** Compares the roof of a wire with the volume that a slope of 45 degrees gives. */
function expectRoof(w: RoofWire, volume: number, digits = 9): void {
  for (const angle of [30, 60]) {
    const solid = unwrap(roof(w, { angle }));
    const measured = unwrap(measureVolume(solid)) / Math.tan((angle * Math.PI) / 180);
    expect(measured / volume).toBeCloseTo(1, digits);
    expect(isValid(solid)).toBe(true);
  }
}

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('roof', () => {
  it.each(footprints)('has the correct volume: %s', (name, footprint, volume) => {
    const digits = name.startsWith('rounded') ? 4 : 9;
    expectRoof(roofWire(footprint), volume, digits);
    expectRoof(roofWire([...footprint].reverse()), volume, digits);
  });

  it('reads the corners of a wire with reversed edges', () => {
    const flat = getFaces(box(20, 10, 5)).filter((f) => Math.abs(normalAt(f)[2]) > 0.5);
    expect(flat).toHaveLength(2);
    for (const f of flat) expectRoof(outerWire(f) as RoofWire, hipVolume(10, 20));
    const sides = [
      makeLine([0, 0, 0], [10, 0, 0]),
      makeLine([10, 10, 0], [10, 0, 0]),
      makeLine([10, 10, 0], [0, 10, 0]),
      makeLine([0, 10, 0], [0, 0, 0]),
    ];
    expectRoof(unwrap(wire(sides)) as RoofWire, hipVolume(10, 10));
    expect(roof(unwrap(wire(sides.slice(1))) as RoofWire).ok).toBe(false);
  });

  it('creates a roof from a rectangular wire', () => {
    const face = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const w = outerWire(face) as RoofWire;
    const result = roof(w);
    if (!result.ok) console.error('ROOF ERROR:', result.error);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const vol = unwrap(measureVolume(result.value));
    expect(vol).toBeGreaterThan(0);
  });

  it('respects angle option', () => {
    const face = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const w = outerWire(face) as RoofWire;
    const r1 = roof(w, { angle: 30 });
    const r2 = roof(w, { angle: 60 });
    if (!r1.ok) console.error('R1 ERROR:', r1.error);
    if (!r2.ok) console.error('R2 ERROR:', r2.error);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;
    expect(unwrap(measureVolume(r2.value))).toBeGreaterThan(unwrap(measureVolume(r1.value)));
  });

  it('returns error for wire with fewer than 3 edges', () => {
    const e1 = makeLine([0, 0, 0], [10, 0, 0]);
    const e2 = makeLine([10, 0, 0], [0, 0, 0]);
    const w = unwrap(wire([e1, e2])) as RoofWire;
    const result = roof(w);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('at least 3 edges');
    }
  });

  it('creates a roof from a triangular wire', () => {
    const face = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [5, 8, 0],
      ])
    );
    const w = outerWire(face) as RoofWire;
    const result = roof(w);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const vol = unwrap(measureVolume(result.value));
    expect(vol).toBeGreaterThan(0);
  });

  it('creates a roof from a pentagonal wire', () => {
    const face = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [12, 8, 0],
        [5, 12, 0],
        [-2, 8, 0],
      ])
    );
    const w = outerWire(face) as RoofWire;
    const result = roof(w);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const vol = unwrap(measureVolume(result.value));
    expect(vol).toBeGreaterThan(0);
  });
});
