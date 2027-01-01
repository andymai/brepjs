import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  chamferWithEvolution,
  filletWithEvolution,
  getEdges,
  unwrapErr,
  type Edge,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('per-edge callback of the evolution operations', () => {
  it.each([
    ['filletWithHistory', filletWithEvolution, 'FILLET_FAILED'],
    ['chamferWithHistory', chamferWithEvolution, 'CHAMFER_FAILED'],
  ] as const)('%s gets an error for an edge that has no value', (method, operation, code) => {
    using block = box(10, 10, 10);
    const [selected, other] = getEdges(block) as [Edge, Edge];
    const kernel = getKernel();
    // Two different edges can have the same hash.
    vi.spyOn(kernel, 'hashCode').mockImplementation((shape) =>
      shape === selected.wrapped ? 1 : 2
    );
    vi.spyOn(kernel, method).mockImplementation((_shape, _edges, size) => {
      const lookUp = size as (edge: unknown) => number;
      expect(lookUp(selected.wrapped)).toBe(2);
      lookUp(other.wrapped);
      throw new Error('the lookup gave a value');
    });

    const error = unwrapErr(operation(block, [selected], () => 2));

    expect(error.code).toBe(code);
    expect(error.message).toContain('edge hash not found');
  });
});
