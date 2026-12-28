// @vitest-environment node
/**
 * The caller loads manifold-3d 3 or 4. The first group runs on the installed version 4.
 * The second group runs on small stand-ins for both versions.
 */
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  cut,
  cylinder,
  fillet,
  fuse,
  getFaces,
  getKernel,
  isValid,
  mesh,
  offset,
  torus,
  translate,
  unwrap,
  withKernel,
  withQuality,
} from '@/index.js';
import type { QualityLevel, Shape3D, ValidSolid } from '@/index.js';
import { meshWithFaces } from '@/kernel/manifold/coplanarFaces.js';
import { withOwnId, withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';
import { isWellFormed } from '@/kernel/manifold/repairOps.js';

describe('manifold-3d 4', () => {
  beforeAll(async () => {
    await initKernel('manifold');
  }, 60_000);

  const faceCount = (build: () => Shape3D): number =>
    withKernel('manifold', () => {
      using shape = build();
      return getFaces(shape).length;
    });

  it.each([
    { name: 'a pocket', at: [10, 10, 5], faces: 11 },
    { name: 'a slot that divides the top', at: [10, -5, 5], faces: 10 },
  ] as const)('finds each planar face of a box with $name', ({ at, faces }) => {
    expect(
      faceCount(() => {
        using blank = box(40, 30, 10);
        using tool = box(20, at[1] < 0 ? 40 : 10, 10);
        using placed = translate(tool, at);
        return unwrap(cut(blank, placed));
      })
    ).toBe(faces);
  });

  it.each([
    { name: 'apart', x: 20, faces: 12 },
    { name: 'with flush sides', x: 10, faces: 10 },
  ])('keeps the faces of two fused boxes $name separate', ({ x, faces }) => {
    expect(
      faceCount(() => {
        using a = box(10, 10, 10);
        using b = translate(a, [x, 0, 0]);
        using c = box(10, 10, 10);
        using d = translate(c, [0, 0, 0]);
        return unwrap(fuse(d, b));
      })
    ).toBe(faces);
  });

  it.each<{ name: string; build: (blank: ValidSolid) => Shape3D }>([
    { name: 'a box', build: () => box(10, 10, 10) },
    { name: 'an offset box', build: (blank) => unwrap(offset(blank, 1)) },
    { name: 'a box with fillets', build: (blank) => unwrap(fillet(blank, 1)) },
  ])('gives each input of a fuse its own face group when the input is $name', ({ build }) => {
    withKernel('manifold', () => {
      using blank = box(10, 10, 10);
      using a = build(blank);
      using b = build(blank);
      using moved = translate(b, [5, 5, 5]);
      using fused = unwrap(fuse(a, moved));
      const ids = mesh(fused, { cache: false }).faceGroups.map((group) => group.faceId);
      expect(new Set(ids).size).toBe(2);
    });
  });

  it.each([
    { name: 'cylinder', build: () => cylinder(5, 10) },
    { name: 'torus', build: () => torus(10, 5) },
  ])('applies the quality level to a $name', ({ build }) => {
    withKernel('manifold', () => {
      const triangles = (level: QualityLevel): number =>
        withQuality(level, () => {
          using shape = build();
          return mesh(shape, { cache: false }).triangles.length;
        });
      expect(triangles('fine')).toBeGreaterThan(triangles('draft'));
    });
  });

  it('runs a boolean on two meshes', () => {
    withKernel('manifold', () => {
      const kernel = getKernel();
      const options = { tolerance: 0.1, angularTolerance: 0.5, skipNormals: true };
      const arrays = (shape: Shape3D): [number[], number[]] => {
        const { vertices, triangles } = kernel.mesh(shape.wrapped, options);
        return [Array.from(vertices), Array.from(triangles)];
      };
      using a = box(10, 10, 10);
      using b = translate(a, [20, 0, 0]);
      const result = kernel.meshBoolean(...arrays(a), ...arrays(b), 'fuse', 1e-6);
      expect(result.triangles.length / 3).toBe(24);
    });
  });

  it('reports a solid with an error as not valid, and does not throw', () => {
    withKernel('manifold', () => {
      using good = box(1, 1, 1);
      using bad = translate(good, [Number.NaN, 0, 0]);
      expect(isValid(bad)).toBe(false);
      const report = getKernel().checkBoolean(good.wrapped, bad.wrapped, 'fuse');
      expect(report.issues.map((issue) => issue.operand)).toEqual(['tool']);
    });
  });
});

describe('differences between manifold-3d 3 and 4', () => {
  const stubSolid = (methods: object = {}) => ({ delete: vi.fn(), ...methods });

  function version4Module() {
    const sphere = vi.fn((_radius: number, _quality: unknown) => {
      return stubSolid({ getMesh64: vi.fn(), asOriginal: () => stubSolid() });
    });
    const segmentsFor = (_radius: number, quality: { minAngle?: number }) =>
      360 / (quality.minAngle ?? 10);
    return { segmentsFor, Manifold: Object.assign(vi.fn(), { sphere }) };
  }

  it('uses a version 3 module and its solids as they are', () => {
    const module = { getCircularSegments: () => 36 };
    const solid = stubSolid({ getMesh: () => ({ faceID: new Uint32Array([7]) }) });
    expect(withVersion3Functions(module)).toBe(module);
    expect(withOwnId(solid)).toBe(solid);
    expect(meshWithFaces(solid).faceID).toEqual(new Uint32Array([7]));
    expect(solid.delete).not.toHaveBeenCalled();
  });

  it('keeps one quality for each version 4 module', () => {
    const module = version4Module();
    const first = withVersion3Functions(module);
    const second = withVersion3Functions(version4Module());
    first.setMinCircularAngle(30);
    expect(first.getCircularSegments(5)).toBe(12);
    expect(second.getCircularSegments(5)).toBe(36);

    first.Manifold.sphere(5, 0);
    first.Manifold.sphere(5, 16);
    expect(module.Manifold.sphere.mock.calls).toEqual([
      [5, { minAngle: 30 }],
      [5, 16],
    ]);
  });

  it('does not wrap a module two times', () => {
    const wrapped = withVersion3Functions(version4Module());
    expect(withVersion3Functions(wrapped)).toBe(wrapped);
  });

  it('cleans up a version 4 mesh import, and frees the solids in between', () => {
    const tracked = stubSolid();
    const cleaned = stubSolid({ getMesh64: vi.fn(), asOriginal: () => tracked });
    const imported = stubSolid({ removeDegenerates: () => cleaned });
    const { Manifold } = withVersion3Functions({
      Manifold: function Manifold() {
        return imported;
      },
    });
    expect(new Manifold({})).toBe(tracked);
    expect(imported.delete).toHaveBeenCalledOnce();
    expect(cleaned.delete).toHaveBeenCalledOnce();
    expect(tracked.delete).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'an enum object without an error', status: { value: 0 }, empty: false, valid: true },
    { name: 'an enum object with an error', status: { value: 1 }, empty: true, valid: false },
    { name: 'a name without an error', status: 'NoError', empty: false, valid: true },
    { name: 'a name with an error', status: 'NotManifold', empty: true, valid: false },
  ])('reads $name as the status of a version 3 solid', ({ status, empty, valid }) => {
    const manifold = { status: () => status, isEmpty: () => empty };
    expect(isWellFormed({ manifold })).toBe(valid);
  });
});
