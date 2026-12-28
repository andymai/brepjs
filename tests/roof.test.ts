import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { outerWire, measureVolume, roof, isValid, getFaces, extrude, fuse } from '@/index.js';
import { measureArea } from '@/measurement/measureFns.js';
import type { ClosedWire, Dimension } from '@/core/shapeTypes.js';
import type { PlanarWire } from '@/core/validityTypes.js';
import { unwrap } from '@/core/result.js';
import { makeLine } from '@/topology/curveBuilders.js';
import { box, face, polygon, wire } from '@/topology/primitiveFns.js';

type RoofWire = ClosedWire<Dimension> & PlanarWire<Dimension>;
type Corners = Array<[number, number]>;

const corners = (text: string): Corners =>
  text.split(' ').map((pair) => pair.split(',').map(Number) as [number, number]);

/** The volume of a hip roof of 45 degrees on a rectangle, with w <= d. */
const hipVolume = (w: number, d: number): number => (w * w * (3 * d - w)) / 12;

const PENTAGON = [0, 0.4, 0.8, 1.2, 1.6].map((turn): [number, number] => [
  10 * Math.cos(turn * Math.PI),
  10 * Math.sin(turn * Math.PI),
]);
const ROUNDED_RECTANGLE = '0,0 19696.16,3472.96 17959.67,13321.04 -1736.48,9848.08';
const ROUNDED_CROSS =
  '-0.161,2.996 -0.375,6.99 -3.371,6.829 -3.531,9.825 -7.526,9.611 -7.365,6.615 -10.361,6.454 -10.146,2.46 -7.151,2.621 -6.99,-0.375 -2.996,-0.161 -3.156,2.835';
const ROUNDED_PLUS =
  '-288.4260706,-82.5251586 -672.9941647,-192.5587033 -590.4690062,-480.9847739 -878.8950768,-563.5099325 -768.861532,-948.0780266 -480.4354614,-865.552868 -397.9103029,-1153.9789387 -13.3422087,-1043.9453939 -95.8673673,-755.5193233 192.5587033,-672.9941647 82.5251586,-288.4260706 -205.900912,-370.9512292';
const ROUNDED_L =
  '0,0 982.982453,688.291724 753.551879,1015.952541 98.230243,557.091392 -360.630906,1212.413028 -688.291724,982.982453';
const GEAR =
  '-30.423787,-499.073535 59.863915,-362.839457 189.129006,-462.850104 211.365664,-300.933075 371.22248,-334.953534 321.003851,-179.423207 479.79079,-140.715309 367.063288,-22.376373 493.330649,81.39331 340.42134,139.102377 409.160323,287.380985 246.35477,273.030195 243.950777,436.449331 103.494616,352.881034 30.423787,499.073535 -59.863915,362.839457 -189.129006,462.850104 -211.365664,300.933075 -371.22248,334.953534 -321.003851,179.423207 -479.79079,140.715309 -367.063288,22.376373 -493.330649,-81.39331 -340.42134,-139.102377 -409.160323,-287.380985 -246.35477,-273.030195 -243.950777,-436.449331 -103.494616,-352.881034';

/** Each footprint with the volume of its roof at 45 degrees. */
const footprints: Array<[string, Corners, number]> = [
  ['square', corners('0,0 10,0 10,10 0,10'), hipVolume(10, 10)],
  ['wide rectangle', corners('0,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  ['deep rectangle', corners('0,0 12,0 12,14 0,14'), hipVolume(12, 14)],
  ['rectangle with a point on a side', corners('0,0 8,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  // A pyramid: a third of the area times the inner radius.
  ['pentagon', PENTAGON, (2500 / 3) * Math.sin(0.4 * Math.PI) * Math.cos(0.2 * Math.PI)],
  // The roof of the triangle 0,0 16,0 0,12 has the volume 96 * 4 / 3. The cut at its right corner
  // has the leg 2 - (2 - sqrt(2)) * h at the height h, so it removes 8 / (6 * (2 - sqrt(2))).
  ['quadrilateral', corners('2,0 16,0 0,12 0,2'), 128 - 8 / (6 * (2 - Math.SQRT2))],
  // Two hip roofs, each on an arm of 12 x 4. Their common part is the pyramid on a square of 4 x 4.
  ['L shape', corners('0,0 12,0 12,4 4,4 4,12 0,12'), 2 * hipVolume(4, 12) - hipVolume(4, 4)],
  // The notch splits the wavefront at 8,2. Each half is the triangle 0,0 14,0 0,10.5 (73.5 * 3.5 / 3)
  // without its tip at x > 8. The section at x is 2 * Y * Y / 9, with Y = (42 - 3 * x) / 4.
  ['notched rectangle', corners('0,0 16,0 16,10.5 8,4.5 0,10.5'), 2 * ((73.5 * 3.5) / 3 - 9)],
  // Turned and then rounded, so no two edges are quite parallel and some nodes are very near.
  ['rounded rectangle', corners(ROUNDED_RECTANGLE), hipVolume(1e4, 2e4)],
  ['rounded cross', corners(ROUNDED_CROSS), 2 * hipVolume(4, 10) - hipVolume(4, 4)],
  ['rounded plus', corners(ROUNDED_PLUS), 1e6 * (2 * hipVolume(4, 10) - hipVolume(4, 4))],
  ['rounded L shape', corners(ROUNDED_L), 1e6 * (2 * hipVolume(4, 12) - hipVolume(4, 4))],
];

const roofWire = (footprint: Corners): RoofWire =>
  outerWire(unwrap(polygon(footprint.map(([x, y]) => [x, y, 0])))) as RoofWire;

/** Compares the roof, alone and on a base, with the volume that a slope of 45 degrees gives. */
function expectRoof(w: RoofWire, volume: number, digits = 9): void {
  const base = unwrap(extrude(unwrap(face(w as ClosedWire & PlanarWire)), [0, 0, -1]));
  const baseVolume = unwrap(measureVolume(base));
  for (const angle of [30, 45]) {
    const solid = unwrap(roof(w, { angle }));
    const joined = unwrap(measureVolume(unwrap(fuse(solid, base)))) - baseVolume;
    for (const measured of [unwrap(measureVolume(solid)), joined]) {
      expect(measured / Math.tan((angle * Math.PI) / 180) / volume).toBeCloseTo(1, digits);
    }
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

  it('returns an error or the correct area where the kernel turns a face inside out', () => {
    const result = roof(roofWire(corners(GEAR)));
    const area = result.ok ? unwrap(measureArea(result.value)).toFixed(3) : result.error.code;
    expect(['ROOF_FAILED', '1382900.757']).toContain(area);
  });

  it('reads the corners of a wire with reversed edges', () => {
    const wires = getFaces(box(20, 10, 20)).map((f) => outerWire(f) as RoofWire);
    const flat = wires.filter((w) => roof(w).ok);
    expect(flat).toHaveLength(2);
    for (const w of flat) expectRoof(w, hipVolume(10, 20));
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
