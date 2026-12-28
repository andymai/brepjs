// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import { initManifold } from 'brepjs-manifold';
import { initFromManifold } from '@/kernel/index.js';
import * as brepjs from '@/index.js';
import { Sketcher, unwrap, type Point2D } from '@/index.js';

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
