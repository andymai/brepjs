/**
 * KernelEvolutionOps — operations with shape history tracking.
 *
 * These variants of boolean, transform, and modifier operations return an
 * {@link OperationResult} containing both the result shape and a
 * {@link ShapeEvolution} record that maps input face hashes to output face
 * hashes. Used by `propagateOrigins` and other shape history systems.
 *
 * @see {@link KernelBooleanOps} for non-history boolean variants.
 * @see {@link KernelTransformOps} for non-history transform variants.
 * @see {@link KernelModifierOps} for non-history modifier variants.
 */

import type {
  BooleanOptions,
  DiagnosticOperationResult,
  KernelShape,
  KernelType,
  OperationResult,
} from '@/kernel/types.js';
import type { ChamferDistAngleEdge } from './modifierOps.js';

export interface KernelEvolutionOps {
  translateWithHistory(
    shape: KernelShape,
    x: number,
    y: number,
    z: number,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  /** {@link KernelTransformOps.rotate} with face history: `angle` is in radians. */
  rotateWithHistory(
    shape: KernelShape,
    angle: number,
    inputFaceHashes: number[],
    hashUpperBound: number,
    axis?: readonly [number, number, number],
    center?: readonly [number, number, number]
  ): OperationResult;
  mirrorWithHistory(
    shape: KernelShape,
    origin: readonly [number, number, number],
    normal: readonly [number, number, number],
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  scaleWithHistory(
    shape: KernelShape,
    center: readonly [number, number, number],
    factor: number,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  generalTransformWithHistory(
    shape: KernelShape,
    linear: readonly [number, number, number, number, number, number, number, number, number],
    translation: readonly [number, number, number],
    isOrthogonal: boolean,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  fuseWithHistory(
    shape: KernelShape,
    tool: KernelShape,
    inputFaceHashes: number[],
    hashUpperBound: number,
    options?: BooleanOptions
  ): DiagnosticOperationResult;
  cutWithHistory(
    shape: KernelShape,
    tool: KernelShape,
    inputFaceHashes: number[],
    hashUpperBound: number,
    options?: BooleanOptions
  ): DiagnosticOperationResult;
  intersectWithHistory(
    shape: KernelShape,
    tool: KernelShape,
    inputFaceHashes: number[],
    hashUpperBound: number,
    options?: BooleanOptions
  ): DiagnosticOperationResult;
  /**
   * N-way fuse with face history across every input. Kernels without it get
   * `fuseAll` plus hash-based origin propagation instead.
   */
  fuseAllWithHistory?:
    | ((
        shapes: KernelShape[],
        inputFaceHashes: number[],
        hashUpperBound: number,
        options?: BooleanOptions
      ) => DiagnosticOperationResult)
    | undefined;
  /** N-way cut with face history across the base and every tool. */
  cutAllWithHistory?:
    | ((
        shape: KernelShape,
        tools: KernelShape[],
        inputFaceHashes: number[],
        hashUpperBound: number,
        options?: BooleanOptions
      ) => DiagnosticOperationResult)
    | undefined;
  filletWithHistory(
    shape: KernelShape,
    edges: KernelShape[],
    radius: number | [number, number] | ((edge: KernelShape) => number | [number, number]),
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  chamferWithHistory(
    shape: KernelShape,
    edges: KernelShape[],
    distance: number | [number, number] | ((edge: KernelShape) => number | [number, number]),
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  /**
   * {@link KernelModifierOps.chamferDistAngles} with face history. Optional, and
   * may throw `UnsupportedKernelOperationError` on a build without it: there a
   * distance-angle chamfer carries over face origins only, matched by hash and
   * geometry.
   */
  chamferDistAnglesWithHistory?(
    shape: KernelShape,
    edges: ReadonlyArray<ChamferDistAngleEdge>,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  shellWithHistory(
    shape: KernelShape,
    faces: KernelShape[],
    thickness: number,
    inputFaceHashes: number[],
    hashUpperBound: number,
    tolerance?: number
  ): OperationResult;
  thickenWithHistory(
    shape: KernelShape,
    thickness: number,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
  offsetWithHistory(
    shape: KernelShape,
    distance: number,
    inputFaceHashes: number[],
    hashUpperBound: number,
    tolerance?: number
  ): OperationResult;

  draftWithHistory(
    shape: KernelShape,
    faces: KernelShape[],
    pullDirection: [number, number, number],
    neutralPlane: [number, number, number],
    angleDeg: number | ((face: KernelShape) => number),
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;

  /**
   * Move faces of a solid along their normals, face i by `distances[i]` and
   * every other face by `others`, with face history. The faces around them
   * extend or trim to meet them, and a face's distance also moves the faces
   * tangent to it. Positive moves a face out of the material.
   * Optional: only occt-wasm >= 5.26.0 has it.
   */
  moveFacesWithHistory?(
    shape: KernelShape,
    faces: KernelShape[],
    distances: number[],
    others: number,
    inputFaceHashes: number[],
    hashUpperBound: number,
    tolerance?: number
  ): OperationResult;

  /**
   * Move the part of a shape on the `normal` side of the plane through
   * `origin` by `distance` along `normal`, with face history. The faces that
   * cross the plane get longer or shorter. A negative distance takes out a
   * slab of that thickness behind the plane. The shape between the plane and
   * its moved copy must be a prism along the normal.
   * Optional: only occt-wasm >= 5.27.0 has it.
   */
  stretchWithHistory?(
    shape: KernelShape,
    origin: [number, number, number],
    normal: [number, number, number],
    distance: number,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;

  /**
   * Move a planar face of a shape along its outward normal, with everything
   * between it and the nearest prism section behind it, with face history.
   * Optional: only occt-wasm >= 5.27.0 has it.
   */
  stretchFaceWithHistory?(
    shape: KernelShape,
    face: KernelShape,
    distance: number,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;

  /** Apply a composed transform to a shape with history tracking. */
  applyComposedTransformWithHistory(
    shape: KernelShape,
    transformHandle: KernelType,
    inputFaceHashes: number[],
    hashUpperBound: number
  ): OperationResult;
}
