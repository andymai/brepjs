// @vitest-environment node
// The first group runs on the installed version 4 of manifold-3d. The second group runs on
// small stand-ins for versions 3 and 4, because the caller of brepjs can load each of them.
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initManifold } from 'brepjs-manifold';
import { initKernel } from './setup.js';
import * as brepjs from '@/index.js';
import { box, fuse, getFaces, getKernel, mesh, translate, unwrap, withKernel } from '@/index.js';
import { type Vec3, skinRings } from '@/kernel/manifold/approximations.js';
import { meshWithFaces } from '@/kernel/manifold/coplanarFaces.js';
import { withOwnId, withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';
import { isWellFormed } from '@/kernel/manifold/repairOps.js';

const profile = (...points: [number, number][]) =>
  unwrap(brepjs.polygon(points.map(([x, y]): Vec3 => [x, y, 0])));
const itOnManifold = (name: string, run: () => unknown) => {
  it(name, () => withKernel('manifold', run));
};
const fromSquare = <T>(build: (face: ReturnType<typeof profile>) => brepjs.Result<T>): T => {
  using face = profile([5, 0], [15, 0], [15, 10], [5, 10]);
  return unwrap(build(face));
};

describe('manifold-3d 4', () => {
  beforeAll(() => initKernel('manifold'), 60_000);

  it.each([
    { name: 'a pocket', op: brepjs.cut, size: [20, 10, 10], at: [10, 10, 5], faces: 11 },
    { name: 'a slot', op: brepjs.cut, size: [20, 40, 10], at: [10, -5, 5], faces: 10 },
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

  itOnManifold('finds the two flat faces of a cylinder', () => {
    using round = brepjs.cylinder(5, 10);
    expect(getFaces(round)).toHaveLength(512 + 2);
  });

  itOnManifold('keeps a thin plate far from the origin', () => {
    using plate = box(100, 100, 0.1, { at: [1e6, 0, 0] });
    expect(getFaces(plate)).toHaveLength(6);
    using block = box(10, 10, 10, { at: [1e6, 0, 0] });
    using fused = unwrap(fuse(plate, block));
    expect(unwrap(brepjs.measureVolume(fused))).toBeCloseTo(1990, 3);
  });

  it('drops only the triangles of an import that have two corners at one place', () => {
    const ring = (z: number): Vec3[] =>
      [0, 10, 10, 0].map((x, i) => [1e5 + x * 0.6 - z * 0.8, i < 2 ? 0 : 10, x * 0.8 + z * 0.6]);
    const solid = skinRings(getKernel('manifold').oc, [0, 3, 3, 10].map(ring));
    expect(solid.numTri()).toBe(2 + 8 + 8 + 2);
    expect(new Set(meshWithFaces(solid).faceID).size).toBe(6);
    solid.delete();
  });

  it.each<{ name: string; build: (blank: brepjs.ValidSolid) => brepjs.Shape3D }>([
    { name: 'a box', build: () => box(10, 10, 10) },
    { name: 'an extruded square', build: () => fromSquare((face) => brepjs.extrude(face, 10)) },
    { name: 'a hull', build: (blank) => unwrap(brepjs.hull([blank])) },
    { name: 'a box with an offset', build: (blank) => unwrap(brepjs.offset(blank, 1)) },
    { name: 'a box with an inward offset', build: (blank) => unwrap(brepjs.offset(blank, -1)) },
    { name: 'a box with fillets', build: (blank) => unwrap(brepjs.fillet(blank, 1)) },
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
    { name: 'cylinder', build: () => brepjs.cylinder(5, 10) },
    { name: 'torus', build: () => brepjs.torus(10, 5) },
    { name: 'ring', build: () => fromSquare((face) => brepjs.revolve(face, { axis: [0, 1, 0] })) },
    {
      name: 'shell with a concave corner',
      build: () => {
        using outline = profile([0, 0], [40, 0], [10, 10], [0, 40]);
        using solid = unwrap(brepjs.validSolid(unwrap(brepjs.extrude(outline, 12))));
        const top = brepjs.faceFinder().parallelTo('Z').atDistance(12, [0, 0, 0]).findAll(solid);
        return unwrap(brepjs.shell(solid, top, 3));
      },
    },
  ])('applies the quality level to a $name', ({ build }) => {
    withKernel('manifold', () => {
      const triangles = (level: brepjs.QualityLevel): number =>
        brepjs.withQuality(level, () => {
          using shape = build();
          return mesh(shape, { cache: false }).triangles.length;
        });
      expect(triangles('fine')).toBeGreaterThan(triangles('draft'));
    });
  });

  itOnManifold('runs a boolean on two meshes', () => {
    const points = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
    const triangles = [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3];
    const result = getKernel().meshBoolean(points, triangles, points, triangles, 'fuse', 1e-6);
    expect(result.triangles).toHaveLength(12);
  });

  itOnManifold('reports a solid with an error as not valid, and does not throw', () => {
    using good = box(1, 1, 1);
    using bad = translate(good, [Number.NaN, 0, 0]);
    expect(brepjs.isValid(bad)).toBe(false);
    expect([getFaces(bad), brepjs.getEdges(bad)]).toEqual([[], []]);
    const [a, b] = [good.wrapped, bad.wrapped];
    expect(getKernel().checkBoolean(a, b, 'fuse').issues).toMatchObject([{ operand: 'tool' }]);
    expect(getKernel().checkBoolean(b, a, 'fuse').issues).toMatchObject([{ operand: 'base' }]);
  });

  it('keeps the quality for each adapter, and ignores a value that is not possible', async () => {
    const [first, second] = [await initManifold(), await initManifold()].map(withVersion3Functions);
    expect(withVersion3Functions(first)).toBe(first);
    [0.1, 0].forEach(first.setMinCircularEdgeLength);
    [30, 0].forEach(first.setMinCircularAngle);
    first.setCircularSegments(2);
    expect([first, second].map((module) => module.getCircularSegments(0.5))).toEqual([12, 4]);
    const spheres = [0, 16].map((count) => first.Manifold.sphere(5, count));
    expect(spheres.map((sphere) => sphere.numTri())).toEqual([72, 128]);
    spheres.forEach((sphere) => sphere.delete());
    first.resetToCircularDefaults();
    expect(first.getCircularSegments(0.5)).toBe(4);
  });
});

describe('differences between manifold-3d 3 and 4', () => {
  const stubSolid = (methods: object) => ({ delete: vi.fn(), ...methods });

  it('uses a version 3 module and its solids as they are', () => {
    const module = { getCircularSegments: () => 36 };
    const solid = stubSolid({ getMesh: () => ({ faceID: new Uint32Array([7]) }) });
    expect(withVersion3Functions(module)).toBe(module);
    expect(withOwnId(solid)).toBe(solid);
    expect(meshWithFaces(solid).faceID).toEqual(new Uint32Array([7]));
    expect(solid.delete).not.toHaveBeenCalled();
  });

  it('frees the version 4 solids that a new solid replaces', () => {
    const last = stubSolid({});
    const original = stubSolid({ withPrecision: () => last });
    const first = stubSolid({ getMesh64: vi.fn(), asOriginal: () => original });
    expect(withOwnId(first)).toBe(last);
    expect([first, original, last].map((s) => s.delete.mock.calls.length)).toEqual([1, 1, 0]);
  });

  it('reads the status of the first version 3 releases, which is an enum object', () => {
    const solid = (value: number) => ({ status: () => ({ value }), isEmpty: () => false });
    expect(isWellFormed({ manifold: solid(0) })).toBe(true);
    expect(isWellFormed({ manifold: solid(1) })).toBe(false);
  });
});
