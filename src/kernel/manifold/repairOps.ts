/**
 * Validation and repair for the manifold adapter.
 *
 * Manifold's invariant is watertight, 2-manifold output: every native op
 * produces a valid solid by construction. Validation therefore reports valid
 * for any non-empty solid with a clean status, and the heal/fix operations are
 * identities — there is nothing to repair in a manifold mesh. Vertex merge and
 * degenerate-edge removal report zero changes for the same reason.
 * @module
 */

import type { KernelRepairOps } from '@/kernel/interfaces/repairOps.js';
import type { KernelShape } from '@/kernel/types.js';
import type { ManifoldModule } from './helpers.js';
import type { ManifoldShape } from './meshHandle.js';

export function isWellFormed(shape: KernelShape): boolean {
  const ms = shape as ManifoldShape | null;
  const solid = ms?.manifold;
  if (!solid) return false;
  // In manifold-3d 4, isEmpty() throws for a solid with an error. In version 3, that
  // solid is empty, and the first releases have a status that is not a string.
  const status: unknown = solid.status?.();
  if (typeof status === 'string' && status !== 'NoError') return false;
  return !solid.isEmpty?.();
}

export function makeRepairOps(_module: ManifoldModule): KernelRepairOps {
  return {
    isValid: (shape) => isWellFormed(shape),
    isValidStrict: (shape) => isWellFormed(shape),
    healSolid: (shape) => (isWellFormed(shape) ? shape : null),
    healFace: (shape) => shape,
    healWire: (wire) => wire,
    mergeCoincidentVertices: () => 0,
    removeDegenerateEdges: () => 0,
    fixFaceOrientations: () => 0,
    fixShape: (shape) => shape,
    fixSelfIntersection: (wire) => wire,
  };
}
