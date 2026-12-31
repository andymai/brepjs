import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite, skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  box,
  bsplineApprox,
  circle,
  cut,
  cylinder,
  ellipsoid,
  getBounds,
  intersect,
  rotate,
  sphere,
  translate,
  vertex,
  hull,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  isSolid,
  isValid,
  measureVolume,
  getKernel,
  createSolid,
} from '@/index.js';
import type { Shape3D } from '@/core/shapeTypes.js';
import type { Vec3 } from '@/core/types.js';

describe.skipIf(shouldSkipSuite('hullFns'))('OCCT-specific: hullFns', () => {
  beforeAll(async () => {
    await initKernel();
  }, 30000);

  describe('hull', () => {
    it('returns error for empty array', () => {
      const result = hull([]);
      expect(isErr(result)).toBe(true);
      const error = unwrapErr(result);
      expect(error.message).toContain('at least one shape');
    });

    it('hull of a single box returns a solid with approximately same volume', () => {
      const b = box(10, 10, 10);
      const result = hull([b]);
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      expect(isSolid(solid)).toBe(true);
      const vol = unwrap(measureVolume(solid));
      expect(vol).toBeCloseTo(1000, 0);
    });

    it('hull of two separated boxes has volume greater than sum', () => {
      const b1 = box(10, 10, 10);
      const b2 = translate(box(10, 10, 10), [20, 0, 0]) as Shape3D;
      const result = hull([b1, b2]);
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      expect(isSolid(solid)).toBe(true);
      const vol = unwrap(measureVolume(solid));
      expect(vol).toBeGreaterThan(2000);
    });

    it('hull of a sphere has approximately correct volume', () => {
      const r = 10;
      const s = sphere(r);
      const result = hull([s]);
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      const vol = unwrap(measureVolume(solid));
      const expected = (4 / 3) * Math.PI * r ** 3;
      // Mesh-based hull is an approximation, allow 15% tolerance
      expect(vol).toBeGreaterThan(expected * 0.85);
      expect(vol).toBeLessThan(expected * 1.15);
    });

    it('hull of scattered translated small boxes forms convex envelope', () => {
      const boxes = [
        box(1, 1, 1),
        translate(box(1, 1, 1), [50, 0, 0]) as Shape3D,
        translate(box(1, 1, 1), [0, 50, 0]) as Shape3D,
        translate(box(1, 1, 1), [0, 0, 50]) as Shape3D,
      ];
      const result = hull(boxes);
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      expect(isSolid(solid)).toBe(true);
      const vol = unwrap(measureVolume(solid));
      // Should form a roughly tetrahedral shape — volume well above sum of small boxes (4)
      expect(vol).toBeGreaterThan(1000);
    });

    it('returns error when array contains a null shape', () => {
      const oc = getKernel().oc;
      const nullShape = createSolid(new oc.TopoDS_Solid()) as Shape3D;
      const result = hull([nullShape]);
      expect(isErr(result)).toBe(true);
    });

    it('respects custom tolerance option', () => {
      const b = box(10, 10, 10);
      const result = hull([b], { tolerance: 0.01 });
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      expect(isSolid(solid)).toBe(true);
      const vol = unwrap(measureVolume(solid));
      expect(vol).toBeCloseTo(1000, 0);
    });

    it('goes through the exact corners of a box', () => {
      const plate = box(27, 25.533, 1, { at: [-13, 6, 7] });
      const solid = unwrap(hull([plate]));
      const volume = 27 * 25.533;

      expect(unwrap(measureVolume(solid))).toBeCloseTo(volume, 6);
      expect(unwrap(measureVolume(unwrap(intersect(plate, solid))))).toBeCloseTo(volume, 6);
      expect(unwrap(measureVolume(unwrap(cut(plate, solid))))).toBeCloseTo(0, 6);
    });

    it.each([11, 37, 73])('is exact for a box that is turned by %s degrees', (angle) => {
      const turned = rotate(box(7.3, 3.1, 12.7), angle, { axis: [1, 2, 3] });
      const solid = unwrap(hull([turned]));

      expect(isValid(solid)).toBe(true);
      expect(unwrap(measureVolume(solid))).toBeCloseTo(7.3 * 3.1 * 12.7, 6);
    });

    it('keeps a side that is thinner than the tolerance', (ctx) => {
      skipIfDiverges(ctx, 'hullFns.thinSide');
      const solid = unwrap(hull([box(10, 10, 0.05)], { tolerance: 0.1 }));

      expect(unwrap(measureVolume(solid))).toBeCloseTo(5, 6);
    });

    it('comes nearer to a curved solid when the tolerance is smaller', () => {
      const ball = (4 / 3) * Math.PI * 5 ** 3;
      const volumeAt = (tolerance: number) =>
        unwrap(measureVolume(unwrap(hull([sphere(5)], { tolerance }))));

      const [coarse, normal, fine] = [volumeAt(1), volumeAt(0.1), volumeAt(0.02)];
      expect(coarse).toBeLessThan(normal);
      expect(normal).toBeLessThan(fine);
      expect(fine).toBeLessThan(ball);
      expect(fine).toBeGreaterThan(ball * 0.99);
    });

    it.each([
      ['a cylinder', () => cylinder(5, 10), Math.PI * 5 ** 2 * 10],
      ['an ellipsoid', () => ellipsoid(3, 9, 8), (4 / 3) * Math.PI * 3 * 9 * 8],
    ])('stays inside %s, and near to it', (_name, make, volume) => {
      const solid = unwrap(hull([make()]));

      expect(isValid(solid)).toBe(true);
      const measured = unwrap(measureVolume(solid));
      expect(measured).toBeLessThan(volume);
      expect(measured).toBeGreaterThan(volume * 0.98);
    });

    it('takes edges and vertices', (ctx) => {
      skipIfDiverges(ctx, 'hullFns.edges');
      const cone = unwrap(hull([circle(5), vertex([0, 0, 10])]));

      expect(isValid(cone)).toBe(true);
      const volume = (Math.PI * 5 ** 2 * 10) / 3;
      expect(unwrap(measureVolume(cone))).toBeLessThan(volume);
      expect(unwrap(measureVolume(cone))).toBeGreaterThan(volume * 0.98);
    });

    it('follows each wave of a spline', (ctx) => {
      skipIfDiverges(ctx, 'hullFns.edges');
      const waves = Array.from({ length: 257 }, (_, i): Vec3 => {
        return [(i / 256) * 40, Math.sin((i / 256) * 16 * Math.PI), 0];
      });
      const spline = unwrap(bsplineApprox(waves, { tolerance: 1e-4 }));
      const solid = unwrap(hull([spline, vertex([20, 0, 10]), vertex([20, 0, -10])]));

      const { yMin, yMax } = getBounds(solid);
      expect(yMin).toBeCloseTo(-1, 1);
      expect(yMax).toBeCloseTo(1, 1);
    });

    it('finishes with a very small tolerance', () => {
      const ball = (4 / 3) * Math.PI * 5 ** 3;
      const volume = unwrap(measureVolume(unwrap(hull([sphere(5)], { tolerance: 1e-8 }))));

      expect(volume).toBeLessThan(ball);
      expect(volume).toBeGreaterThan(ball * 0.997);
    });

    it('hull of mixed shape types (box and sphere)', () => {
      const b = box(5, 5, 5);
      const s = sphere(3);
      const result = hull([b, s]);
      expect(isOk(result)).toBe(true);
      const solid = unwrap(result);
      expect(isSolid(solid)).toBe(true);
      const vol = unwrap(measureVolume(solid));
      // Hull should be at least as large as the box
      expect(vol).toBeGreaterThanOrEqual(125);
    });
  });
});
