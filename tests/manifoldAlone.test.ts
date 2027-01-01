// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import { initManifold } from 'brepjs-manifold';
import { OcctKernel } from 'occt-wasm';
import { getKernel, initFromManifold, registerKernel } from '@/kernel/index.js';
import * as brepjs from '@/index.js';
import {
  Sketcher,
  unwrap,
  type Edge,
  type Face,
  type Point2D,
  type Result,
  type ValidSolid,
} from '@/index.js';

// The other tests of this kernel also register an OCCT kernel.
beforeAll(async () => {
  initFromManifold(await initManifold());
}, 60_000);

const path = (...points: Point2D[]) => points;
const CYLINDER = path([0, 0], [10, 0], [10, 10], [0, 10]);

function sketchOf([start = [0, 0], ...rest]: Point2D[], plane: 'XY' | 'XZ' = 'XY') {
  const pen = new Sketcher(plane).movePointerTo(start);
  return rest.reduce((p, corner) => p.lineTo(corner), pen).done();
}

function wireOf(...paths: Point2D[][]) {
  const lines = paths.flatMap((points) =>
    points.slice(1).map(([x, y], i) => brepjs.line([...(points[i] ?? [0, 0]), 0], [x, y, 0]))
  );
  return unwrap(brepjs.wire(lines));
}

it.each([
  ['a cylinder', CYLINDER, 1000 * Math.PI],
  ['two cones', path([0, 0], [10, 0], [0, 5], [10, 10], [0, 10]), (1000 * Math.PI) / 3],
  ['a line on the axis', path([0, 0], [0, 4], [3, 4], [3, 10], [0, 10]), 54 * Math.PI],
])('revolves an open half section of %s in both directions', (_name, points, volume) => {
  for (const corners of [points, [...points].reverse()]) {
    using aroundZ = sketchOf(corners, 'XZ').revolve();
    using aroundY = new brepjs.Sketches([sketchOf(corners)]).revolve([0, 1, 0]);
    for (const solid of [aroundZ, aroundY]) {
      expect(brepjs.isValid(solid)).toBe(true);
      expect(unwrap(brepjs.measureVolume(solid)) / volume).toBeCloseTo(1, 1);
    }
  }
});

it('gives the points and the edges of a wire, and fillets no solid with these edges', () => {
  const sketch = sketchOf(CYLINDER);
  const middles = [0.5, 1.5, 2.5].map((side) => brepjs.curvePointAt(sketch.wire, side / 3));
  const edges = brepjs.getEdges(sketch.wire);
  expect(edges.map((edge) => brepjs.curvePointAt(edge))).toEqual(middles);
  expect(middles.flat()).toEqual([5, 0, 0, 10, 5, 0, 5, 10, 0].map((x) => expect.closeTo(x, 9)));
  using cube = brepjs.box(20, 20, 20);
  const error = { code: 'UNSUPPORTED_CAPABILITY' };
  expect(brepjs.fillet(cube, edges, 2)).toMatchObject({ ok: false, error });
  sketch.delete();
});

it.each([
  ['two triangles', path([0, 0], [4, 0], [0, 3], [0, 0]), 8],
  ['a square and a triangle', path([0, 0], [5, 0], [5, 5], [0, 5], [0, 0]), 9],
])('gives a wire of %s the edges and the ends of its exact replay', (_name, first, count) => {
  const wire = wireOf(first, path([8, 0], [9, 0], [9, 1], [8, 0]));
  // The sides of the two loops, the line to the second loop and the line back.
  expect(brepjs.getEdges(wire)).toHaveLength(count);
  expect(brepjs.curveEndPoint(wire)).toEqual([0, 0, 0]);
});

type Rounding = (solid: ValidSolid, edges: Edge[]) => Result<ValidSolid>;
const ROUNDINGS: Array<[string, Rounding]> = [
  ['fillet', (solid, edges) => brepjs.fillet(solid, edges, 1)],
  ['chamfer', (solid, edges) => brepjs.chamfer(solid, edges, 1)],
];

it.each(ROUNDINGS)(
  '%s leaves out the edges of a wire next to an edge of the solid',
  (_name, fn) => {
    using cube = brepjs.box(20, 20, 20);
    const own = brepjs.getEdges(cube).slice(0, 1);
    const sides = brepjs.getEdges(wireOf(CYLINDER));
    const volumeWith = (edges: Edge[]) => {
      using solid = unwrap(fn(cube, edges));
      return unwrap(brepjs.measureVolume(solid));
    };
    expect(volumeWith([...own, ...sides])).toBe(volumeWith(own));
    expect(volumeWith([...sides, ...own])).toBe(volumeWith(own));
  }
);

it.each(ROUNDINGS)('%s takes an edge only when it is on the solid', (_name, fn) => {
  using cube = brepjs.box(20, 20, 20);
  using other = brepjs.box(5, 5, 5, { at: [50, 50, 50] });
  using near = brepjs.line([0, 0, 0], [4, 0, 0]);
  using far = brepjs.line([50, 50, 50], [54, 50, 50]);
  const strangers = [near, far, ...brepjs.getEdges(other)];
  const error = { code: 'UNSUPPORTED_CAPABILITY' };
  for (const edge of strangers) expect(fn(cube, [edge])).toMatchObject({ ok: false, error });
  using copy = unwrap(brepjs.clone(cube));
  const own = brepjs.getEdges(copy).slice(0, 1);
  using solid = unwrap(fn(cube, [...strangers, ...own]));
  expect(unwrap(brepjs.measureVolume(solid))).toBeLessThan(7999);
});

it('the shell of the kernel takes a face only when it is on the solid', () => {
  using cube = brepjs.box(20, 20, 20);
  using other = brepjs.box(5, 5, 5, { at: [50, 50, 50] });
  const shell = (face: Face) => getKernel().shell(cube.wrapped, [face.wrapped], 1);
  for (const face of brepjs.getFaces(other)) {
    expect(() => shell(face)).toThrow(/selects no part/);
  }
  for (const face of brepjs.getFaces(cube)) {
    const open = shell(face);
    expect(getKernel().volume(open)).toBeLessThan(8000);
    getKernel().dispose(open);
  }
});

it('takes the radius of a batch fillet from the edge of the solid', () => {
  using cube = brepjs.box(20, 20, 20);
  const own = { edge: brepjs.getEdges(cube)[0]?.wrapped, radius: 1 };
  const side = { edge: brepjs.getEdges(wireOf(CYLINDER))[0]?.wrapped, radius: 3 };
  const volumeWith = (edges: Array<typeof own>) => {
    const [solid] = getKernel().filletBatch?.([{ shape: cube.wrapped, edges }]) ?? [];
    return getKernel().volume(solid);
  };
  expect(volumeWith([side, own])).toBe(volumeWith([own]));
});

it.each<[string, (edge: Edge) => Edge]>([
  ['a copied', (edge) => unwrap(brepjs.clone(edge))],
  ['a moved', (edge) => brepjs.translate(edge, [1, 2, 3])],
  ['a turned', (edge) => brepjs.rotate(edge, 30)],
  ['a mirrored', (edge) => brepjs.mirror(edge, { normal: [1, 0, 0] })],
  ['a larger', (edge) => brepjs.scale(edge, 2)],
])('fillets and chamfers no solid with %s edge of a wire', (_name, change) => {
  using cube = brepjs.box(20, 20, 20);
  const edges = brepjs.getEdges(wireOf(CYLINDER)).map(change);
  for (const [, fn] of ROUNDINGS) {
    const error = { code: 'UNSUPPORTED_CAPABILITY' };
    expect(fn(cube, edges)).toMatchObject({ ok: false, error });
  }
});

it('fillets no solid with a new wire of the edges of a wire', () => {
  using cube = brepjs.box(20, 20, 20);
  const again = unwrap(brepjs.wire(brepjs.getEdges(wireOf(CYLINDER))));
  expect(() => getKernel().fillet(cube.wrapped, [again.wrapped], 1)).toThrow(/selects no part/);
});

// Keep this test last: it registers an OCCT kernel.
it('leaves out the edges of a wire that came before the OCCT kernel', async () => {
  const sides = brepjs.getEdges(wireOf(CYLINDER));
  const copies = sides.map((edge) => unwrap(brepjs.clone(edge)));
  registerKernel('occt-wasm', brepjs.OcctWasmAdapter.fromKernel(await OcctKernel.init()));
  using cube = brepjs.box(20, 20, 20);
  const own = brepjs.getEdges(cube).slice(0, 1);
  for (const [, fn] of ROUNDINGS) {
    using expected = unwrap(fn(cube, own));
    for (const edges of [sides, copies]) {
      using solid = unwrap(fn(cube, [...own, ...edges]));
      expect(brepjs.measureVolume(solid)).toEqual(brepjs.measureVolume(expected));
      const message = expect.not.stringContaining('registered');
      const error = { code: 'UNSUPPORTED_CAPABILITY', message };
      expect(fn(cube, edges)).toMatchObject({ ok: false, error });
    }
  }
});
