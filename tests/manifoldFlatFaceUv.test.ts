// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  faceCenter,
  getFaces,
  normalAt,
  pointOnSurface,
  rotate,
  uvBounds,
  uvCoordinates,
  withKernel,
  type Face,
  type Vec3,
} from '@/index.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('occt-wasm');
  await initKernel('manifold');
}, 60_000);

const expectNear = (actual: readonly number[], expected: readonly number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => {
    expect(value).toBeCloseTo(expected[i] ?? NaN, 4);
  });
};

describe.each<[string, number]>([
  ['parallel to the axes', 0],
  ['at an angle', 40],
])('the UV coordinates of a flat face on Manifold, %s', (_name, angle) => {
  const eachFace = (check: (face: Face, center: Vec3) => void) => () => {
    withKernel('manifold', () => {
      using block = box(20, 30, 40, { at: [7, 8, 9] });
      using solid = rotate(block, angle, { axis: [1, 2, 3] });
      const faces = getFaces(solid);
      expect(faces).toHaveLength(6);
      for (const face of faces) check(face, faceCenter(face));
    });
  };

  it(
    'go back to the same point',
    eachFace((face, center) => {
      const { uMin, uMax, vMin, vMax } = uvBounds(face);
      const [u, v] = uvCoordinates(face, center);
      expectNear(
        pointOnSurface(face, (u - uMin) / (uMax - uMin), (v - vMin) / (vMax - vMin)),
        center
      );
      expectNear([u, v], [(uMin + uMax) / 2, (vMin + vMax) / 2]);
    })
  );

  it(
    'give the normal at a point',
    eachFace((face, center) => {
      expectNear(normalAt(face, center), normalAt(face));
    })
  );
});
