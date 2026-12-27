/**
 * Centralized metadata propagation pipeline for kernel operations.
 *
 * All kernel operations that produce new shapes from inputs need to propagate
 * three kinds of metadata: face origins, face tags, and face colors. This
 * module provides the shared plumbing so that booleanFns, modifierFns, and
 * transform functions don't duplicate the same ~20-line block.
 */

import type { KernelShape, ShapeEvolution } from '@/kernel/types.js';
import { getKernel } from '@/kernel/index.js';
import type { AnyShape, Dimension } from '@/core/shapeTypes.js';
import { HASH_CODE_MAX } from '@/core/constants.js';
import { GeometryCleanupError } from '@/core/cleanupError.js';
import {
  getFaceOrigins,
  propagateOriginsFromEvolution,
  propagateOriginsByHash,
} from './originTrackingFns.js';
import { propagateFaceTagsFromEvolution, hasFaceTags } from './faceTagFns.js';
import { propagateColorsFromEvolution, hasColorMetadata } from './colorFns.js';
import { propagateFaceRolesFromEvolution, hasFaceRoles } from './faceRoleFns.js';
import { subShapeHashes } from '@/topology/topologyQueryFns.js';

// ---------------------------------------------------------------------------
// Face hash collection
// ---------------------------------------------------------------------------

/**
 * Collect ALL face hashes from input shapes for WithHistory kernel methods.
 *
 * Fast-path: returns empty array when no inputs have any metadata (origins,
 * tags, or colors), avoiding expensive WASM topology exploration.
 */
/**
 * O(1) check: does a shape carry any propagatable metadata (face origins,
 * tags, colors, or recorded roles)? Lets callers skip both expensive face iteration and
 * metadata-preserving slow paths when there's nothing to preserve.
 */
export function hasAnyMetadata(shape: AnyShape<Dimension>): boolean {
  return (
    getFaceOrigins(shape) !== undefined ||
    hasFaceTags(shape) ||
    hasColorMetadata(shape) ||
    hasFaceRoles(shape)
  );
}

/**
 * Face hashes for an operation that only moves metadata to its result. With
 * no metadata on an input there is nothing to move, and the list is empty so
 * the kernel tracks no face.
 */
export function collectInputFaceHashes(inputs: readonly AnyShape<Dimension>[]): number[] {
  // O(1) check: skip expensive face iteration when no metadata exists
  if (!inputs.some(hasAnyMetadata)) return [];
  return allInputFaceHashes(inputs);
}

/**
 * Every face hash of the inputs. An operation whose caller asks for the
 * evolution must track each face: the answer cannot depend on whether a shape
 * has metadata.
 */
export function allInputFaceHashes(inputs: readonly AnyShape<Dimension>[]): number[] {
  // Only the face hashes are needed (a membership set for the kernel), so use
  // subShapeHashes: the native occt-wasm 3.7.0 path reads them without a
  // handle for each face.
  const hashes: number[] = [];
  for (const input of inputs) hashes.push(...subShapeHashes(input, 'face'));
  return hashes;
}

// ---------------------------------------------------------------------------
// Full propagation pipeline
// ---------------------------------------------------------------------------

/**
 * Propagate all metadata (origins, tags, colors, recorded roles) from inputs to result
 * using a kernel-provided ShapeEvolution record.
 *
 * This is the standard pipeline for any operation that returns
 * `{ shape, evolution }` from a WithHistory kernel method.
 */
export function propagateAllMetadata(
  evolution: ShapeEvolution,
  inputs: readonly AnyShape<Dimension>[],
  result: AnyShape<Dimension>
): void {
  propagateOriginsFromEvolution(evolution, inputs, result);
  propagateFaceTagsFromEvolution(evolution, inputs, result);
  propagateColorsFromEvolution(evolution, inputs, result);
  propagateFaceRolesFromEvolution(evolution, inputs, result);
}

/**
 * Fallback metadata propagation when no ShapeEvolution is available.
 *
 * Matches result faces to input faces by hash code (and geometric fallback).
 * Used by operations that don't support WithHistory (e.g., native fuseAll).
 *
 * **Limitation:** Only propagates face origins. Face tags and face colors
 * require a ShapeEvolution record to map input→output face hashes, so they
 * are lost through this path. Batch booleans (`fuseAll`, `cutAll`) therefore
 * have weaker metadata guarantees than pairwise booleans (`fuse`, `cut`).
 */
export function propagateMetadataByHash(
  inputs: readonly AnyShape<Dimension>[],
  result: AnyShape<Dimension>
): void {
  propagateOriginsByHash(inputs, result);
}

/**
 * Propagate metadata through an operation on one shape that reports no
 * ShapeEvolution but keeps the hash of every face it does not change.
 *
 * Those faces keep all their metadata. A face that the operation changed keeps
 * only its origin, as in {@link propagateMetadataByHash}.
 */
export function propagateUnchangedFaceMetadata(
  input: AnyShape<Dimension>,
  result: AnyShape<Dimension>
): void {
  if (!hasAnyMetadata(input)) return;
  const kept = new Set(subShapeHashes(result, 'face'));
  const deleted = new Set(allInputFaceHashes([input]).filter((hash) => !kept.has(hash)));
  propagateAllMetadata({ modified: new Map(), generated: new Map(), deleted }, [input], result);
  propagateMetadataByHash([input], result);
}

/**
 * Propagate all metadata through a *rigid relocation* (a `locate` re-tag).
 *
 * A relocated shape shares the source's TShape, so its faces correspond 1:1 to
 * the source faces in iteration order — but carry new, location-dependent
 * hashes, so the hash-keyed metadata must be re-keyed rather than left as-is.
 * This synthesizes a 1:1 `modified` evolution (source face hash → moved face
 * hash) and runs the standard propagation pipeline, so origins, tags, and
 * colors all survive a move at `locate` cost (O(faces)), not a full copy.
 *
 * A `copyShape` copy keeps the same 1:1 face order with new hashes, so this
 * re-keys metadata onto a copy too.
 *
 * Callers should gate on {@link hasAnyMetadata} first: with no metadata this
 * does pointless face iteration. The face counts always match for a rigid
 * relocation or a copy; the length guard is purely defensive.
 */
export function propagateMetadataThroughRelocation(
  source: AnyShape<Dimension>,
  moved: AnyShape<Dimension>
): void {
  const kernel = getKernel();
  const faces: KernelShape[] = [];
  using _temporaries = {
    [Symbol.dispose]() {
      const failures: unknown[] = [];
      for (const face of faces) {
        try {
          kernel.dispose(face);
        } catch (cause) {
          failures.push(
            new GeometryCleanupError({
              message: 'Relocation face cleanup failed',
              resourceKind: 'SHAPE',
              cause,
            })
          );
        }
      }
      if (failures.length > 0) throw new AggregateError(failures, 'Relocation face cleanup failed');
    },
  };
  const collect = (shape: KernelShape): KernelShape[] => {
    const collected: KernelShape[] = [];
    for (const face of kernel.iterShapes(shape, 'face')) {
      faces.push(face);
      collected.push(face);
    }
    return collected;
  };
  const srcFaces = collect(source.wrapped);
  const movedFaces = collect(moved.wrapped);
  if (srcFaces.length !== movedFaces.length) return;

  const modified = new Map<number, number[]>();
  for (let i = 0; i < srcFaces.length; i++) {
    const sf = srcFaces[i];
    const mf = movedFaces[i];
    if (sf === undefined || mf === undefined) continue;
    modified.set(kernel.hashCode(sf, HASH_CODE_MAX), [kernel.hashCode(mf, HASH_CODE_MAX)]);
  }
  propagateAllMetadata({ modified, generated: new Map(), deleted: new Set() }, [source], moved);
}
