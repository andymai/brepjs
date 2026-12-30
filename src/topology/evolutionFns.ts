/**
 * Evolution-tracking variants of boolean and modifier operations.
 *
 * These functions mirror the standard fuse/cut/intersect/fillet/chamfer/shell
 * operations but additionally return the ShapeEvolution data, enabling
 * persistent face selections, constraint tracking, and custom face-level logic.
 */

import { getKernel } from '@/kernel/index.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { Edge, Face, Shape3D } from '@/core/shapeTypes.js';
import type { ValidSolid } from '@/core/validityTypes.js';
import { castResultShape, disposeResultShape, isShape3D } from '@/core/shapeTypes.js';
import { HASH_CODE_MAX } from '@/core/constants.js';
import { type Result, ok, err, isErr, tryCatch } from '@/core/result.js';
import { validationError, kernelError, BrepErrorCode } from '@/core/errors.js';
import type { BooleanOptions, KernelShape, ShapeEvolution } from '@/kernel/types.js';
import { castToShape3D, catchKernelFailure, withMetadata } from './booleanFns.js';
import { getEdges } from './shapeFns.js';
import { allInputFaceHashes, propagateAllMetadata } from './metadata/metadataPropagation.js';
import {
  chamferUnsupportedError,
  filletUnsupportedError,
  isFilletRadiusPair,
  FILLET_PAIR_HINT,
  FILLET_PAIR_MESSAGE,
  refuseForeignFaces,
  refuseNonFiniteEdgeValue,
  runMoveFaces,
  runStretch,
} from './modifierFns.js';
import { isPositiveSize, refuseNonPositive } from '@/core/sizeChecks.js';
import type { PlaneInput } from '@/core/planeTypes.js';
import type { FaceDistance, MoveFacesOptions } from './apiTypes.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Result of an operation with face evolution tracking. */
export interface EvolutionResult<T> {
  readonly shape: T;
  readonly evolution: ShapeEvolution;
}

type EvolvedShape = Result<EvolutionResult<Shape3D>>;

// ---------------------------------------------------------------------------
// Pre-validation (inlined from booleanFns.ts to keep change self-contained)
// ---------------------------------------------------------------------------

function validateShape3D(shape: Shape3D, label: string): Result<undefined> {
  if (getKernel().isNull(shape.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, `${label} is a null shape`));
  }
  return ok(undefined);
}

function validateNotNull(
  shape: { wrapped: { IsNull(): boolean } },
  label: string
): Result<undefined> {
  if (getKernel().isNull(shape.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, `${label} is a null shape`));
  }
  return ok(undefined);
}

/** Copy the metadata of the inputs onto a result, and pair it with its evolution. */
function withEvolution<T extends Shape3D>(
  result: Result<T>,
  evolution: ShapeEvolution,
  inputs: Shape3D[]
): Result<EvolutionResult<T>> {
  const copied = withMetadata(result, (shape) => {
    propagateAllMetadata(evolution, inputs, shape);
  });
  return isErr(copied) ? copied : ok({ shape: copied.value, evolution });
}

// ---------------------------------------------------------------------------
// Edge callback resolution (inlined from modifierFns.ts)
// ---------------------------------------------------------------------------

/** Kernel-compatible callback type: looks up value by raw kernel shape hash. */
type KernelHashCallback<V> = (ocShape: KernelShape) => V;

function resolveEdgeCallback(
  selectedEdges: ReadonlyArray<Edge>,
  callbackFn: (edge: Edge) => number | [number, number] | null,
  code: string,
  isValidPair: (pair: readonly [number, number]) => boolean = ([a, b]) => a > 0 && b > 0
): Result<{
  edges: Edge[];
  kernelParam: KernelHashCallback<number | [number, number]>;
} | null> {
  const filteredEdges: Edge[] = [];
  const hashToValue = new Map<number, number | [number, number]>();

  for (const edge of selectedEdges) {
    const val = callbackFn(edge) ?? 0;
    if (typeof val === 'number' && val <= 0) continue;
    const valueErr = refuseNonFiniteEdgeValue(val, code);
    if (valueErr) return valueErr;
    if (Array.isArray(val) && !isValidPair(val)) continue;
    filteredEdges.push(edge);
    hashToValue.set(getKernel().hashCode(edge.wrapped, HASH_CODE_MAX), val);
  }
  if (filteredEdges.length === 0) return ok(null);

  const kernelParam: KernelHashCallback<number | [number, number]> = (ocEdge) => {
    const v = hashToValue.get(getKernel().hashCode(ocEdge, HASH_CODE_MAX));
    if (v === undefined) {
      throw new Error('fillet/chamfer: edge hash not found (possible hash collision)');
    }
    return v;
  };
  return ok({ edges: filteredEdges, kernelParam });
}

/** The error of a fillet or a chamfer when the kernel cannot list the edges. */
function edgeListError(name: 'Fillet' | 'Chamfer', size: Record<string, unknown>) {
  return (e: unknown) => {
    const message = `${name} operation failed: ${e instanceof Error ? e.message : String(e)}`;
    const metadata = { operation: name.toLowerCase(), ...size };
    return kernelError(`${name.toUpperCase()}_FAILED`, message, e, metadata);
  };
}

// ---------------------------------------------------------------------------
// Boolean evolution variants
// ---------------------------------------------------------------------------

/**
 * Fuse two 3D shapes together (boolean union), returning both the result
 * shape and the face evolution data.
 *
 * @param a - The first operand.
 * @param b - The second operand.
 * @param options - Boolean operation options.
 * @returns Ok with the fused shape and evolution, Err `FUSE_FAILED` with the kernel
 *   message when the kernel throws, or Err `FUSE_NOT_3D` when the result is not 3D.
 * @throws The reason of `options.signal`, when it aborts.
 */
export function fuseWithEvolution(
  a: ValidSolid,
  b: ValidSolid,
  options?: BooleanOptions
): Result<EvolutionResult<ValidSolid>>;
export function fuseWithEvolution(
  a: Shape3D,
  b: Shape3D,
  options?: BooleanOptions
): Result<EvolutionResult<Shape3D>>;
export function fuseWithEvolution(
  a: Shape3D,
  b: Shape3D,
  { optimisation = 'none', simplify = false, signal, fuzzyValue }: BooleanOptions = {}
): Result<EvolutionResult<Shape3D>> {
  if (signal?.aborted) throw signal.reason;
  const checkA = validateShape3D(a, 'fuseWithEvolution: first operand');
  if (isErr(checkA)) return checkA;
  const checkB = validateShape3D(b, 'fuseWithEvolution: second operand');
  if (isErr(checkB)) return checkB;
  const options = { optimisation, simplify, fuzzyValue };
  return catchKernelFailure('fuse', signal, () => fuseOnKernel(a, b, options));
}

function fuseOnKernel(a: Shape3D, b: Shape3D, options: BooleanOptions): EvolvedShape {
  const inputFaceHashes = allInputFaceHashes([a, b]);
  const { shape: resultShape, evolution } = getKernel().fuseWithHistory(
    a.wrapped,
    b.wrapped,
    inputFaceHashes,
    HASH_CODE_MAX,
    options
  );
  const fuseResult = castToShape3D(
    resultShape,
    'FUSE_NOT_3D',
    'Fuse did not produce a 3D shape',
    'Common causes: overlapping coplanar faces, zero-thickness geometry, or non-manifold input. Run isValid() on each operand, and run autoHeal() only on one that returns false.'
  );
  return withEvolution(fuseResult, evolution, [a, b]);
}

/**
 * Cut a tool shape from a base shape (boolean subtraction), returning both
 * the result shape and the face evolution data.
 *
 * @param base - The shape to cut from.
 * @param tool - The shape to subtract.
 * @param options - Boolean operation options.
 * @returns Ok with the cut shape and evolution, Err `CUT_FAILED` with the kernel
 *   message when the kernel throws, or Err `CUT_NOT_3D` when the result is not 3D.
 * @throws The reason of `options.signal`, when it aborts.
 */
export function cutWithEvolution(
  base: ValidSolid,
  tool: ValidSolid,
  options?: BooleanOptions
): Result<EvolutionResult<ValidSolid>>;
export function cutWithEvolution(
  base: Shape3D,
  tool: Shape3D,
  options?: BooleanOptions
): Result<EvolutionResult<Shape3D>>;
export function cutWithEvolution(
  base: Shape3D,
  tool: Shape3D,
  { optimisation = 'none', simplify = false, signal, fuzzyValue }: BooleanOptions = {}
): Result<EvolutionResult<Shape3D>> {
  if (signal?.aborted) throw signal.reason;
  const checkBase = validateShape3D(base, 'cutWithEvolution: base');
  if (isErr(checkBase)) return checkBase;
  const checkTool = validateShape3D(tool, 'cutWithEvolution: tool');
  if (isErr(checkTool)) return checkTool;
  const options = { optimisation, simplify, fuzzyValue };
  return catchKernelFailure('cut', signal, () => cutOnKernel(base, tool, options));
}

function cutOnKernel(base: Shape3D, tool: Shape3D, options: BooleanOptions): EvolvedShape {
  const inputFaceHashes = allInputFaceHashes([base, tool]);
  const { shape: resultShape, evolution } = getKernel().cutWithHistory(
    base.wrapped,
    tool.wrapped,
    inputFaceHashes,
    HASH_CODE_MAX,
    options
  );
  const cutResult = castToShape3D(
    resultShape,
    'CUT_NOT_3D',
    'Cut did not produce a 3D shape',
    'Common causes: tool does not fully intersect the base, or produces a zero-thickness sliver. Ensure the tool extends through the shape.'
  );
  return withEvolution(cutResult, evolution, [base, tool]);
}

/**
 * Compute the intersection of two shapes (boolean common), returning both
 * the result shape and the face evolution data.
 *
 * @param a - The first operand.
 * @param b - The second operand.
 * @param options - Boolean operation options.
 * @returns Ok with the intersection and evolution, Err `INTERSECT_FAILED` with the kernel
 *   message when the kernel throws, or Err `INTERSECT_NOT_3D` when the result is not 3D.
 * @throws The reason of `options.signal`, when it aborts.
 */
export function intersectWithEvolution(
  a: ValidSolid,
  b: ValidSolid,
  options?: BooleanOptions
): Result<EvolutionResult<ValidSolid>>;
export function intersectWithEvolution(
  a: Shape3D,
  b: Shape3D,
  options?: BooleanOptions
): Result<EvolutionResult<Shape3D>>;
export function intersectWithEvolution(
  a: Shape3D,
  b: Shape3D,
  { simplify = false, signal, fuzzyValue }: BooleanOptions = {}
): Result<EvolutionResult<Shape3D>> {
  if (signal?.aborted) throw signal.reason;
  const checkA = validateShape3D(a, 'intersectWithEvolution: first operand');
  if (isErr(checkA)) return checkA;
  const checkB = validateShape3D(b, 'intersectWithEvolution: second operand');
  if (isErr(checkB)) return checkB;
  const options = { simplify, fuzzyValue };
  return catchKernelFailure('intersect', signal, () => intersectOnKernel(a, b, options));
}

function intersectOnKernel(a: Shape3D, b: Shape3D, options: BooleanOptions): EvolvedShape {
  const inputFaceHashes = allInputFaceHashes([a, b]);
  const { shape: resultShape, evolution } = getKernel().intersectWithHistory(
    a.wrapped,
    b.wrapped,
    inputFaceHashes,
    HASH_CODE_MAX,
    options
  );
  const intResult = castToShape3D(
    resultShape,
    'INTERSECT_NOT_3D',
    'Intersect did not produce a 3D shape',
    'Shapes may not overlap. Verify they share a common volume before intersecting.'
  );
  return withEvolution(intResult, evolution, [a, b]);
}

// ---------------------------------------------------------------------------
// Modifier evolution variants
// ---------------------------------------------------------------------------

/**
 * Apply a fillet (rounded edge) to selected edges, returning both
 * the result shape and the face evolution data.
 *
 * @param shape - The shape to modify.
 * @param edges - Edges to fillet. Pass `undefined` to fillet all edges.
 * @param radius - Constant radius, variable radius `[r1, r2]`, or per-edge callback.
 * @returns Err `INVALID_FILLET_RADIUS` when a number or a pair is not positive and finite. A pair
 *   with one 0 passes this check, but occt-wasm and some brepkit-wasm versions before 4.12.8 cannot
 *   build it. A callback that returns 0 or less leaves that edge out (`FILLET_NO_EDGES` if no edge is
 *   left). One that returns another value that is not finite gives `INVALID_FILLET_RADIUS`. Different
 *   radii give `UNSUPPORTED_CAPABILITY` on occt-wasm before 5.9, and on some brepkit-wasm versions
 *   before 4.6.9. `FILLET_FAILED` holds the kernel message when the kernel throws.
 */
// brepjs-patterns-disable: max-function-lines
export function filletWithEvolution(
  shape: ValidSolid,
  edges: ReadonlyArray<Edge> | undefined,
  radius: number | [number, number] | ((edge: Edge) => number | [number, number] | null)
): Result<EvolutionResult<ValidSolid>> {
  const check = validateNotNull(shape, 'filletWithEvolution: shape');
  if (isErr(check)) return check;
  if (typeof radius === 'number' && !isPositiveSize(radius)) {
    return err(
      validationError(
        'INVALID_FILLET_RADIUS',
        'Fillet radius must be positive and finite',
        undefined,
        undefined,
        'Provide a positive, finite radius greater than 0'
      )
    );
  }
  if (Array.isArray(radius) && !(radius.every(Number.isFinite) && isFilletRadiusPair(radius))) {
    return err(
      validationError(
        'INVALID_FILLET_RADIUS',
        FILLET_PAIR_MESSAGE,
        undefined,
        undefined,
        FILLET_PAIR_HINT
      )
    );
  }

  const listed = tryCatch(() => edges ?? getEdges(shape), edgeListError('Fillet', { radius }));
  if (isErr(listed)) return listed;
  const selectedEdges = listed.value;
  if (selectedEdges.length === 0) {
    return err(
      validationError(
        BrepErrorCode.FILLET_NO_EDGES,
        'No edges found for fillet',
        undefined,
        undefined,
        'Check that the shape has edges, or adjust your edge finder criteria'
      )
    );
  }

  try {
    let filteredEdges: Edge[];
    let kernelRadius: number | [number, number] | KernelHashCallback<number | [number, number]>;

    if (typeof radius === 'function') {
      const resolution = resolveEdgeCallback(
        selectedEdges,
        radius,
        BrepErrorCode.INVALID_FILLET_RADIUS,
        isFilletRadiusPair
      );
      if (isErr(resolution)) return resolution;
      const resolved = resolution.value;
      if (!resolved) {
        return err(
          validationError(
            BrepErrorCode.FILLET_NO_EDGES,
            'No edges with positive radius for fillet',
            undefined,
            undefined,
            'Check that the radius callback returns positive values'
          )
        );
      }
      filteredEdges = resolved.edges;
      kernelRadius = resolved.kernelParam;
    } else {
      filteredEdges = [...selectedEdges];
      kernelRadius = radius;
    }

    const inputFaceHashes = allInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().filletWithHistory(
      shape.wrapped,
      filteredEdges.map((e) => e.wrapped),
      kernelRadius,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    const cast = castResultShape(resultShape);
    if (!isShape3D(cast)) {
      disposeResultShape(cast);
      return err(kernelError(BrepErrorCode.FILLET_NOT_3D, 'Fillet result is not a 3D shape'));
    }
    return withEvolution(ok(cast as ValidSolid), evolution, [shape]);
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) return err(filletUnsupportedError(e));
    const raw = e instanceof Error ? e.message : String(e);
    return err(
      kernelError('FILLET_FAILED', `Fillet operation failed: ${raw}`, e, {
        operation: 'fillet',
        edgeCount: selectedEdges.length,
        radius,
      })
    );
  }
}

/**
 * Apply a chamfer (beveled edge) to selected edges, returning both
 * the result shape and the face evolution data.
 *
 * @param shape - The shape to modify.
 * @param edges - Edges to chamfer. Pass `undefined` to chamfer all edges.
 * @param distance - Symmetric distance, asymmetric `[d1, d2]`, or per-edge callback.
 * @returns Err `UNSUPPORTED_CAPABILITY` when the kernel cannot build the
 *   distances asked for, `INVALID_CHAMFER_DISTANCE` when a number or a pair is not positive and
 *   finite. A callback that returns 0 or less leaves that edge out (`CHAMFER_NO_EDGES` if no edge is
 *   left). One that returns another value that is not finite gives `INVALID_CHAMFER_DISTANCE`.
 *   Different distances give `UNSUPPORTED_CAPABILITY` before occt-wasm 5.9, and on brepkit when they
 *   are for different edges. `CHAMFER_FAILED` holds the kernel message when the kernel throws.
 */
// brepjs-patterns-disable: max-function-lines
export function chamferWithEvolution(
  shape: ValidSolid,
  edges: ReadonlyArray<Edge> | undefined,
  distance: number | [number, number] | ((edge: Edge) => number | [number, number] | null)
): Result<EvolutionResult<ValidSolid>> {
  const check = validateNotNull(shape, 'chamferWithEvolution: shape');
  if (isErr(check)) return check;
  if (typeof distance === 'number' && !isPositiveSize(distance)) {
    return err(
      validationError(
        'INVALID_CHAMFER_DISTANCE',
        'Chamfer distance must be positive and finite',
        undefined,
        undefined,
        'Provide a positive, finite distance greater than 0'
      )
    );
  }
  if (Array.isArray(distance) && !distance.every(isPositiveSize)) {
    return err(
      validationError(
        'INVALID_CHAMFER_DISTANCE',
        'Chamfer distances must both be positive and finite',
        undefined,
        undefined,
        'Both distance values must be finite and greater than 0'
      )
    );
  }

  const listed = tryCatch(() => edges ?? getEdges(shape), edgeListError('Chamfer', { distance }));
  if (isErr(listed)) return listed;
  const selectedEdges = listed.value;
  if (selectedEdges.length === 0) {
    return err(validationError(BrepErrorCode.CHAMFER_NO_EDGES, 'No edges found for chamfer'));
  }

  try {
    let filteredEdges: Edge[];
    let kernelDistance: number | [number, number] | KernelHashCallback<number | [number, number]>;

    if (typeof distance === 'function') {
      const resolution = resolveEdgeCallback(
        selectedEdges,
        distance,
        BrepErrorCode.INVALID_CHAMFER_DISTANCE
      );
      if (isErr(resolution)) return resolution;
      const resolved = resolution.value;
      if (!resolved) {
        return err(
          validationError(
            BrepErrorCode.CHAMFER_NO_EDGES,
            'No edges with positive distance for chamfer'
          )
        );
      }
      filteredEdges = resolved.edges;
      kernelDistance = resolved.kernelParam;
    } else {
      filteredEdges = [...selectedEdges];
      kernelDistance = distance;
    }

    const inputFaceHashes = allInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().chamferWithHistory(
      shape.wrapped,
      filteredEdges.map((e) => e.wrapped),
      kernelDistance,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    const cast = castResultShape(resultShape);
    if (!isShape3D(cast)) {
      disposeResultShape(cast);
      return err(kernelError(BrepErrorCode.CHAMFER_NOT_3D, 'Chamfer result is not a 3D shape'));
    }
    return withEvolution(ok(cast as ValidSolid), evolution, [shape]);
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) return err(chamferUnsupportedError(e));
    const raw = e instanceof Error ? e.message : String(e);
    return err(
      kernelError('CHAMFER_FAILED', `Chamfer operation failed: ${raw}`, e, {
        operation: 'chamfer',
        edgeCount: selectedEdges.length,
        distance,
      })
    );
  }
}

/**
 * Create a hollow shell by removing faces and offsetting remaining walls,
 * returning both the result shape and the face evolution data.
 *
 * @param shape - The solid to hollow out.
 * @param faces - Faces to remove.
 * @param thickness - Wall thickness.
 * @param tolerance - Shell operation tolerance (default 1e-3).
 * @returns Err `INVALID_THICKNESS` when the thickness is not positive and finite,
 *   `FACE_NOT_IN_SHAPE` when a face is not a face of `shape`, or `SHELL_FAILED` with the kernel
 *   message when the kernel throws.
 */
export function shellWithEvolution(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  thickness: number,
  tolerance = 1e-3
): Result<EvolutionResult<Shape3D>> {
  const check = validateNotNull(shape, 'shellWithEvolution: shape');
  if (isErr(check)) return check;
  const sizeErr = refuseNonPositive(thickness, 'INVALID_THICKNESS', 'Shell thickness');
  if (sizeErr) return sizeErr;
  if (faces.length === 0) {
    return err(validationError('NO_FACES', 'At least one face must be specified for shell'));
  }

  try {
    const foreign = refuseForeignFaces(shape, faces, 'shellWithEvolution');
    if (foreign) return foreign;

    const inputFaceHashes = allInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().shellWithHistory(
      shape.wrapped,
      faces.map((f) => f.wrapped),
      thickness,
      inputFaceHashes,
      HASH_CODE_MAX,
      tolerance
    );
    const cast = castResultShape(resultShape);
    if (!isShape3D(cast)) {
      disposeResultShape(cast);
      return err(kernelError('SHELL_RESULT_NOT_3D', 'Shell result is not a 3D shape'));
    }
    return withEvolution(ok(cast), evolution, [shape]);
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    return err(
      kernelError('SHELL_FAILED', `Shell operation failed: ${raw}`, e, {
        operation: 'shell',
        faceCount: faces.length,
        thickness,
      })
    );
  }
}

/**
 * Move faces of a solid along their normals, returning both the result shape
 * and the face evolution data. See {@link moveFaces} in `brepjs` for the
 * behaviour. The history reports each input face as modified into its face of
 * the result, so face tags and colors follow it.
 *
 * @param shape - The solid whose faces move.
 * @param faces - Faces of `shape` to move.
 * @param distance - One distance, or a per-face callback. Positive moves a
 *   face out of the material.
 * @returns Err `MOVE_FACES_FAILED` with the kernel message when the kernel throws.
 */
export function moveFacesWithEvolution(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  distance: FaceDistance,
  options: MoveFacesOptions = {}
): Result<EvolutionResult<Shape3D>> {
  return runMoveFaces(shape, faces, distance, options, true);
}

/**
 * Stretch a solid at a plane or behind a planar face, returning both the
 * result shape and the face evolution data. See {@link stretch} in `brepjs`
 * for the behaviour. The history reports each input face as modified into
 * its face of the result, so face tags and colors follow it.
 *
 * @param shape - The solid to stretch.
 * @param at - A plane, or a planar face of `shape`.
 * @param distance - How far the part past the plane moves. Positive moves it
 *   along the normal of the plane, or out of the material for a face.
 * @returns Err `STRETCH_FAILED` with the kernel message when the kernel throws.
 */
export function stretchWithEvolution(
  shape: ValidSolid,
  at: Face | PlaneInput,
  distance: number
): Result<EvolutionResult<Shape3D>> {
  return runStretch(shape, at, distance, true);
}
