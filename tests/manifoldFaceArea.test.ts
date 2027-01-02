// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import {
  addHoles,
  box,
  sketchCircle,
  cut,
  extrude,
  getFaces,
  line,
  measureSurfaceProps,
  polygon,
  rotate,
  unwrap,
  wireLoop,
  withKernel,
  type Dimension,
  type Face,
  type Vec3,
} from '@/index.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('occt-wasm');
  await initKernel('manifold');
}, 60_000);

const TRIANGLE: Vec3[] = [
  [1, 1, 2],
  [7, 1, 2],
  [1, 4, 2],
];
const triangle = () => unwrap(polygon(TRIANGLE));
const withHole = () => {
  const ring = TRIANGLE.map(([x, y, z]): Vec3 => [2 + (x - 1) / 3, 1.5 + (y - 1) / 3, z]);
  const sides = ring.map((point, i) => line(point, ring[(i + 1) % 3] ?? point));
  return addHoles(triangle(), [unwrap(wireLoop(sides))]);
};
const turn = (shape: Face<Dimension>) => rotate(shape as Face, 40, { axis: [1, 2, 3] });

it.each<[string, () => Face<Dimension>[]]>([
  ['a triangle', () => [triangle()]],
  ['a turned triangle', () => [turn(triangle())]],
  ['a triangle with a hole', () => [withHole()]],
  ['a turned triangle with a hole', () => [turn(withHole())]],
  ['the faces of a prism', () => getFaces(unwrap(extrude(triangle(), 5)))],
  ['the faces of a box with a step', () => getFaces(unwrap(cut(box(4, 4, 4), box(2, 2, 9))))],
])('measures the area and the center of %s on Manifold as on occt-wasm', (_name, make) => {
  const measure = () =>
    make()
      .map((one) => unwrap(measureSurfaceProps(one)))
      .map(({ area, centerOfMass }) => [area, ...centerOfMass].map((value) => value.toFixed(4)))
      .map((row) => row.map((value) => Number(value) + 0).join(' '))
      .sort();
  const expected = withKernel('occt-wasm', measure);
  expect(expected.length).toBeGreaterThan(0);
  expect(withKernel('manifold', measure)).toEqual(expected);
});

it('measures a disk as the polygon that Manifold makes of it', () => {
  const area = withKernel('manifold', () => {
    const disk = sketchCircle(3).face();
    return unwrap(measureSurfaceProps(disk)).area;
  });
  expect(area / (9 * Math.PI)).toBeCloseTo(1, 3);
});
