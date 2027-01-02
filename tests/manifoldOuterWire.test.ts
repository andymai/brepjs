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
  wire,
  wireLoop,
  withKernel,
  type Face,
  type Shape3D,
  type Vec3,
  type Wire,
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
const lengths = (one: Wire) => getEdges(one).map((edge) => curveLength(edge).toFixed(4));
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
    const rows = getFaces(shape)
      .map((one) => ({ count: getWires(one).length, wires: [outerWire(one), ...innerWires(one)] }))
      .map(({ count, wires }) => {
        expect(count).toBe(wires.length);
        const sizes = wires.map(
          (w) => `${lengths(w).sort().join(' ')} = ${curveLength(w).toFixed(4)}`
        );
        for (const wire of wires) wire.delete();
        return `${sizes[0]} | ${sizes.slice(1).sort().join(', ')}`;
      })
      .sort();
    return [getWires(shape).length, ...rows];
  };
  const expected = withKernel('occt-wasm', read);
  expect(expected.length).toBeGreaterThan(1);
  expect(withKernel('manifold', read)).toEqual(expected);
});

it('measures a wire with a gap without the gap', () => {
  const read = () => {
    using scope = new DisposalScope();
    const sides = [0, 5].map((x) => scope.register(line([x, 0, 0], [x + 1, 0, 0])));
    return curveLength(scope.register(unwrap(wire(sides))));
  };
  expect(withKernel('manifold', read)).toBeCloseTo(2, 10);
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
