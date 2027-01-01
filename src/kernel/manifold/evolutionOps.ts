/**
 * History-tracking operation variants for the manifold adapter.
 *
 * Each `*WithHistory` op runs its plain counterpart on Manifold, and `faceHistory.ts` finds the
 * faces of the result that come from a face of an input. Without input hashes, nobody needs the
 * history, and the evolution is empty.
 * @module
 */

import type { KernelEvolutionOps } from '@/kernel/interfaces/evolutionOps.js';
import type { BooleanDiagnostics, DiagnosticOperationResult, KernelShape } from '@/kernel/types.js';
import type { ManifoldModule } from './helpers.js';
import { makeBooleanOps } from './booleanOps.js';
import { type FaceSources, facesInOrder, facesInPlane } from './faceHistory.js';
import { faceShift, makeModifierOps } from './modifierOps.js';
import { makeTopologyOps } from './topologyOps.js';
import { makeTransformOps } from './transformOps.js';

const NO_DIAGNOSTICS: BooleanDiagnostics = {
  hasErrors: false,
  hasWarnings: false,
  messages: [],
};

// brepjs-patterns-disable: max-function-lines
export function makeEvolutionOps(module: ManifoldModule): KernelEvolutionOps {
  const transform = makeTransformOps(module);
  const boolean = makeBooleanOps(module);
  const modifier = makeModifierOps(module);
  const topology = makeTopologyOps(module);

  const tracked =
    (sourcesOf: FaceSources) =>
    (
      inputs: readonly KernelShape[],
      hashes: readonly number[],
      bound: number,
      shape: KernelShape
    ): DiagnosticOperationResult => {
      const modified = new Map<number, number[]>();
      const deleted = new Set(hashes);
      const evolution = { modified, generated: new Map<number, number[]>(), deleted };
      if (hashes.length === 0) return { shape, evolution, diagnostics: NO_DIAGNOSTICS };
      const facesOf = (owner: KernelShape) => topology.iterShapes(owner, 'face');
      const faces = facesOf(shape);
      sourcesOf(inputs.flatMap(facesOf), faces).forEach((sources, i) => {
        for (const source of sources) {
          const hash = topology.hashCode(source, bound);
          deleted.delete(hash);
          const results = modified.get(hash) ?? [];
          results.push(topology.hashCode(faces[i], bound));
          modified.set(hash, results);
        }
      });
      return { shape, evolution, diagnostics: NO_DIAGNOSTICS };
    };
  const moved = tracked(facesInOrder);
  const partOf = tracked(facesInPlane());

  return {
    translateWithHistory: (shape, x, y, z, hashes, bound) =>
      moved([shape], hashes, bound, transform.translate(shape, x, y, z)),
    rotateWithHistory: (shape, angle, hashes, bound, axis, center) =>
      moved([shape], hashes, bound, transform.rotate(shape, angle, axis, center)),
    mirrorWithHistory: (shape, origin, normal, hashes, bound) =>
      moved([shape], hashes, bound, transform.mirror(shape, origin, normal)),
    scaleWithHistory: (shape, center, factor, hashes, bound) =>
      moved([shape], hashes, bound, transform.scale(shape, center, factor)),
    generalTransformWithHistory: (shape, linear, translation, isOrthogonal, hashes, bound) =>
      moved(
        [shape],
        hashes,
        bound,
        transform.generalTransform(shape, linear, translation, isOrthogonal)
      ),
    fuseWithHistory: (shape, tool, hashes, bound, options) =>
      partOf([shape, tool], hashes, bound, boolean.fuse(shape, tool, options)),
    cutWithHistory: (shape, tool, hashes, bound, options) =>
      partOf([shape, tool], hashes, bound, boolean.cut(shape, tool, options)),
    intersectWithHistory: (shape, tool, hashes, bound, options) =>
      partOf([shape, tool], hashes, bound, boolean.intersect(shape, tool, options)),
    filletWithHistory: (shape, edges, radius, hashes, bound) =>
      partOf([shape], hashes, bound, modifier.fillet(shape, edges, radius)),
    chamferWithHistory: (shape, edges, distance, hashes, bound) =>
      partOf([shape], hashes, bound, modifier.chamfer(shape, edges, distance)),
    shellWithHistory: (shape, faces, thickness, hashes, bound, tolerance) =>
      partOf([shape], hashes, bound, modifier.shell(shape, faces, thickness, tolerance)),
    thickenWithHistory: (shape, thickness, hashes, bound) =>
      tracked(facesInPlane(faceShift(module, Math.abs(thickness))))(
        [shape],
        hashes,
        bound,
        modifier.thicken(shape, thickness)
      ),
    offsetWithHistory: (shape, distance, hashes, bound, tolerance) =>
      tracked(facesInPlane(faceShift(module, distance)))(
        [shape],
        hashes,
        bound,
        modifier.offset(shape, distance, tolerance)
      ),
    draftWithHistory: (shape, faces, pullDirection, neutralPlane, angleDeg, hashes, bound) =>
      partOf(
        [shape],
        hashes,
        bound,
        modifier.draft(shape, faces, pullDirection, neutralPlane, angleDeg)
      ),
    applyComposedTransformWithHistory: (shape, transformHandle, hashes, bound) =>
      moved([shape], hashes, bound, transform.transform(shape, transformHandle)),
  };
}
