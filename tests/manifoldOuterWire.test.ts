// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import {
  addHoles,
  box,
  curveIsClosed,
  curveLength,
  cut,
  cylinder,
  getEdges,
  getFaces,
  getWires,
  innerWires,
  line,
  outerWire,
  polygon,
  rotate,
  translate,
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

const square = (from: number, to: number): Vec3[] => [
  [from, from, 2],
  [to, from, 2],
  [to, to, 2],
  [from, to, 2],
];
const withHole = () => {
  const ring = square(1, 3);
  const sides = ring.map((point, i) => line(point, ring[(i + 1) % 4] ?? point));
  return addHoles(unwrap(polygon(square(0, 5))), [unwrap(wireLoop(sides))]);
};
const drill = (x: number) => translate(box(1, 1, 9), [x, 1, -1]);

it.each<[string, () => Face<Dimension>[]]>([
  ['a polygon', () => [unwrap(polygon(square(0, 5)))]],
  ['a polygon with a hole', () => [withHole()]],
  ['the face of a polygon with a hole', () => getFaces(withHole() as Face)],
  ['a turned polygon with a hole', () => [rotate(withHole() as Face, 40, { axis: [1, 2, 3] })]],
  ['the faces of a box', () => getFaces(box(2, 3, 4))],
  ['the faces of a box with a step', () => getFaces(unwrap(cut(box(4, 4, 4), box(2, 2, 9))))],
  [
    'the faces of a box with two holes',
    () => getFaces(unwrap(cut(unwrap(cut(box(6, 3, 4), drill(1))), drill(4)))),
  ],
])('gives the outer wire and the holes of %s on Manifold as on occt-wasm', (_name, make) => {
  const read = () =>
    make()
      .map((one) => [outerWire(one), ...innerWires(one)])
      .map((wires) => {
        const rows = wires.map((w) => `${getEdges(w).length} x ${curveLength(w).toFixed(4)}`);
        return `${rows[0]} | ${rows.slice(1).sort().join(', ')}`;
      })
      .sort();
  const expected = withKernel('occt-wasm', read);
  expect(expected.length).toBeGreaterThan(0);
  expect(withKernel('manifold', read)).toEqual(expected);
});

it('gives each wire of a box', () => {
  const count = () => getWires(box(2, 3, 4)).length;
  expect(withKernel('manifold', count)).toBe(withKernel('occt-wasm', count));
});

it('gives the rim of a cylinder as the polygon that Manifold makes of it', () => {
  withKernel('manifold', () => {
    const [top] = getFaces(cylinder(3, 2)).sort((a, b) => getEdges(b).length - getEdges(a).length);
    if (!top) throw new Error('expected a face');
    const rim = outerWire(top);
    expect(curveIsClosed(rim)).toBe(true);
    expect(curveLength(rim) / (6 * Math.PI)).toBeCloseTo(1, 2);
  });
});
