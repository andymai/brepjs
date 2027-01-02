// @vitest-environment node
import { initManifold } from 'brepjs-manifold';
import { expect, it } from 'vitest';
import { getVertices, polygon, translate, unwrap, vertexPosition, type Vec3 } from '@/index.js';
import { initFromManifold } from '@/kernel/index.js';
import { withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';

it('gives the corners of a flat face when only Manifold is registered', async () => {
  initFromManifold(withVersion3Functions(await initManifold()));
  const points = [0, 1, 2].map((i): Vec3 => [3 * Math.sign(i), 4 * Math.floor(i / 2), 0]);
  const face = unwrap(polygon(points));
  expect(getVertices(face).map(vertexPosition)).toEqual(points);
  const moved = getVertices(translate(face, [10, 0, 5])).map(vertexPosition);
  expect(moved).toEqual(points.map(([x, y]) => [x + 10, y, 5]));
});
