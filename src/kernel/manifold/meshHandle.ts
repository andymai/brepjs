import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import type { KernelShape } from '@/kernel/types.js';
import { OCCT_KERNEL_IDS } from '@/kernel/capabilities.js';
import { getKernel } from '@/kernel/index.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { OpNode } from './opGraph.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifold-3d object type gap
export type ManifoldSolid = any;

export interface ManifoldShape {
  readonly manifold: ManifoldSolid;
  readonly node: OpNode;
}

export function wrap(manifold: ManifoldSolid, node: OpNode): ManifoldShape {
  return { manifold, node };
}

export function unwrap(shape: ManifoldShape): ManifoldSolid {
  return shape.manifold;
}

// A pass-through op (no geometric change available) must still yield a distinct
// manifold object so two handles never alias the same one — otherwise the
// adapter's dispose() double-frees. translate by zero returns a fresh Manifold.
export function cloneSolid(solid: ManifoldSolid): ManifoldSolid {
  return typeof solid?.translate === 'function' ? solid.translate([0, 0, 0]) : solid;
}

export function nodeOf(shape: ManifoldShape): OpNode {
  return shape.node;
}

export function asManifoldShape(shape: KernelShape): ManifoldShape | undefined {
  if (shape && typeof shape === 'object' && 'manifold' in shape && 'node' in shape) {
    return shape as ManifoldShape;
  }
  return undefined;
}

/** The OCCT-family kernel that the op-graph can replay onto. */
export function resolveOcct(): KernelAdapter | undefined {
  for (const id of OCCT_KERNEL_IDS) {
    try {
      return getKernel(id);
    } catch {
      // not registered under this id — try the next
    }
  }
  return undefined;
}

export function occtOrThrow(method: string): KernelAdapter {
  const occt = resolveOcct();
  if (!occt) {
    throw new UnsupportedKernelOperationError(
      `manifold: ${method} requires a registered occt kernel; none is available`
    );
  }
  return occt;
}

// Caches the replayed OCCT B-rep (a KernelShape) per op-node. KernelShape is `any`,
// so the value type is left implicit; dispose() frees these so they don't leak.
export const brepCache: WeakMap<OpNode, KernelShape> = new WeakMap();
