import { afterEach, describe, expect, it, beforeAll } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import * as brepjs from '@/index.js';
import { type Vec3, extrude, face, getFaces, measureArea, measureVolume } from '@/index.js';
import type { ClosedWire, Dimension } from '@/core/shapeTypes.js';
import type { PlanarWire } from '@/core/validityTypes.js';
import { unwrap, unwrapErr } from '@/core/result.js';

type RoofWire = ClosedWire<Dimension> & PlanarWire<Dimension>;

/** Disposes the shapes of a test after it. The functions below register each shape that they make. */
const scope = new brepjs.DisposalScope();
afterEach(scope[Symbol.dispose].bind(scope));
const own = <T extends brepjs.AnyShape<Dimension>>(shape: T): T => scope.register(shape);
const outerWire = (f: brepjs.Face) => own(brepjs.outerWire(f));
const polygon = (points: Vec3[]) => brepjs.map(brepjs.polygon(points), own);
const wire = (edges: brepjs.Edge[]) => brepjs.map(brepjs.wire(edges), own);
const makeLine = (from: Vec3, to: Vec3) => own(brepjs.line(from, to));
const roof = (...args: Parameters<typeof brepjs.roof>) => brepjs.map(brepjs.roof(...args), own);

const corners = (text: string) => text.split(' ').map((pair) => JSON.parse(`[${pair},0]`) as Vec3);
/** The volume of a hip roof of 45 degrees on a rectangle, with w <= d. */
const hipVolume = (w: number, d: number): number => (w * w * (3 * d - w)) / 12;

const [PENTAGON, RECTANGLE, CROSS, PLUS, LARGE_L, SMALL_L, GEAR, GEAR_ON_BLOCK] = [
  '10,0 3.0901699437494745,9.510565162951535 -8.090169943749473,5.877852522924733 -8.090169943749475,-5.87785252292473 3.0901699437494723,-9.510565162951536',
  '0,0 19696.16,3472.96 17959.67,13321.04 -1736.48,9848.08',
  '-0.161,2.996 -0.375,6.99 -3.371,6.829 -3.531,9.825 -7.526,9.611 -7.365,6.615 -10.361,6.454 -10.146,2.46 -7.151,2.621 -6.99,-0.375 -2.996,-0.161 -3.156,2.835',
  '-288.4260706,-82.5251586 -672.9941647,-192.5587033 -590.4690062,-480.9847739 -878.8950768,-563.5099325 -768.861532,-948.0780266 -480.4354614,-865.552868 -397.9103029,-1153.9789387 -13.3422087,-1043.9453939 -95.8673673,-755.5193233 192.5587033,-672.9941647 82.5251586,-288.4260706 -205.900912,-370.9512292',
  '0,0 982.982453,688.291724 753.551879,1015.952541 98.230243,557.091392 -360.630906,1212.413028 -688.291724,982.982453',
  '0,0 0.0078802,-0.0289465 0.0175291,-0.0263198 0.0122756,-0.0070221 0.0315733,-0.0017686 0.0289465,0.0078802',
  '-30.423787,-499.073535 59.863915,-362.839457 189.129006,-462.850104 211.365664,-300.933075 371.22248,-334.953534 321.003851,-179.423207 479.79079,-140.715309 367.063288,-22.376373 493.330649,81.39331 340.42134,139.102377 409.160323,287.380985 246.35477,273.030195 243.950777,436.449331 103.494616,352.881034 30.423787,499.073535 -59.863915,362.839457 -189.129006,462.850104 -211.365664,300.933075 -371.22248,334.953534 -321.003851,179.423207 -479.79079,140.715309 -367.063288,22.376373 -493.330649,-81.39331 -340.42134,-139.102377 -409.160323,-287.380985 -246.35477,-273.030195 -243.950777,-436.449331 -103.494616,-352.881034',
  '-0.803984,-4.934938 -0.5154184,-4.7271128 5.3287023593506975,-12.841683186047941 -55.458434136008854,-56.62063258117817 32.203377254251606,-178.33918837189728 153.9219330449707,-90.67737698163683 66.26012165471025,31.041178809082286 5.4729851593506975,-12.73777058604794 -0.37113560000000007,-4.6232002 -0.08257,-4.415375 0.618915,-4.961547 1.16473,-4.259784 1.991674,-4.5862 2.31767,-3.75909 3.203079,-3.839308 3.282846,-2.953858 4.15499,-2.781377 3.982066,-1.909321 4.770288,-1.498116 4.358682,-0.710102 4.999126,-0.093486 4.382184,0.546644 4.822964,1.318717 4.050667,1.759105 4.256075,2.624086 3.390989,2.829054 3.344383,3.716867 2.456594,3.66981 2.16175,4.508529 1.32318,4.213259 0.803984,4.934938 0.08257,4.415375 -0.618915,4.961547 -1.16473,4.259784 -1.991674,4.5862 -2.31767,3.75909 -3.203079,3.839308 -3.282846,2.953858 -4.15499,2.781377 -3.982066,1.909321 -4.770288,1.498116 -4.358682,0.710102 -4.999126,0.093486 -4.382184,-0.546644 -4.822964,-1.318717 -4.050667,-1.759105 -4.256075,-2.624086 -3.390989,-2.829054 -3.344383,-3.716867 -2.456594,-3.66981 -2.16175,-4.508529 -1.32318,-4.213259',
];

/** Each footprint with the volume of its roof at 45 degrees, and the slopes of the test. */
const footprints: Array<[string, Vec3[], number, number[]?]> = [
  ['square', corners('0,0 10,0 10,10 0,10'), hipVolume(10, 10)],
  ['wide rectangle', corners('0,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  ['deep rectangle', corners('0,0 12,0 12,14 0,14'), hipVolume(12, 14)],
  ['rectangle with a point on a side', corners('0,0 8,0 20,0 20,10 0,10'), hipVolume(10, 20)],
  // A pyramid: a third of the area times the inner radius.
  ['pentagon', corners(PENTAGON), (2500 / 3) * Math.sin(0.4 * Math.PI) * Math.cos(0.2 * Math.PI)],
  // The roof of the triangle 0,0 16,0 0,12 has the volume 96 * 4 / 3. The cut at its right corner
  // has the leg 2 - (2 - sqrt(2)) * h at the height h, so it removes 8 / (6 * (2 - sqrt(2))).
  ['quadrilateral', corners('2,0 16,0 0,12 0,2'), 128 - 8 / (6 * (2 - Math.SQRT2))],
  // Two hip roofs, each on an arm of 12 x 4. Their common part is the pyramid on a square of 4 x 4.
  ['L shape', corners('0,0 12,0 12,4 4,4 4,12 0,12'), 2 * hipVolume(4, 12) - hipVolume(4, 4)],
  // The notch splits the wavefront at 8,2. Each half is the triangle 0,0 14,0 0,10.5 (73.5 * 3.5 / 3)
  // without its tip at x > 8. The section at x is 2 * Y * Y / 9, with Y = (42 - 3 * x) / 4.
  ['notched rectangle', corners('0,0 16,0 16,10.5 8,4.5 0,10.5'), 2 * ((73.5 * 3.5) / 3 - 9)],
  // Turned and then rounded, so no two edges are quite parallel and some nodes are very near.
  ['rounded rectangle', corners(RECTANGLE), hipVolume(1e4, 2e4)],
  ['rounded cross', corners(CROSS), 2 * hipVolume(4, 10) - hipVolume(4, 4)],
  ['rounded plus', corners(PLUS), 1e6 * (2 * hipVolume(4, 10) - hipVolume(4, 4))],
  ['rounded L shape', corners(LARGE_L), 1e6 * (2 * hipVolume(4, 12) - hipVolume(4, 4))],
  ['rounded small L', corners(SMALL_L), 1e-6 * (2 * hipVolume(1, 3) - hipVolume(1, 1)), [85]],
];

const roofWire = (footprint: Vec3[]) => outerWire(unwrap(polygon(footprint))) as RoofWire;

/** Compares the roof, alone and on a base, with the volume that a slope of 45 degrees gives. */
function expectRoof(w: RoofWire, volume: number, digits = 9, angles = [30, 45]): void {
  const base = own(unwrap(extrude(own(unwrap(face(w as ClosedWire & PlanarWire))), [0, 0, -1])));
  const baseVolume = unwrap(measureVolume(base));
  for (const angle of angles) {
    const solid = unwrap(roof(w, { angle }));
    const joined = unwrap(measureVolume(own(unwrap(brepjs.fuse(solid, base))))) - baseVolume;
    for (const measured of [unwrap(measureVolume(solid)), joined]) {
      expect(measured / Math.tan((angle * Math.PI) / 180) / volume).toBeCloseTo(1, digits);
    }
    expect(brepjs.isValid(solid)).toBe(true);
  }
}

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('roof', () => {
  it.each(footprints)('has the correct volume: %s', (name, footprint, volume, angles) => {
    for (const points of [footprint, [...footprint].reverse()])
      expectRoof(roofWire(points), volume, name.startsWith('rounded') ? 4 : 9, angles);
  });

  it.each([GEAR, GEAR_ON_BLOCK])('returns an error or the correct area for gear %#', (text) => {
    const result = roof(roofWire(corners(text)));
    const area = result.ok ? unwrap(measureArea(result.value)).toFixed(3) : result.error.code;
    expect(['ROOF_FAILED', '1382900.757', '54491.000']).toContain(area);
  });

  it.each([60, 85])('returns for a round footprint of 0.03 with a slope of %s', (angle) => {
    const round = (value: number) => Math.round(value * 1e8) / 1e8;
    const footprint = Array.from({ length: 36 }, (_, i): Vec3 => {
      const turn = (i * Math.PI) / 18 - 1.1630486;
      return [round(0.015 * Math.cos(turn)), round(0.015 * Math.sin(turn)), 0];
    });
    const result = roof(roofWire(footprint), { angle });
    if (angle === 85 && currentKernel === 'brepkit') {
      expect(unwrapErr(result).code).toBe('ROOF_FAILED');
      return;
    }
    const area = 18 * 0.015 ** 2 * Math.sin(Math.PI / 18);
    const height = 0.015 * Math.cos(Math.PI / 36) * Math.tan((angle * Math.PI) / 180);
    expect(unwrap(measureVolume(unwrap(result))) / ((area * height) / 3)).toBeCloseTo(1, 4);
  });

  it('reads the corners of a wire with reversed edges', () => {
    const wires = getFaces(own(brepjs.box(20, 10, 20))).map((f) => outerWire(f) as RoofWire);
    const flat = wires.filter((w) => roof(w).ok);
    expect(flat).toHaveLength(2);
    for (const w of flat) expectRoof(w, hipVolume(10, 20));
    const side = (text: string) => makeLine(...(corners(text) as [Vec3, Vec3]));
    const sides = ['0,0 10,0', '10,10 10,0', '10,10 0,10', '0,10 0,0'].map(side);
    expectRoof(unwrap(wire(sides)) as RoofWire, hipVolume(10, 10));
    expect(roof(unwrap(wire(sides.slice(1))) as RoofWire).ok).toBe(false);
  });

  it('stands at the height of its wire', () => {
    const block = own(brepjs.box(10, 10, 20));
    const top = getFaces(block).find((f) => brepjs.faceCenter(f)[2] > 19);
    if (!top) throw new Error('expected a top face');
    const hat = unwrap(roof(outerWire(top) as RoofWire));
    const { zMin, zMax } = brepjs.getBounds(hat);
    expect(zMin).toBeCloseTo(20, 5);
    expect(zMax).toBeCloseTo(25, 5);
    const house = own(unwrap(brepjs.fuse(block, hat)));
    expect(unwrap(measureVolume(house))).toBeCloseTo(2000 + hipVolume(10, 10), 3);
  });

  it.each([
    ['a square', 10, 10],
    ['a long, thin strip', 1000, 0.01],
  ])('refuses a wire that is not horizontal: %s', (_name, length, width) => {
    const slope: Vec3[] = [
      [0, 0, 0],
      [length, 0, 0],
      [length, width, width],
      [0, width, width],
    ];
    const result = roof(outerWire(unwrap(polygon(slope))) as RoofWire);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('not horizontal');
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
