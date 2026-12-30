import { type Vec3, box, getKernel } from 'brepjs';
import { describe, expect, it, vi } from 'vitest';
import {
  type AnalyticOptions,
  type AnalyticSurface,
  type Segmentation,
  arrange,
  buildAnalytic,
} from '../src/analyticFns.js';
import { fail } from '../src/fallbackFns.js';
import { buildFreeform } from '../src/freeformFns.js';
import { cutCavities } from '../src/solidFns.js';

/** A 10 mm cube's six faces, and the distance from a point to its surface. */
const SIZE = 10;
const faces: { surface: AnalyticSurface; bounds: readonly [Vec3, Vec3] }[] = [0, 1, 2].flatMap(
  (axis) =>
    [0, SIZE].map((at) => {
      const n: Vec3 = [0, 0, 0];
      n[axis] = at === 0 ? -1 : 1;
      const lo: Vec3 = [0, 0, 0];
      const hi: Vec3 = [SIZE, SIZE, SIZE];
      lo[axis] = at;
      hi[axis] = at;
      return { surface: { kind: 'plane', n, d: at === 0 ? 0 : SIZE }, bounds: [lo, hi] as const };
    })
);

function nearestFace(p: Vec3): [number, number] {
  const h = SIZE / 2;
  const q = p.map((x) => Math.abs(x - h) - h);
  const outside = Math.hypot(...q.map((x) => Math.max(x, 0)));
  const dist = outside > 0 ? outside : -Math.max(...q);
  let best = 0;
  for (let i = 1; i < faces.length; i++) {
    const s = faces[i]?.surface;
    const b = faces[best]?.surface;
    if (s?.kind !== 'plane' || b?.kind !== 'plane') continue;
    const di = Math.abs(s.n[0] * p[0] + s.n[1] * p[1] + s.n[2] * p[2] - s.d);
    const db = Math.abs(b.n[0] * p[0] + b.n[1] * p[1] + b.n[2] * p[2] - b.d);
    if (di < db) best = i;
  }
  return [best, dist];
}

/** The cube's mesh, plus a second closed body the fitted surfaces don't reach. */
function twoBodies(): Segmentation {
  return {
    surfaces: faces.map((f) => f.surface),
    bounds: faces.map((f) => f.bounds),
    tolerance: 1e-6,
    unfitTriangles: 0,
    unfitArea: 0,
    nearest: (pts) => {
      const out = new Float64Array((pts.length / 3) * 2);
      for (let i = 0; i < pts.length / 3; i++) {
        const [id, d] = nearestFace([pts[3 * i] ?? 0, pts[3 * i + 1] ?? 0, pts[3 * i + 2] ?? 0]);
        out[2 * i] = id;
        out[2 * i + 1] = d;
      }
      return out;
    },
    bodiesOf: (pts) => new Float64Array(pts.length / 3),
    bodyParent: Int32Array.from([-1, -1]),
    bodyClosed: Uint8Array.from([1, 1]),
    deviation: () => {
      throw new Error('a body without pieces must fail before the distance check');
    },
  };
}

describe('buildAnalytic', () => {
  it('falls back when a mesh body gets no pieces', () => {
    const res = buildAnalytic(twoBodies(), {
      coverage: 1e-3,
      maxDeviation: 1e-2,
      triangulation: 0.1,
      maxUnfitArea: 0,
    });
    expect(res).toEqual(fail('body-not-covered', 'no arrangement piece covers body 1'));
  });
});

describe('fallback categories', () => {
  const options: AnalyticOptions = {
    coverage: 1e-3,
    maxDeviation: 1e-2,
    triangulation: 0.1,
    maxUnfitArea: 0,
  };
  const deviates = (max: number) => () => JSON.stringify({ max, reverseMax: 0 });
  /** The cube's mesh as its only body, which rebuilds exactly. */
  const cube: Segmentation = {
    ...twoBodies(),
    bodyParent: Int32Array.from([-1]),
    bodyClosed: Uint8Array.from([1]),
    deviation: deviates(0),
  };
  const ball: AnalyticSurface = { kind: 'sphere', c: [0, 0, 0], r: 1 };
  const chart = { body: 0, sides: [], poles: [], fitError: 0 };
  const freeform = { runTolerance: 0.1, maxDeviation: 1, triangulation: 0.1 };

  it('rebuilds the cube that the cases below break', () => {
    const res = buildAnalytic(cube, options);
    expect(res.ok).toBe(true);
    if (res.ok) res.value.shape[Symbol.dispose]();
  });

  it.each<[string, Partial<Segmentation>, Partial<AnalyticOptions>]>([
    ['no-surface-fit', { surfaces: [] }, {}],
    ['no-surface-fit', { unfitTriangles: 3, unfitArea: 0.1 }, {}],
    ['freeform-part', { surfaces: [ball] }, { maxClosedPatches: 0 }],
    ['body-not-covered', { nearest: (pts) => new Float64Array((pts.length / 3) * 2).fill(-1) }, {}],
    ['open-body', { bodyClosed: Uint8Array.from([0]) }, {}],
    ['faces-do-not-close', {}, { skip: new Set([0]) }],
    ['invalid-solid', {}, { finish: () => ({ ok: false, reason: 'no fillet' }) }],
    ['too-far-from-mesh', { deviation: deviates(5) }, {}],
  ])('says %s', (category, seg, opts) => {
    expect(buildAnalytic({ ...cube, ...seg }, { ...options, ...opts })).toMatchObject({ category });
  });

  it('says why the pieces around the surfaces failed', () => {
    const owned: { [Symbol.dispose](): void }[] = [];
    const arranged = arrange(cube, options, owned, () => ({ ok: false, reason: 'no cut' }));
    for (const o of owned) o[Symbol.dispose]();
    expect(arranged).toMatchObject({ category: 'arrangement-failed' });

    vi.spyOn(getKernel(), 'solidFromShell').mockImplementation(() => {
      throw new Error('no solid');
    });
    const closed = buildAnalytic(cube, options);
    vi.restoreAllMocks();
    expect(closed).toMatchObject({ category: 'invalid-solid' });

    using cavity = box(1, 1, 1);
    const cut = cutCavities(new Map([[1, cavity]]), Int32Array.from([-1, 0]), []);
    expect(cut).toMatchObject({ category: 'cavity-not-cut' });

    const none = buildFreeform({ runs: [], charts: [] }, cube, freeform);
    expect(none).toMatchObject({ category: 'no-smooth-charts' });
    const untrimmed = buildFreeform({ runs: [], charts: [chart] }, cube, freeform);
    expect(untrimmed).toMatchObject({ category: 'chart-not-trimmed' });
  });
});
