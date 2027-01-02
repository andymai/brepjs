// @vitest-environment node
import { describe, it, beforeAll, expect } from 'vitest';
import { initKernel, initOCCT } from './setup.js';
import {
  withKernel,
  box,
  curveIsClosed,
  getEdges,
  isErr,
  isOk,
  isSameShape,
  variableFillet,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import { extractEdges } from '@/kernel/manifold/nativeEdges.js';

let haveManifold = false;
beforeAll(async () => {
  await initOCCT();
  try {
    await initKernel('manifold');
    haveManifold = true;
  } catch {
    haveManifold = false;
  }
}, 60_000);

describe('manifold variableFillet', () => {
  it.for([1, 2])('accepts an edge of the solid for an end radius of %s', (radius, { skip }) => {
    if (!haveManifold) skip();
    withKernel('manifold', () => {
      using solid = box(10, 10, 10);
      const [edge] = getEdges(solid);
      if (!edge) throw new Error('no edge');
      const result = variableFillet(solid, edge, [
        { param: 0, radius: 1 },
        { param: 1, radius },
      ]);
      expect(isOk(result)).toBe(true);
      if (isOk(result)) result.value[Symbol.dispose]();
    });
  });

  it('refuses an edge of another solid', ({ skip }) => {
    if (!haveManifold) skip();
    withKernel('manifold', () => {
      using solid = box(10, 10, 10);
      using other = box(10, 10, 10);
      const [edge] = getEdges(other);
      if (!edge) throw new Error('no edge');
      const result = variableFillet(solid, edge, [
        { param: 0, radius: 2 },
        { param: 1, radius: 1 },
      ]);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) expect(result.error.code).toBe('VARIABLE_FILLET_FAILED');
    });
  });

  it('says that an edge of a box is not closed', ({ skip }) => {
    if (!haveManifold) skip();
    withKernel('manifold', () => {
      using solid = box(10, 10, 10);
      expect(getEdges(solid).map((edge) => curveIsClosed(edge))).toEqual(Array(12).fill(false));
    });
  });

  it('says that the loop between two faces is closed', ({ skip }) => {
    if (!haveManifold) skip();
    const [loop, ...others] = extractEdges({
      numProp: 3,
      vertProperties: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0.3, 0.3, 2]),
      triVerts: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]),
      faceID: new Uint32Array([0, 1, 1, 1]),
    });
    expect(others).toEqual([]);
    expect(getKernel('manifold').curveIsClosed(loop)).toBe(true);
  });

  it('finds an edge of the solid again, and no other edge', ({ skip }) => {
    if (!haveManifold) skip();
    withKernel('manifold', () => {
      using solid = box(10, 10, 10);
      const first = getEdges(solid);
      const again = getEdges(solid);
      expect(first).toHaveLength(12);
      first.forEach((edge, i) => {
        expect(again.map((other) => isSameShape(edge, other))).toEqual(
          again.map((_, j) => j === i)
        );
      });
    });
  });
});
