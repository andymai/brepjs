// @vitest-environment node
import { initManifold } from 'brepjs-manifold';
import { expect, it } from 'vitest';
import { getVertices, polygon, unwrap, vertexPosition, type Vec3 } from '@/index.js';
import { initFromManifold } from '@/kernel/index.js';
import { withVersion3Functions } from '@/kernel/manifold/moduleCompat.js';

it('gives the corners of a flat face when only Manifold is registered', async () => {
  initFromManifold(withVersion3Functions(await initManifold()));
  const points = [0, 1, 2].map((i): Vec3 => [3 * Math.sign(i), 4 * Math.floor(i / 2), 0]);
  expect(getVertices(unwrap(polygon(points))).map(vertexPosition)).toEqual(points);
});
