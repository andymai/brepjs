import { beforeAll, describe, expect, it } from 'vitest';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import { initKernel } from './setup.js';
import {
  box,
  checkBoolean,
  DisposalScope,
  extrude,
  face,
  isValid,
  line,
  unwrap,
  wireLoop,
  type ClosedWire,
  type PlanarWire,
  type Shape3D,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

/** A prism on an outline that crosses itself, so the kernel reports it as not valid. */
function selfCrossingPrism(): Shape3D {
  using scope = new DisposalScope();
  const edges = [
    line([0, 0, 0], [10, 10, 0]),
    line([10, 10, 0], [10, 0, 0]),
    line([10, 0, 0], [0, 10, 0]),
    line([0, 10, 0], [0, 0, 0]),
  ].map((edge) => scope.register(edge));
  const outline = scope.register(unwrap(wireLoop(edges)) as ClosedWire & PlanarWire);
  return unwrap(extrude(scope.register(unwrap(face(outline))), [0, 0, 5]));
}

describe.skipIf(shouldSkipSuite('checkBoolean.notValid'))(
  'checkBoolean with an operand that is not valid',
  () => {
    it.each(['base', 'tool'] as const)('names the %s', (operand) => {
      using good = box(10, 10, 10);
      using bad = selfCrossingPrism();
      expect(isValid(bad)).toBe(false);
      const [base, tool] = operand === 'base' ? [bad, good] : [good, bad];
      const result = checkBoolean(base, tool, 'fuse');
      expect(result.valid).toBe(false);
      expect(result.issues).toEqual([
        { operand, issue: 'not-valid', message: expect.any(String) as string },
      ]);
    });
  }
);
