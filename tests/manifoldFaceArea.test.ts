// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import {
  DisposalScope,
  addHoles,
  box,
  sketchCircle,
  cut,
  extrude,
  getFaces,
  isFace,
  line,
  measureSurfaceProps,
  polygon,
  rotate,
  scale,
  unwrap,
  wireLoop,
  withKernel,
  type Face,
  type Shape3D,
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
  using scope = new DisposalScope();
  const ring = TRIANGLE.map(([x, y, z]): Vec3 => [2 + (x - 1) / 3, 1.5 + (y - 1) / 3, z]);
  const sides = ring.map((p, i) => scope.register(line(p, ring[(i + 1) % 3] ?? p)));
  const hole = scope.register(unwrap(wireLoop(sides)));
  return addHoles(scope.register(triangle()), [hole]);
};
const turn = (plain: Face) => {
  using face = plain;
  return rotate(face, 40, { axis: [1, 2, 3] });
};
const grow = (plain: Face) => {
  using face = plain;
  return scale(face, 2);
};
const prism = () => {
  using base = triangle();
  return unwrap(extrude(base, 5));
};
const step = () => {
  using block = box(4, 4, 4);
  using tool = box(2, 2, 9);
  return unwrap(cut(block, tool));
};

it.each<[string, () => Shape3D | Face]>([
  ['a triangle', triangle],
  ['a turned triangle', () => turn(triangle())],
  ['a triangle two times as large', () => grow(triangle())],
  ['a triangle with a hole', withHole],
  ['a turned and larger triangle with a hole', () => grow(turn(withHole()))],
  ['a prism', prism],
  ['a box with a step', step],
])('measures the area and the center of each face of %s on Manifold as on occt-wasm', (_, make) => {
  const measure = () => {
    using shape = make();
    return (isFace(shape) ? [shape] : getFaces(shape))
      .map((one) => unwrap(measureSurfaceProps(one)))
      .map(({ area, centerOfMass }) => [area, ...centerOfMass].map((value) => value.toFixed(4)))
      .map((row) => row.map((value) => Number(value) + 0).join(' '))
      .sort();
  };
  const expected = withKernel('occt-wasm', measure);
  expect(expected.length).toBeGreaterThan(0);
  expect(withKernel('manifold', measure)).toEqual(expected);
});

it('measures a disk as the polygon that Manifold makes of it', () => {
  const area = withKernel('manifold', () => {
    using disk = sketchCircle(3).face();
    return unwrap(measureSurfaceProps(disk)).area;
  });
  expect(area / (9 * Math.PI)).toBeCloseTo(1, 3);
});
