// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  circle,
  colorFaces,
  cut,
  fillet,
  findFacesByTag,
  fuse,
  getBounds,
  getEdges,
  getFaceColor,
  getFaceOrigins,
  getFaces,
  getHashCode,
  getVertices,
  intersect,
  isEqualShape,
  isSameShape,
  line,
  mirror,
  normalAt,
  offset,
  polygon,
  rotate,
  scale,
  setShapeOrigin,
  shell,
  tagFaces,
  translate,
  unwrap,
  vertexPosition,
  wire,
  withKernel,
  type Dimension,
  type Face,
  type Shape3D,
  type ValidSolid,
  type Vec3,
} from '@/index.js';
import { getAtOrThrow } from '@/utils/arrayAccess.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('occt-wasm');
  await initKernel('manifold');
}, 60_000);

const itOnManifold = (name: string, run: () => void) => {
  it(name, () => {
    withKernel('manifold', run);
  });
};
const corner = () => unwrap(wire([line([0, 0, 0], [1, 0, 0]), line([1, 0, 0], [1, 1, 0])]));

describe('the identity of a shape on Manifold', () => {
  itOnManifold('is different for two lines, two wires, and a line and a wire', () => {
    const shapes = [line([0, 0, 0], [1, 0, 0]), line([0, 0, 0], [0, 2, 0]), corner(), corner()];
    shapes.forEach((a, i) => {
      shapes.forEach((b, j) => {
        expect(isSameShape(a, b), `${i} and ${j}`).toBe(i === j);
        expect(isEqualShape(a, b), `${i} and ${j}`).toBe(i === j);
      });
    });
    expect(new Set(shapes.map(getHashCode)).size).toBe(4);
  });

  itOnManifold('gives each face, edge and vertex of a box its own hash', () => {
    const solid = box(2, 3, 4);
    const parts = [solid, ...getFaces(solid), ...getEdges(solid), ...getVertices(solid)];
    expect(parts).toHaveLength(1 + 6 + 12 + 8);
    expect(new Set(parts.map(getHashCode)).size).toBe(parts.length);
  });

  itOnManifold(
    'gives a vertex of an edge or a face the identity of the vertex of the solid',
    () => {
      // 0.1 is not exact in 32 bits, and the faces and edges have 32-bit points.
      const solid = box(0.1, 0.7, 1.3);
      const vertices = getVertices(solid);
      const face = getAtOrThrow(getFaces(solid), 0);
      const edges = getEdges(solid);
      expect(getVertices(face)).toHaveLength(4);
      expect(getEdges(face)).toHaveLength(4);
      for (const edge of edges) {
        const ends = getVertices(edge);
        expect(ends).toHaveLength(2);
        for (const end of ends) {
          const same = vertices.filter((vertex) => isSameShape(vertex, end));
          expect(same).toHaveLength(1);
          expect(same.map(getHashCode)).toEqual([getHashCode(end)]);
        }
      }
      for (const edge of getEdges(face)) {
        expect(edges.filter((other) => isSameShape(other, edge))).toHaveLength(1);
      }
    }
  );

  itOnManifold('gives the vertices of a shape without a mesh', () => {
    const triangle = unwrap(
      polygon([
        [0, 0, 0],
        [3, 0, 0],
        [3, 4, 0],
      ])
    );
    const positions = getVertices(line([1, 2, 3], [4, 5, 6])).map(vertexPosition);
    expect(positions).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(getVertices(circle(2))).toHaveLength(1);
    expect(getVertices(corner())).toHaveLength(3);
    expect(getVertices(triangle)).toHaveLength(3);
    const ends = getEdges(triangle).flatMap((edge) => getVertices(edge));
    const uses = getVertices(triangle).map((v) => ends.filter((end) => isSameShape(v, end)).length);
    expect(uses).toEqual([2, 2, 2]);
  });
});

const SIDES = ['left', 'right', 'front', 'back', 'bottom', 'top'] as const;
const sideOf = (face: Face<Dimension>) => {
  const normal = normalAt(face as Face);
  const axis = normal.findIndex((value) => Math.abs(value) > 0.5);
  return getAtOrThrow(SIDES, 2 * axis + ((normal[axis] ?? 0) > 0 ? 1 : 0));
};

/** A box of 20 with a tag for each face: the prefix and the name of its side. */
function taggedBox(prefix: string, at: Vec3 = [0, 0, 0]): ValidSolid {
  const solid = translate(box(20, 20, 20), at);
  for (const face of getFaces(solid)) tagFaces(solid, [face], `${prefix} ${sideOf(face)}`);
  return solid;
}

const numbers = (values: readonly number[]) => values.map((value) => Number(value.toFixed(3)) + 0);

/** For each tag, the bounds of its faces. */
function taggedFaces(solid: Shape3D): Record<string, number[][]> {
  const tags = ['a', 'b'].flatMap((prefix) => SIDES.map((side) => `${prefix} ${side}`));
  return Object.fromEntries(
    tags.map((tag) => [
      tag,
      findFacesByTag(solid, tag)
        .map((face) => numbers(Object.values(getBounds(face))))
        .sort((one, other) => one.join().localeCompare(other.join())),
    ])
  );
}

describe('the tags of faces on Manifold', () => {
  it.each<[string, () => Shape3D]>([
    ['translate()', () => translate(taggedBox('a'), [1, 2, 3])],
    ['rotate()', () => rotate(taggedBox('a'), 30, { axis: [1, 2, 3] })],
    ['mirror()', () => mirror(taggedBox('a'), { normal: [1, 1, 0] })],
    ['scale()', () => scale(taggedBox('a'), 2.5)],
    ['fuse()', () => unwrap(fuse(taggedBox('a'), taggedBox('b', [10, 5, 5])))],
    ['cut()', () => unwrap(cut(taggedBox('a'), taggedBox('b', [10, 5, 5])))],
    [
      'cut() with a slot',
      () => unwrap(cut(taggedBox('a'), scale(taggedBox('b', [5, -3, 5]), 0.9))),
    ],
    ['intersect()', () => unwrap(intersect(taggedBox('a'), taggedBox('b', [10, 5, 5])))],
    [
      'a cut in a position at an angle',
      () =>
        unwrap(
          cut(
            rotate(taggedBox('a'), 30, { axis: [1, 2, 3] }),
            rotate(taggedBox('b', [10, 5, 5]), 30, { axis: [1, 2, 3] })
          )
        ),
    ],
  ])('are on the same faces as on occt-wasm after %s', (_name, make) => {
    const expected = withKernel('occt-wasm', () => taggedFaces(make()));
    expect(withKernel('manifold', () => taggedFaces(make()))).toEqual(expected);
  });

  const sidesOfTags = (solid: Shape3D) =>
    SIDES.map((side) => findFacesByTag(solid, `a ${side}`).map(sideOf).sort());

  it.each<[string, (solid: ValidSolid) => Shape3D]>([
    ['fillet()', (solid) => unwrap(fillet(solid, getEdges(solid), 2))],
    ['shell()', (solid) => unwrap(shell(solid, [getAtOrThrow(getFaces(solid), 0)], 2))],
  ])('are on the same sides as on occt-wasm after %s', (_name, change) => {
    const expected = withKernel('occt-wasm', () => sidesOfTags(change(taggedBox('a'))));
    expect(withKernel('manifold', () => sidesOfTags(change(taggedBox('a'))))).toEqual(expected);
  });

  it('stay on the faces that offset() moves', () => {
    withKernel('manifold', () => {
      const larger = unwrap(offset(taggedBox('a'), 2));
      expect(sidesOfTags(larger)).toEqual(SIDES.map((side) => [side]));
    });
  });

  it('go with the color and the origin of a face', () => {
    withKernel('manifold', () => {
      const solid = box(20, 20, 20);
      const top = getFaces(solid).filter((face) => sideOf(face) === 'top');
      setShapeOrigin(solid, 7);
      const moved = translate(colorFaces(solid, top, '#ff0000'), [0, 0, 5]);
      const colors = getFaces(moved).map((face) => [sideOf(face), getFaceColor(moved, face)]);
      expect(colors.filter(([, color]) => color)).toEqual([['top', expect.anything()]]);
      expect(new Set(getFaceOrigins(moved)?.values())).toEqual(new Set([7]));
      expect(getFaceOrigins(moved)?.size).toBe(6);
    });
  });
});
