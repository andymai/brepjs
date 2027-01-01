// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  cut,
  fillet,
  findFacesByTag,
  fuse,
  getBounds,
  getEdges,
  getFaceColor,
  getFaceOrigins,
  getFaces,
  intersect,
  colorFaces,
  mirror,
  normalAt,
  offset,
  rotate,
  scale,
  setShapeOrigin,
  shell,
  sphere,
  tagFaces,
  translate,
  unwrap,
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

  it('are found quickly on a sphere, which has thousands of facets', () => {
    withKernel('manifold', () => {
      const ball = sphere(5);
      tagFaces(ball, getFaces(ball), 'ball');
      expect(getFaces(ball).length).toBeGreaterThan(1000);
      const moved = unwrap(cut(ball, box(10, 10, 10)));
      expect(findFacesByTag(moved, 'ball').length).toBe(getFaces(moved).length - 3);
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
