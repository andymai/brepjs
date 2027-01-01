// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  box,
  cut,
  cutWithEvolution,
  fillet,
  fuse,
  getEdges,
  intersect,
  mirror,
  offset,
  rotate,
  scale,
  sphere,
  translate,
  unwrap,
  withKernel,
  type Shape3D,
  type ValidSolid,
  type Vec3,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import { facesInOrder, facesInPlane } from '@/kernel/manifold/faceHistory.js';
import type { NativeFace } from '@/kernel/manifold/nativeFaces.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('manifold');
}, 60_000);

const facesOf = (solid: Shape3D): NativeFace[] =>
  getKernel('manifold').iterShapes(solid.wrapped, 'face');
const near = (values: readonly number[]) => values.map((value) => expect.closeTo(value, 3));
const cube = (at: Vec3 = [0, 0, 0]): ValidSolid => translate(box(20, 20, 20), at);

/** The distance of the plane of a face from the origin, in the direction of `normal`. */
const distance = ({ center }: NativeFace, [x, y, z]: Vec3) =>
  center[0] * x + center[1] * y + center[2] * z;

/** Make sure that each source is in the plane of its result face, and give the number of sources. */
function countSources(inputs: Shape3D[], result: Shape3D, moved = 0): number[] {
  const faces = facesOf(result);
  return facesInPlane(() => moved)(inputs.flatMap(facesOf), faces).map((sources, i) => {
    const face = faces[i] as NativeFace;
    for (const source of sources as NativeFace[]) {
      expect(Math.abs(distance({ ...face, center: source.normal }, face.normal))).toBeCloseTo(1, 3);
      expect(distance(source, face.normal)).toBeCloseTo(distance(face, face.normal) - moved, 3);
    }
    return sources.length;
  });
}

describe('the sources of the faces on Manifold', () => {
  it.each<[string, (solid: ValidSolid) => Shape3D, (point: Vec3) => Vec3]>([
    ['translate()', (solid) => translate(solid, [1, 2, 3]), ([x, y, z]) => [x + 1, y + 2, z + 3]],
    ['rotate()', (solid) => rotate(solid, 90), ([x, y, z]) => [-y, x, z]],
    ['mirror()', (solid) => mirror(solid, { normal: [1, 0, 0] }), ([x, y, z]) => [-x, y, z]],
    ['scale()', (solid) => scale(solid, 2), ([x, y, z]) => [2 * x, 2 * y, 2 * z]],
  ])('are the faces before %s', (_name, move, moved) => {
    withKernel('manifold', () => {
      using solid = cube([5, 6, 7]);
      using result = move(solid);
      const faces = facesOf(result);
      const sources = facesInOrder(facesOf(solid), faces).flat() as NativeFace[];
      expect(sources).toHaveLength(6);
      sources.forEach((source, i) => {
        expect(faces[i]?.center).toEqual(near(moved(source.center)));
      });
    });
  });

  it.each([
    ['fuse()', fuse, 12],
    ['cut()', cut, 9],
    ['intersect()', intersect, 6],
  ])('are in the same plane after %s', (_name, combine, count) => {
    withKernel('manifold', () => {
      using base = cube();
      using tool = cube([10, 5, 5]);
      using result = unwrap(combine(base, tool));
      expect(countSources([base, tool], result)).toEqual(Array(count).fill(1));
    });
  });

  it('are the moved faces after an offset, and only the flat sides after a fillet', () => {
    withKernel('manifold', () => {
      using solid = cube();
      using larger = unwrap(offset(solid, 2));
      using smaller = unwrap(offset(solid, -2));
      using rounded = unwrap(fillet(solid, getEdges(solid), 2));
      const found = (counts: number[]) => counts.filter((count) => count > 0);
      expect(found(countSources([solid], larger, 2))).toEqual(Array(6).fill(1));
      expect(found(countSources([solid], smaller, -2))).toEqual(Array(6).fill(1));
      expect(found(countSources([solid], rounded))).toEqual(Array(6).fill(1));
    });
  });

  it('are found quickly for a sphere, which has thousands of facets', { timeout: 20_000 }, () => {
    withKernel('manifold', () => {
      using ball = sphere(5);
      using tool = cube();
      const { shape, evolution } = unwrap(cutWithEvolution(ball, tool));
      using result = shape;
      expect(facesOf(ball).length).toBeGreaterThan(1000);
      expect([...evolution.modified.values()].flat()).toHaveLength(facesOf(result).length);
    });
  });

  it('are not searched for an offset of a solid without metadata', () => {
    withKernel('manifold', () => {
      const search = vi.spyOn(getKernel('manifold'), 'offsetWithHistory');
      using solid = cube();
      using larger = unwrap(offset(solid, 2));
      expect(facesOf(larger).length).toBeGreaterThan(6);
      expect(search.mock.calls.map((call) => call[2])).toEqual([[]]);
      search.mockRestore();
    });
  });

  it('are in the evolution of an operation', () => {
    withKernel('manifold', () => {
      using base = cube();
      using tool = cube([10, 5, 5]);
      const kernel = getKernel('manifold');
      const bound = 2 ** 31 - 1;
      const hashesOf = (solid: Shape3D) =>
        facesOf(solid).map((face) => kernel.hashCode(face, bound));
      const moved = kernel.translateWithHistory(base.wrapped, 1, 2, 3, hashesOf(base), bound);
      using turned = rotate(base, 30, { axis: [1, 2, 3] });
      const grown = [
        kernel.thickenWithHistory(turned.wrapped, 2, hashesOf(turned), bound),
        kernel.offsetWithHistory(turned.wrapped, 2, hashesOf(turned), bound),
        kernel.offsetWithHistory(turned.wrapped, -2, hashesOf(turned), bound),
      ];
      const holed = unwrap(cutWithEvolution(base, tool));
      using result = holed.shape;
      const counts = [moved, ...grown, holed].map(({ evolution }) => [
        [...evolution.modified.values()].flat().length,
        evolution.deleted.size,
      ]);
      for (const { shape } of [moved, ...grown]) kernel.dispose(shape);
      expect(facesOf(result)).toHaveLength(9);
      expect(counts).toEqual([...Array(4).fill([6, 0]), [9, 3]]);
    });
  });
});
