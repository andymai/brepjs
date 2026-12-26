import { getKernel } from '../../../../src/kernel/index.js';
import { OcctWasmAdapter } from '../../../../src/kernel/occtWasm/occtWasmAdapter.js';

/** Live shapes in the kernel arena, with those that no JavaScript handle can see. */
export function nativeShapeCount(): number {
  const adapter: unknown = getKernel();
  if (!(adapter instanceof OcctWasmAdapter)) {
    throw new Error('nativeShapeCount needs the occt-wasm kernel');
  }
  const raw = adapter.retainedKernelOwner?.getRawKernel() as
    { getShapeCount?: () => number } | undefined;
  const count = raw?.getShapeCount?.();
  if (count === undefined) throw new Error('getShapeCount() is not available on this kernel');
  return count;
}

/**
 * How many more shapes are live after `run` than before it. `run` must be synchronous,
 * so that no finalizer can free a shape in the middle, and must free all that it owns.
 */
export function leakedShapes(run: () => void): number {
  const before = nativeShapeCount();
  run();
  return nativeShapeCount() - before;
}
