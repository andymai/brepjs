// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import {
  DisposalScope,
  addHoles,
  box,
  curveIsClosed,
  curveLength,
  cutAll,
  cylinder,
  getEdges,
  getFaces,
  getWires,
  innerWires,
  line,
  outerWire,
  polygon,
  rotate,
  scale,
  translate,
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

const square = (from: number, to: number): Vec3[] => [
  [from, from, 2],
  [to, from, 2],
  [to, to, 2],
  [from, to, 2],
];
const withHole = () => {
  using scope = new DisposalScope();
  const ring = square(1, 3);
  const sides = ring.map((point, i) => scope.register(line(point, ring[(i + 1) % 4] ?? point)));
  const plain = scope.register(unwrap(polygon(square(0, 5))));
  return addHoles(plain, [scope.register(unwrap(wireLoop(sides)))]);
};
const turned = () => {
  using plain = withHole();
  return rotate(plain, 40, { axis: [1, 2, 3] });
};
const larger = () => {
  using plain = turned();
  return scale(plain, 2);
};
const drilled = (size: Vec3, at: Vec3[]) => {
  using block = box(...size);
  using scope = new DisposalScope();
  const drill = scope.register(box(1, 1, 9));
  return unwrap(
    cutAll(
      block,
      at.map((to) => scope.register(translate(drill, to)))
    )
  );
};

it.each<[string, () => Shape3D | Face]>([
  ['a polygon', () => unwrap(polygon(square(0, 5)))],
  ['a polygon with a hole', withHole],
  ['a turned polygon with a hole', turned],
  ['a larger polygon with a hole', larger],
  ['a box', () => box(2, 3, 4)],
  ['a box with a step', () => drilled([4, 4, 4], [[0, 0, -1]])],
  [
    'a box with two holes',
    () =>
      drilled(
        [6, 3, 4],
        [
          [1, 1, -1],
          [4, 1, -1],
        ]
      ),
  ],
  [
    'a box with two holes that touch at a corner',
    () =>
      drilled(
        [6, 6, 4],
        [
          [1, 1, -1],
          [2, 2, -1],
        ]
      ),
  ],
])('gives the outer wire and the holes of each face of %s as on occt-wasm', (_, make) => {
  const read = () => {
    using shape = make();
    return getFaces(shape)
      .map((one) => [outerWire(one), ...innerWires(one)])
      .map((wires) => {
        const rows = wires.map((w) => `${getEdges(w).length} x ${curveLength(w).toFixed(4)}`);
        for (const wire of wires) wire.delete();
        return `${rows[0]} | ${rows.slice(1).sort().join(', ')}`;
      })
      .sort();
  };
  const expected = withKernel('occt-wasm', read);
  expect(expected.length).toBeGreaterThan(0);
  expect(withKernel('manifold', read)).toEqual(expected);
});

it('gives each wire of a box', () => {
  const count = () => {
    using block = box(2, 3, 4);
    return getWires(block).length;
  };
  expect(withKernel('manifold', count)).toBe(withKernel('occt-wasm', count));
});

it('gives the rim of a cylinder as the polygon that Manifold makes of it', () => {
  withKernel('manifold', () => {
    using solid = cylinder(3, 2);
    const [top] = getFaces(solid).sort((a, b) => getEdges(b).length - getEdges(a).length);
    if (!top) throw new Error('expected a face');
    using rim = outerWire(top);
    expect(curveIsClosed(rim)).toBe(true);
    expect(curveLength(rim) / (6 * Math.PI)).toBeCloseTo(1, 2);
  });
});
