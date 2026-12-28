/**
 * Kernel divergence coverage: volumes of a rim fillet and of a revolved profile.
 * Each test runs on the B-rep kernels (occt-wasm, occt, brepkit) and holds them
 * to the same reference. The divergence registry has one entry for each pair of
 * tests, and skips both on manifold, because one of the two is outside the
 * tolerance there (see tests/helpers/kernelDivergences.ts).
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  cylinder,
  torus,
  sketchCircle,
  sketchRectangle,
  castShape,
  fillet,
  revolve,
  measureVolume,
  unwrap,
  isOk,
} from '@/index.js';
import type { Face } from '@/core/shapeTypes.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('kernel divergence coverage', () => {
  // -------------------------------------------------------------------------
  // fillet on a cylinder's circular edge
  //
  // A constant-radius fillet on the circular rim(s) of a cylinder must remove
  // only a thin band of material. The volumes on occt-wasm, occt and brepkit
  // agree to 9 digits. The ±0.1% band catches a fillet that collapses the solid
  // (andymai/brepkit#967: 37% of the volume or more). manifold is skipped: its
  // fillet of 2 is outside the band (6164.80), and its fillet of 0.5 is inside.
  // -------------------------------------------------------------------------
  describe('filletCylindricalEdge', () => {
    it('a small fillet on a cylinder rim removes almost no material', (ctx) => {
      skipIfDiverges(ctx, 'modifierFns.filletCylindricalEdge');
      const cyl = cylinder(10, 20);
      const raw = unwrap(measureVolume(cyl)); // π·100·20 ≈ 6283.185
      const result = fillet(cyl, 0.5);
      expect(isOk(result)).toBe(true);
      const vol = unwrap(measureVolume(unwrap(result)));
      // occt-wasm, occt and brepkit: 6276.519 (removes < 0.2%).
      expect(vol).toBeGreaterThan(6276.519 * 0.999);
      expect(vol).toBeLessThan(6276.519 * 1.001);
      // Sanity: a rim round can never remove a meaningful fraction of the solid.
      expect(vol).toBeGreaterThan(raw * 0.99);
    });

    it('fillet r=2 on cylinder rims matches the analytic-grade reference', (ctx) => {
      skipIfDiverges(ctx, 'modifierFns.filletCylindricalEdge');
      const cyl = cylinder(10, 20);
      const result = fillet(cyl, 2);
      expect(isOk(result)).toBe(true);
      const vol = unwrap(measureVolume(unwrap(result)));
      // occt-wasm, occt and brepkit: 6180.134 (removes ~1.6%).
      expect(vol).toBeGreaterThan(6180.134 * 0.999);
      expect(vol).toBeLessThan(6180.134 * 1.001);
    });
  });

  // -------------------------------------------------------------------------
  // revolve of an off-axis profile
  //
  // Revolving a circle 360° around an offset axis yields a torus. occt-wasm, occt
  // and brepkit match the analytic 2π²Rr² to 9 digits. A revolved surface that is
  // an inscribed polygon loses about 2% of the volume (andymai/brepkit#968), so
  // the torus test fails on it. manifold is skipped: its torus is 0.04 below the
  // analytic volume, and the tolerance of that test is 0.005. Its washer is 0.009
  // below, and the tolerance of that test is 0.05.
  // -------------------------------------------------------------------------
  describe('revolveCircularProfile', () => {
    it('revolving a circle 360° produces a torus of the analytic volume', (ctx) => {
      skipIfDiverges(ctx, 'extrudeFns.revolveCircularProfile');
      const circle = sketchCircle(2, { origin: [10, 0] });
      const face = castShape(circle.face().wrapped) as Face;
      const result = revolve(face as never, {
        at: [0, 0, 0],
        axis: [0, 1, 0],
        angle: 2 * Math.PI,
      });
      expect(isOk(result)).toBe(true);
      const vol = unwrap(measureVolume(unwrap(result)));
      const analytic = 2 * Math.PI * Math.PI * 10 * 4; // 2π²·R·r², R=10 r=2

      // The torus primitive is exact on each kernel that runs this test. If only
      // the revolved volume is wrong, the fault is in the revolve sweep.
      expect(unwrap(measureVolume(torus(10, 2)))).toBeCloseTo(analytic, 2);

      // occt-wasm, occt and brepkit: 789.5684 (== analytic).
      expect(vol).toBeCloseTo(analytic, 2);
    });

    it('a revolved annular washer matches the analytic volume', (ctx) => {
      skipIfDiverges(ctx, 'extrudeFns.revolveCircularProfile');
      // rect x∈[5,7], y∈[−2.5,2.5], revolve around Y → washer R_out 7, R_in 5, h 5
      const rect = sketchRectangle(2, 5, { origin: [6, 0] });
      const face = castShape(rect.face().wrapped) as Face;
      const result = revolve(face as never, {
        at: [0, 0, 0],
        axis: [0, 1, 0],
        angle: 2 * Math.PI,
      });
      expect(isOk(result)).toBe(true);
      const vol = unwrap(measureVolume(unwrap(result)));
      const analytic = Math.PI * (49 - 25) * 5; // 376.991
      // occt-wasm, occt and brepkit: 376.991 (== analytic).
      expect(vol).toBeCloseTo(analytic, 1);
    });
  });
});
