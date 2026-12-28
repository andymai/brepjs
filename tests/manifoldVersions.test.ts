// @vitest-environment node
// The tests use the installed version 4 of manifold-3d. The last two use small stand-ins.
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initManifold } from 'brepjs-manifold';
import { initKernel } from './setup.js';
import * as brepjs from '@/index.js';
import { box, fuse, getFaces, getKernel, mesh, unwrap } from '@/index.js';
import { type Vec3, skinRings } from '@/kernel/manifold/approximations.js';
import { meshWithFaces } from '@/kernel/manifold/coplanarFaces.js';
import { withOwnId, withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';
import { isWellFormed } from '@/kernel/manifold/repairOps.js';

const profile = (...points: [number, number][]) =>
  unwrap(brepjs.polygon(points.map(([x, y]): Vec3 => [x, y, 0])));
const fromSquare = <T>(build: (face: ReturnType<typeof profile>) => brepjs.Result<T>): T => {
  using face = profile([5, 0], [15, 0], [15, 10], [5, 10]);
  return unwrap(build(face));
};

describe('versions of manifold-3d', () => {
  beforeAll(() => initKernel('manifold'), 60_000);

  it('finds each planar face', () => {
    using block = box(40, 30, 10, { at: [0, 0, 0] });
    using flush = box(40, 30, 10, { at: [40, 0, 0] });
    using fused = unwrap(fuse(block, flush));
    using tool = box(20, 10, 10, { at: [0, 0, 5] });
    using pocket = unwrap(brepjs.cut(block, tool));
    using round = brepjs.cylinder(5, 10);
    expect([fused, pocket, round].map((s) => getFaces(s).length)).toEqual([10, 11, 512 + 2]);
  });

  it('keeps the volume of thin plates and of a small fillet', () => {
    using plate = box(100, 100, 0.1, { at: [1e6, 0, 0] });
    expect(getFaces(plate)).toHaveLength(6);
    using block = box(10, 10, 10, { at: [1e6, 0, 0] });
    using fused = unwrap(fuse(plate, block));
    using film = box(100, 100, 1e-5);
    using simplified = unwrap(brepjs.simplify(film));
    using cube = box(5, 5, 5);
    using rounded = unwrap(brepjs.fillet(cube, 0.00125));
    const volumes = [fused, simplified, rounded].map((s) => unwrap(brepjs.measureVolume(s)));
    expect(volumes.map((v) => v.toFixed(3))).toEqual(['1990.000', '0.100', '125.000']);
  });

  it('drops only the triangles of an import that have two corners at one place', () => {
    const ring = (z: number): Vec3[] =>
      [0, 10, 10, 0].map((x, i) => [1e5 + x * 0.6 - z * 0.8, i < 2 ? 0 : 10, x * 0.8 + z * 0.6]);
    const { Mesh, Manifold } = getKernel().oc;
    const input = skinRings({ Mesh: Object, Manifold: Object }, [0, 3, 3, 3, 10].map(ring));
    // In this order, the corners at one place make a chain.
    input.triVerts.reverse();
    const solid = Manifold.ofMesh(new Mesh(input));
    expect(solid.numTri()).toBe(2 + 8 + 8 + 2);
    expect(new Set(meshWithFaces(solid).faceID).size).toBe(6);
    solid.delete();
  });

  it('simplifies a turned import', () => {
    using cube = box(10, 10, 10);
    const manifold = cube.wrapped.manifold.refine(10).rotate([20, 30, 40]);
    const file = getKernel().exportOBJ({ ...cube.wrapped, manifold }, 1);
    manifold.delete();
    using imported = brepjs.castShape(getKernel().importOBJ(file));
    using scaled = brepjs.scale(imported, 1000) as brepjs.ValidSolid;
    using joined = unwrap(fuse(scaled, cube));
    using simplified = unwrap(brepjs.simplify(joined));
    expect(mesh(simplified).triangles.length / 3).toBeLessThan(60);
  });

  it.each<{ name: string; build: (blank: brepjs.ValidSolid) => brepjs.Shape3D }>([
    { name: 'an extruded square', build: () => fromSquare((face) => brepjs.extrude(face, 10)) },
    { name: 'a hull', build: (blank) => unwrap(brepjs.hull([blank])) },
    { name: 'a box with an offset', build: (blank) => unwrap(brepjs.offset(blank, 1)) },
    { name: 'a box with an inward offset', build: (blank) => unwrap(brepjs.offset(blank, -1)) },
    { name: 'a box with fillets', build: (blank) => unwrap(brepjs.fillet(blank, 1)) },
  ])('gives each input of a fuse its own face group when the input is $name', ({ build }) => {
    using blank = box(10, 10, 10);
    using a = build(blank);
    using b = build(blank);
    using moved = brepjs.translate(b, [5, 5, 5]);
    using fused = unwrap(fuse(a, moved));
    const ids = mesh(fused, { cache: false }).faceGroups.map((group) => group.faceId);
    expect(new Set(ids).size).toBe(2);
  });

  it.each([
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
    const triangles = (level: brepjs.QualityLevel): number =>
      brepjs.withQuality(level, () => {
        using shape = build();
        return mesh(shape, { cache: false }).triangles.length;
      });
    expect(triangles('fine')).toBeGreaterThan(triangles('draft'));
  });

  it('reports a solid with an error as not valid, and does not throw', () => {
    using good = box(1, 1, 1);
    using bad = brepjs.translate(good, [Number.NaN, 0, 0]);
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

  const stubSolid = (methods: object) => ({ delete: vi.fn(), ...methods });

  it('uses a version 3 module, its solids and its status objects as they are', () => {
    const module = { getCircularSegments: () => 36 };
    const solid = stubSolid({ getMesh: () => ({ faceID: new Uint32Array([7]) }) });
    expect(withVersion3Functions(module)).toBe(module);
    expect(withOwnId(solid)).toBe(solid);
    expect(meshWithFaces(solid).faceID).toEqual(new Uint32Array([7]));
    const isValid = [0, 1].map((value) =>
      isWellFormed({ manifold: { status: () => ({ value }) } })
    );
    expect(isValid).toEqual([true, false]);
  });

  it('frees the version 4 solids that a new solid replaces', () => {
    const last = stubSolid({});
    const original = stubSolid({ withPrecision: () => last });
    const first = stubSolid({ getMesh64: vi.fn(), asOriginal: () => original });
    expect(withOwnId(first)).toBe(last);
    expect([first, original, last].map((s) => s.delete.mock.calls.length)).toEqual([1, 1, 0]);
  });
});
