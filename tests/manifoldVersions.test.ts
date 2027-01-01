// @vitest-environment node
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initManifold } from 'brepjs-manifold';
import { initKernel } from './setup.js';
import * as brepjs from '@/index.js';
import { box, fuse, getFaces, getKernel, mesh, unwrap } from '@/index.js';
import { type Vec3, skinRings } from '@/kernel/manifold/approximations.js';
import { meshWithFaces } from '@/kernel/manifold/coplanarFaces.js';
import { withOwnId, withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';
import { isWellFormed } from '@/kernel/manifold/repairOps.js';

type Kernel = ReturnType<typeof getKernel>;
type Input = brepjs.AnyShape['wrapped'];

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

  it.each([1000, 0.001])('simplifies a turned import after a scale of %d', (factor) => {
    using cube = box(10, 10, 10);
    using turned = brepjs.rotate(cube, 40, { axis: [1, 2, 3] });
    const manifold = turned.wrapped.manifold.refine(10);
    const file = getKernel().exportOBJ({ ...cube.wrapped, manifold }, 1);
    manifold.delete();
    using imported = brepjs.castShape(getKernel().importOBJ(file)) as brepjs.ValidSolid;
    using plate = box(10, 10, 1e-4, { at: [0, 0, 30] });
    using joined = unwrap(fuse(imported, plate));
    using scaled = brepjs.scale(joined, factor);
    using simplified = unwrap(brepjs.simplify(scaled));
    expect(mesh(simplified).triangles.length / 3).toBeLessThan(60);
    expect(unwrap(brepjs.measureVolume(simplified)) / factor ** 3).toBeCloseTo(1000.01, 3);
  });

  const importedBox = (at: Vec3, turn = 0) => {
    using cube = box(10, 10, 10, { at });
    using turned = brepjs.rotate(cube, turn, { axis: [1, 2, 3] });
    const manifold = turned.wrapped.manifold.refine(10);
    const file = getKernel().exportOBJ({ ...cube.wrapped, manifold }, 1);
    manifold.delete();
    return brepjs.castShape(getKernel().importOBJ(file)) as brepjs.ValidSolid;
  };

  it('keeps a part that is a little thicker than the tolerance', () => {
    using thin = box(10, 10, 3e-4, { at: [1e6, 0, 0] });
    using alone = unwrap(brepjs.simplify(thin));
    expect(unwrap(brepjs.measureVolume(alone))).toBeCloseTo(0.03, 4);

    using imported = importedBox([1e4, 0, 0]);
    using plate = box(10, 10, 4e-3, { at: [1e4, 0, 30] });
    using joined = unwrap(fuse(imported, plate));
    using simplified = unwrap(brepjs.simplify(joined));
    expect(unwrap(brepjs.measureVolume(simplified))).toBeCloseTo(1000.4, 2);
  });

  it.each([0, 1, 2])('simplifies a turned import after a stretch along axis %d', (axis) => {
    using imported = importedBox([0, 0, 0], 40);
    const [x, y, z] = [0, 1, 2].map((i) => (i === axis ? 1000 : 1)) as [number, number, number];
    const matrix = { linear: [x, 0, 0, 0, y, 0, 0, 0, z], translation: [0, 0, 0] } as const;
    using stretched = unwrap(brepjs.applyMatrix(imported, matrix));
    using simplified = unwrap(brepjs.simplify(stretched));
    expect(mesh(simplified).triangles.length / 3).toBeLessThan(60);
  });

  it('simplifies an import that is the second input of a boolean', () => {
    using plate = box(10, 10, 10, { at: [0, 0, 100] });
    using imported = importedBox([0, 0, 0], 40);
    using joined = unwrap(fuse(plate, imported));
    using simplified = unwrap(brepjs.simplify(joined));
    expect(mesh(simplified).triangles.length / 3).toBeLessThan(60);
  });

  it.each<{ name: string; build: (blank: brepjs.ValidSolid) => brepjs.Shape3D }>([
    { name: 'an extruded square', build: () => fromSquare((face) => brepjs.extrude(face, 10)) },
    { name: 'a hull', build: (blank) => unwrap(brepjs.hull([blank])) },
    { name: 'a box with an offset', build: (blank) => unwrap(brepjs.offset(blank, 1)) },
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
    const { issues } = getKernel().checkBoolean(bad.wrapped, bad.wrapped, 'fuse');
    expect(issues).toMatchObject([{ operand: 'base' }, { operand: 'tool' }]);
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

  it('uses a version 3 module, its solids and its status objects as they are', () => {
    const module = { getCircularSegments: () => 36 };
    const solid = { getMesh: () => ({ faceID: new Uint32Array([7]) }) };
    expect(withVersion3Functions(module)).toBe(module);
    expect(withOwnId(solid)).toBe(solid);
    expect(meshWithFaces(solid).faceID).toEqual(new Uint32Array([7]));
    const isValid = (value: number) => isWellFormed({ manifold: { status: () => ({ value }) } });
    expect([0, 1].map(isValid)).toEqual([true, false]);
  });

  describe('temporary solids', () => {
    /** Counts the solids that stay after `call`, without its input and its result. The method `failAt` throws. */
    function solidsLeft(input: brepjs.AnyShape, call: () => unknown, failAt?: string): number {
      const { Manifold, CrossSection } = getKernel().oc;
      const seen = new Set<{ isDeleted(): boolean }>();
      const see = (values: unknown[]) => {
        values.forEach((value) => {
          const solid = value as { isDeleted?(): boolean } | undefined;
          if (typeof solid?.isDeleted === 'function') seen.add(solid as { isDeleted(): boolean });
        });
      };
      const spies = [Manifold, CrossSection].flatMap((type) => {
        const prototype = Object.getPrototypeOf(type.prototype);
        return Object.getOwnPropertyNames(prototype)
          .filter((name) => name !== 'constructor' && typeof prototype[name] === 'function')
          .map((name) => {
            const original = prototype[name];
            return vi.spyOn(prototype, name).mockImplementation(function (...args: unknown[]) {
              see([this, ...args]);
              if (name === failAt) throw new Error(`${name} failed`);
              const result = original.apply(this, args);
              see([result]);
              return result;
            });
          });
      });
      let result: { manifold?: { delete(): void } } | undefined;
      try {
        result = call() as typeof result;
      } catch (error) {
        expect(String(error)).toContain(`${failAt} failed`);
      } finally {
        for (const spy of spies) spy.mockRestore();
      }
      const known = [input.wrapped.manifold, result?.manifold].filter(Boolean);
      expect(known.filter((solid) => solid.isDeleted())).toEqual([]);
      const left = [...seen].filter((solid) => !known.includes(solid) && !solid.isDeleted()).length;
      result?.manifold?.delete();
      return left;
    }

    it.each<{ name: string; call: (kernel: Kernel, input: Input) => unknown }>([
      { name: 'a fillet', call: (kernel, input) => kernel.fillet(input, [], 1) },
      { name: 'an outward offset', call: (kernel, input) => kernel.offset(input, 1) },
      { name: 'an inward offset', call: (kernel, input) => kernel.offset(input, -1) },
      { name: 'a shell', call: (kernel, input) => kernel.shell(input, [], 1) },
    ])('frees them after $name, also when a method throws', ({ call }) => {
      using cube = box(5, 5, 5);
      using prism = fromSquare((face) => brepjs.extrude(face, 10));
      const methods = ['minkowskiSum', 'minkowskiDifference', 'asOriginal', 'withPrecision'];
      const left = [undefined, ...methods, 'subtract', 'translate', 'offset'].flatMap((failAt) =>
        [cube, prism].map((input) =>
          solidsLeft(input, () => call(getKernel(), input.wrapped), failAt)
        )
      );
      expect(left).toEqual(left.map(() => 0));
    });
  });
});
