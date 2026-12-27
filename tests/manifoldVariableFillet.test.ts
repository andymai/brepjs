// @vitest-environment node
import { describe, it, beforeAll, expect } from 'vitest';
import { initKernel, initOCCT } from './setup.js';
import { withKernel, box, getEdges, isOk, variableFillet } from '@/index.js';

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
});
