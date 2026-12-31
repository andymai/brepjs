// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  circle,
  getEdges,
  getFaces,
  getHashCode,
  getVertices,
  isEqualShape,
  isSameShape,
  line,
  polygon,
  unwrap,
  vertexPosition,
  wire,
  withKernel,
} from '@/index.js';
import { getAtOrThrow } from '@/utils/arrayAccess.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('manifold');
}, 60_000);

const onManifold = (run: () => void) => () => {
  withKernel('manifold', run);
};
const corner = () => unwrap(wire([line([0, 0, 0], [1, 0, 0]), line([1, 0, 0], [1, 1, 0])]));

describe('the identity of a shape on Manifold', () => {
  it(
    'is different for two lines, two wires, and a line and a wire',
    onManifold(() => {
      const shapes = [line([0, 0, 0], [1, 0, 0]), line([0, 0, 0], [0, 2, 0]), corner(), corner()];
      shapes.forEach((a, i) => {
        shapes.forEach((b, j) => {
          expect(isSameShape(a, b), `${i} and ${j}`).toBe(i === j);
          expect(isEqualShape(a, b), `${i} and ${j}`).toBe(i === j);
        });
      });
      expect(new Set(shapes.map(getHashCode)).size).toBe(4);
    })
  );

  it(
    'gives each face, edge and vertex of a box its own hash',
    onManifold(() => {
      const solid = box(2, 3, 4);
      const parts = [solid, ...getFaces(solid), ...getEdges(solid), ...getVertices(solid)];
      expect(parts).toHaveLength(1 + 6 + 12 + 8);
      expect(new Set(parts.map(getHashCode)).size).toBe(parts.length);
    })
  );

  it(
    'gives a vertex of an edge or a face the identity of the vertex of the solid',
    onManifold(() => {
      const solid = box(2, 3, 4);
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
    })
  );

  it(
    'gives the vertices of a shape without a mesh',
    onManifold(() => {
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
      for (const edge of getEdges(triangle)) expect(getVertices(edge)).toHaveLength(2);
    })
  );
});
