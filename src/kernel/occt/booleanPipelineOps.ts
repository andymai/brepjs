/**
 * Opaque boolean pipeline — executes chained operations in a single WASM call.
 *
 * Used by DefaultAdapter. Requires BooleanPipeline C++ class in WASM build; the
 * adapter has no `booleanPipeline` without it, so the caller runs its fallback.
 */

import type { KernelInstance, KernelShape } from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';

export type PipelineOp = 'fuse' | 'cut' | 'intersect';

export interface PipelineStep {
  readonly op: PipelineOp;
  readonly tool: KernelShape;
}

const OP_CODES: Readonly<Record<PipelineOp, number>> = { fuse: 0, cut: 1, intersect: 2 };

/**
 * Execute a chained boolean pipeline in the C++ BooleanPipeline class (zero
 * JS↔WASM bridge crossings between steps, auto-skips UnifySameDomain on
 * intermediates).
 */
export function executeBooleanPipeline(
  oc: KernelInstance,
  base: KernelShape,
  steps: readonly PipelineStep[],
  options: { glueMode?: number | undefined; fuzzyValue?: number | undefined } = {}
): KernelShape | null {
  const { glueMode = 0, fuzzyValue = 0 } = options;
  const pipeline = new oc.BooleanPipeline();
  try {
    for (const step of steps) {
      pipeline.addStep(OP_CODES[step.op], step.tool);
    }
    const result = pipeline.execute(base, glueMode, fuzzyValue);
    if (result.IsNull()) return null;
    return result;
  } finally {
    pipeline.delete();
  }
}

/** Co-located factory: returns the boolean-pipeline slice of {@link KernelAdapter} bound to `oc`. */
export function makeBooleanPipelineOps(oc: KernelInstance): Pick<KernelAdapter, 'booleanPipeline'> {
  if (typeof oc.BooleanPipeline !== 'function') return {};
  return {
    booleanPipeline: (base, steps, options) => executeBooleanPipeline(oc, base, steps, options),
  };
}
