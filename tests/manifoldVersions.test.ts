// @vitest-environment node
// The first group runs on the installed version 4 of manifold-3d. The second group runs on
// small stand-ins for versions 3 and 4, because the caller of brepjs can load each of them.
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  cut,
  cylinder,
  extrude,
  faceFinder,
  fillet,
  fuse,
  getEdges,
  getFaces,
  getKernel,
  isValid,
  mesh,
  offset,
  polygon,
  shell,
  torus,
  translate,
  unwrap,
  validSolid,
  withKernel,
  withQuality,
} from '@/index.js';
import type { QualityLevel, Shape3D, ValidSolid, Vec3 } from '@/index.js';
import { meshWithFaces } from '@/kernel/manifold/coplanarFaces.js';
import { withOwnId, withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';
import { isWellFormed } from '@/kernel/manifold/repairOps.js';

const at = (x: number, y: number): Vec3 => [x, y, 0];

describe('manifold-3d 4', () => {
  beforeAll(async () => {
    await initKernel('manifold');
  }, 60_000);

  it.each([
    { name: 'a pocket', op: cut, size: [20, 10, 10], at: [10, 10, 5], faces: 11 },
    { name: 'a slot', op: cut, size: [20, 40, 10], at: [10, -5, 5], faces: 10 },
    { name: 'a separate box', op: fuse, size: [9, 9, 9], at: [50, 0, 0], faces: 12 },
    { name: 'a flush box', op: fuse, size: [40, 30, 10], at: [40, 0, 0], faces: 10 },
  ] as const)('finds each planar face of a box with $name', ({ op, size, at, faces }) => {
    withKernel('manifold', () => {
      using blank = box(40, 30, 10);
      using tool = box(size[0], size[1], size[2]);
      using placed = translate(tool, at);
      using result = unwrap(op(blank, placed));
      expect(getFaces(result)).toHaveLength(faces);
    });
  });

  it('finds the flat faces of a cylinder, and of a thin plate far from the origin', () => {
    withKernel('manifold', () => {
      using round = cylinder(5, 10);
      expect(getFaces(round)).toHaveLength(512 + 2);
      using plate = box(100, 100, 0.05);
      using moved = translate(plate, [1e6, 0, 0]);
      expect(getFaces(moved)).toHaveLength(6);
    });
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
    {
      name: 'shell with a concave corner',
      build: () => {
        using profile = unwrap(polygon([at(0, 0), at(40, 0), at(10, 10), at(0, 40)]));
        using solid = unwrap(validSolid(unwrap(extrude(profile, 12))));
        const top = faceFinder().parallelTo('Z').atDistance(12, [0, 0, 0]).findAll(solid);
        return unwrap(shell(solid, top, 3));
      },
    },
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
      using solid = box(10, 10, 10);
      const { vertices, triangles } = mesh(solid, { cache: false });
      const input = [Array.from(vertices), Array.from(triangles)] as const;
      const result = getKernel().meshBoolean(...input, ...input, 'fuse', 1e-6);
      expect(result.triangles.length / 3).toBe(12);
    });
  });

  it('reports a solid with an error as not valid, and does not throw', () => {
    withKernel('manifold', () => {
      using good = box(1, 1, 1);
      using bad = translate(good, [Number.NaN, 0, 0]);
      expect(isValid(bad)).toBe(false);
      expect(getFaces(bad)).toEqual([]);
      expect(getEdges(bad)).toEqual([]);
      const report = getKernel().checkBoolean(good.wrapped, bad.wrapped, 'fuse');
      expect(report.issues.map((issue) => issue.operand)).toEqual(['tool']);
    });
  });
});

describe('differences between manifold-3d 3 and 4', () => {
  const stubSolid = (methods: object = {}) => ({ delete: vi.fn(), ...methods });

  function version4Module() {
    const solid = stubSolid({ getMesh64: vi.fn(), asOriginal: () => stubSolid() });
    const sphere = vi.fn((_radius: number, _quality: unknown) => solid);
    const segmentsFor = (_radius: number, quality: { minAngle?: number }) =>
      360 / (quality.minAngle || 10);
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

  it('keeps the quality of a version 4 module, and can reset it', () => {
    const module = version4Module();
    const first = withVersion3Functions(module);
    const second = withVersion3Functions(version4Module());
    expect(withVersion3Functions(first)).toBe(first);
    first.setMinCircularAngle(30);
    expect(first.getCircularSegments(5)).toBe(12);
    expect(second.getCircularSegments(5)).toBe(36);

    first.Manifold.sphere(5, 0);
    first.Manifold.sphere(5, 16);
    const qualities = module.Manifold.sphere.mock.calls.map(([, quality]) => quality);
    expect(qualities).toEqual([{ minAngle: 30 }, 16]);
    first.resetToCircularDefaults();
    expect(first.getCircularSegments(5)).toBe(36);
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
    const solids = [imported, cleaned, tracked];
    expect(solids.map((solid) => solid.delete.mock.calls.length)).toEqual([1, 1, 0]);
  });

  it('reads the status of the first version 3 releases, which is an enum object', () => {
    const solid = (value: number) => ({ status: () => ({ value }), isEmpty: () => false });
    expect(isWellFormed({ manifold: solid(0) })).toBe(true);
    expect(isWellFormed({ manifold: solid(1) })).toBe(false);
  });
});
