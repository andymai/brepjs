import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  curveLength,
  cylinder,
  edgeFinder,
  faceFinder,
  getCurveType,
  getEdges,
  getFaces,
  getHashCode,
  getSurfaceType,
  measureArea,
  normalAt,
  unwrap,
  type Edge,
  type Face,
  type ShapeFinder,
  type Solid,
} from '@/index.js';
import { initKernel } from './setup.js';

const SNIPPET_MODULE = '../apps/playground/src/lib/finderSnippet.js';

interface SnippetBuilders {
  buildFaceFinderSnippet(info: object): string;
  buildEdgeFinderSnippet(info: object): string;
}

const SnippetFunction = Object.getPrototypeOf(function () {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => unknown;

function runSnippet<T extends Edge | Face>(snippet: string): ShapeFinder<T> {
  const run = new SnippetFunction('faceFinder', 'edgeFinder', 'normalAt', `return ${snippet};`);
  return run(faceFinder, edgeFinder, normalAt) as ShapeFinder<T>;
}

function faceSnippet(face: Face): string {
  return snippets.buildFaceFinderSnippet({
    faceId: getHashCode(face),
    surfaceType: unwrap(getSurfaceType(face)),
    area: unwrap(measureArea(face)),
    normal: normalAt(face),
  });
}

function edgeSnippet(edge: Edge): string {
  return snippets.buildEdgeFinderSnippet({
    edgeId: getHashCode(edge),
    curveType: getCurveType(edge),
    length: curveLength(edge),
  });
}

function facesFoundPerFace(solid: Solid): number[][] {
  const faces = getFaces(solid);
  return faces.map((face) => {
    const found = runSnippet<Face>(faceSnippet(face)).findAll(solid);
    return found.map((match) => faces.indexOf(match));
  });
}

let snippets: SnippetBuilders;

describe('playground finder snippet', () => {
  beforeAll(async () => {
    await initKernel();
    snippets = (await import(SNIPPET_MODULE)) as SnippetBuilders;
  }, 30_000);

  it('finds only the picked face of a box', () => {
    using solid = box(10, 20, 30);
    expect(facesFoundPerFace(solid)).toEqual([[0], [1], [2], [3], [4], [5]]);
  });

  it('names the import that a face finder needs', () => {
    using solid = box(10, 20, 30);
    for (const face of getFaces(solid)) {
      expect(faceSnippet(face)).toContain("import { normalAt } from 'brepjs'");
    }
  });

  it('finds only the picked face of a cylinder', () => {
    using solid = cylinder(5, 20);
    expect(facesFoundPerFace(solid)).toEqual([[0], [1], [2]]);
  });

  it('finds the edges that have the type and length of the picked edge', () => {
    using solid = box(10, 20, 30);
    for (const edge of getEdges(solid)) {
      const found = runSnippet<Edge>(edgeSnippet(edge)).findAll(solid);
      expect(found).toContain(edge);
      expect(found).toHaveLength(4);
    }
  });
});
