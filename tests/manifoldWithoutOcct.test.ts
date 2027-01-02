// @vitest-environment node
import { initManifold } from 'brepjs-manifold';
import { expect, it } from 'vitest';
import * as brepjs from '@/index.js';
import { initFromManifold } from '@/kernel/index.js';
import { withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';

it('gives the corners of a flat face when only Manifold is registered', async () => {
  expect.assertions(2 + 6 + 4);
  initFromManifold(withVersion3Functions(await initManifold()));
  const points = [0, 1, 2].map((i): brepjs.Vec3 => [3 * Math.sign(i), 4 * Math.floor(i / 2), 0]);
  const face = brepjs.unwrap(brepjs.polygon(points));
  expect(brepjs.getVertices(face).map(brepjs.vertexPosition)).toEqual(points);
  const moved = brepjs.getVertices(brepjs.translate(face, [10, 0, 5])).map(brepjs.vertexPosition);
  expect(moved).toEqual(points.map(([x, y]) => [x + 10, y, 5]));
  const edges = points.map((p, i) => brepjs.line(p, points[(i + 1) % 3] ?? p));
  const hole = brepjs.unwrap(brepjs.wireLoop(edges));
  for (const side of brepjs.getFaces(brepjs.box(9, 9, 9)))
    expect(brepjs.getVertices(brepjs.addHoles(side, [hole]))).toEqual([]);
  const { area, centerOfMass } = brepjs.unwrap(brepjs.measureSurfaceProps(face));
  expect(area).toBeCloseTo(6, 10);
  expect(centerOfMass.map((value) => Number(value.toFixed(10)))).toEqual([2, 1.3333333333, 0]);
  const empty = brepjs.unwrap(brepjs.measureSurfaceProps(brepjs.addHoles(face, [hole])));
  expect(empty.area).toBeCloseTo(0, 10);
  expect(empty.centerOfMass.every(Number.isFinite)).toBe(true);
});
