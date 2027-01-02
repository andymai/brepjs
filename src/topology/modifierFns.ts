/**
 * Functional modifier operations — fillet, chamfer, shell, thicken, offset, draft.
 *
 * These are standalone functions that operate on branded shape types
 * and return Result values.
 */

import { getKernel, getKernelCapabilities } from '@/kernel/index.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import { faultyEdgeIndexesOf } from '@/kernel/faultyEdges.js';
import type {
  Edge,
  Face,
  Shell,
  Solid,
  Shape3D,
  AnyShape,
  Dimension,
  Vertex,
} from '@/core/shapeTypes.js';
import type { ValidSolid } from '@/core/validityTypes.js';
import {
  castResultShape,
  castResultShapeWithKnownType,
  disposeResultShape,
  isShape3D,
  isSolid,
} from '@/core/shapeTypes.js';
import { HASH_CODE_MAX } from '@/core/constants.js';
import { type Result, type Err, ok, err, isErr } from '@/core/result.js';
import type { BrepError } from '@/core/errors.js';
import {
  getSuggestionForCode,
  kernelError,
  safeIndex,
  unsupportedError,
  validationError,
  BrepErrorCode,
} from '@/core/errors.js';
import { withMetadata } from './booleanFns.js';
import { validateNotNull } from './validateNotNull.js';
import { getEdges, isSameShape } from './shapeFns.js';
import { getFaces } from './topologyQueryFns.js';
import {
  allInputFaceHashes,
  collectInputFaceHashes,
  propagateAllMetadata,
  propagateMetadataByHash,
  propagateUnchangedFaceMetadata,
} from './metadata/metadataPropagation.js';
import { checkThickResult, kernelRefusal, type ThickResultSpec } from './thickResultCheck.js';
import {
  isPositiveSize,
  refuseNonFinite,
  refuseNonFiniteVec,
  refuseNonPositive,
} from '@/core/sizeChecks.js';
import type { Vec3 } from '@/core/types.js';
import type { Plane, PlaneInput } from '@/core/planeTypes.js';
import { resolvePlane } from '@/core/planeOps.js';
import type { DraftAngle, FaceDistance, MoveFacesOptions } from './apiTypes.js';
import type { KernelShape, ShapeEvolution } from '@/kernel/types.js';

type ValuePair = readonly [number, number];

function isPositivePair([a, b]: ValuePair): boolean {
  return a > 0 && b > 0;
}

/**
 * A fillet's start and end radius: one may be 0, so the fillet runs out to
 * nothing at that end of the edge, but not both, and neither below 0.
 */
export function isFilletRadiusPair([start, end]: ValuePair): boolean {
  return start >= 0 && end >= 0 && (start > 0 || end > 0);
}

export const FILLET_PAIR_MESSAGE =
  'Fillet radii must be finite and not negative, and one must be positive';
export const FILLET_PAIR_HINT =
  'Give two finite radii. No radius can be negative, and one must be greater than 0. For a radius that runs to 0 at one end, use variableFillet() on occt-wasm, and brepkit-wasm 4.12.8 or later on brepkit.';

/**
 * Validate that a scalar is positive and that an `[a, b]` pair passes
 * `isValidPair` (both positive by default). Each value must be finite.
 * Returns an Err Result on failure, `undefined` on success.
 *
 * Function-type values (per-edge callbacks) are intentionally skipped here --
 * they are validated lazily in {@link resolveEdgeCallback} when each edge is processed.
 */
function validatePositiveParam(
  value: number | [number, number] | ((...args: never[]) => unknown),
  msgs: {
    code: string;
    scalar: string;
    pair: string;
    scalarHint: string;
    pairHint: string;
  },
  isValidPair: (pair: ValuePair) => boolean = isPositivePair
): Err<BrepError> | undefined {
  if (typeof value === 'number' && !isPositiveSize(value)) {
    return err(validationError(msgs.code, msgs.scalar, undefined, undefined, msgs.scalarHint));
  }
  if (Array.isArray(value) && !(value.every(Number.isFinite) && isValidPair(value))) {
    return err(validationError(msgs.code, msgs.pair, undefined, undefined, msgs.pairHint));
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Edge callback resolution (shared by fillet / chamfer)
// ---------------------------------------------------------------------------

/** Err with `code` when the value of a per-edge callback, or a part of it, is not finite. */
export function refuseNonFiniteEdgeValue(value: number | [number, number], code: string) {
  const label = 'The callback result for an edge';
  return Array.isArray(value)
    ? refuseNonFiniteVec(value, code, label)
    : refuseNonFinite(value, code, label);
}

/** Kernel-compatible callback type: looks up value by raw kernel shape hash. */
type KernelHashCallback<V> = (ocShape: KernelShape) => V;

/**
 * When the user supplies a per-edge callback, pre-filter edges and build a
 * hash-indexed lookup for the kernel. Returns `null` if no edges survive, and
 * an Err with `code` for a value that is not finite.
 */
function resolveEdgeCallback(
  selectedEdges: ReadonlyArray<Edge>,
  callbackFn: (edge: Edge) => number | [number, number] | null,
  code: string,
  isValidPair: (pair: ValuePair) => boolean = isPositivePair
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
      throw new Error('fillet/chamfer: edge hash not found — possible hash collision');
    }
    return v;
  };
  return ok({ edges: filteredEdges, kernelParam });
}

// ---------------------------------------------------------------------------
// Post-kernel finalization (shared by fillet / chamfer + others)
// ---------------------------------------------------------------------------

/**
 * Cast a kernel result to a Shape3D, propagate metadata, and wrap in `ok()`.
 * Returns an error if the result is not a 3D shape.
 */
function finalizeShape3D(
  evolution: ShapeEvolution,
  resultShape: unknown,
  inputs: ReadonlyArray<AnyShape<Dimension>>,
  not3dCode: string,
  not3dMessage: string
): Result<Shape3D> {
  const cast = castResultShape(resultShape);
  if (!isShape3D(cast)) {
    disposeResultShape(cast);
    return err(kernelError(not3dCode, not3dMessage));
  }
  return withMetadata(ok(cast), (shape) => {
    propagateAllMetadata(evolution, inputs, shape);
  });
}

// ---------------------------------------------------------------------------
// Draft callback resolution
// ---------------------------------------------------------------------------

function draftAngleError(angle: number): BrepError | undefined {
  if (Math.abs(angle) < 1e-10) {
    return validationError(
      BrepErrorCode.DRAFT_INVALID_ANGLE,
      'Draft angle cannot be zero',
      undefined,
      undefined,
      'Provide a non-zero angle in degrees'
    );
  }
  if (!(Math.abs(angle) < 90)) {
    return validationError(
      BrepErrorCode.DRAFT_INVALID_ANGLE,
      'Draft angle must be between -90 and 90 degrees (exclusive)',
      undefined,
      undefined,
      'Typical draft angles are 1-5 degrees for injection molding'
    );
  }
  return undefined;
}

/**
 * When the user supplies a per-face callback for draft angle, pre-filter
 * faces and build a hash-indexed lookup for the kernel.
 */
function resolveDraftCallback(
  faces: ReadonlyArray<Face>,
  angle: DraftAngle
): Result<{
  filteredFaces: Face[];
  kernelAngle: number | ((face: KernelShape) => number);
}> {
  if (typeof angle !== 'function') {
    return ok({ filteredFaces: [...faces], kernelAngle: angle });
  }

  const filteredFaces: Face[] = [];
  const hashToAngle = new Map<number, number>();
  for (const face of faces) {
    const a = angle(face);
    if (a === null || a === 0) continue;
    const angleErr = draftAngleError(a);
    if (angleErr) return err(angleErr);
    filteredFaces.push(face);
    hashToAngle.set(getKernel().hashCode(face.wrapped, HASH_CODE_MAX), a);
  }

  const kernelAngle = (ocFace: KernelShape) => {
    const a = hashToAngle.get(getKernel().hashCode(ocFace, HASH_CODE_MAX));
    if (a === undefined) {
      throw new Error('draft: face hash not found — possible hash collision');
    }
    return a;
  };
  return ok({ filteredFaces, kernelAngle });
}

/**
 * Thickens a surface (face or shell) into a solid by offsetting it.
 *
 * Takes a planar or non-planar surface shape and creates a solid
 * by offsetting it by the given thickness. Positive thickness offsets
 * along the surface normal; negative thickness offsets against it.
 *
 * @returns Err `THICKEN_INVALID_THICKNESS` when the thickness is not finite.
 */
export function thicken(shape: Face | Shell, thickness: number): Result<Solid> {
  const check = validateNotNull(shape, 'thicken: shape');
  if (isErr(check)) return check;
  const sizeErr = refuseNonFinite(thickness, BrepErrorCode.THICKEN_INVALID_THICKNESS, 'Thickness');
  if (sizeErr) return sizeErr;

  try {
    const inputFaceHashes = collectInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().thickenWithHistory(
      shape.wrapped,
      thickness,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    const cast = castResultShape(resultShape) as Solid;
    propagateAllMetadata(evolution, [shape], cast);
    return ok(cast);
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    return err(kernelError('THICKEN_FAILED', `Thicken operation failed: ${raw}`, e));
  }
}

// ---------------------------------------------------------------------------
// Fillet
// ---------------------------------------------------------------------------

type FilletRadiusArg =
  number | [number, number] | ((edge: Edge) => number | [number, number] | null);

type FilletKernelRadius = number | [number, number] | KernelHashCallback<number | [number, number]>;

/** Err with `code` when a closed edge has two different radii: its start and its end are one point. */
export function refusePairOnClosedEdge(
  edges: ReadonlyArray<Edge>,
  radius: FilletKernelRadius,
  code: string = BrepErrorCode.INVALID_FILLET_RADIUS
): Err<BrepError> | undefined {
  for (const { wrapped } of edges) {
    const value = typeof radius === 'function' ? radius(wrapped) : radius;
    if (typeof value === 'number' || value[0] === value[1]) continue;
    if (!getKernel().curveIsClosed(wrapped)) continue;
    return err(
      validationError(
        code,
        'A closed edge cannot have two different fillet radii, because its start and its end are one point',
        undefined,
        undefined,
        'Give one radius for each closed edge'
      )
    );
  }
  return undefined;
}

/**
 * Validate fillet inputs and resolve the user-supplied radius into a
 * kernel-ready value paired with the filtered edge list.
 */
function normalizeFilletInputs(
  shape: ValidSolid,
  edges: ReadonlyArray<Edge> | undefined,
  radius: FilletRadiusArg
): Result<{ filteredEdges: Edge[]; kernelRadius: FilletKernelRadius; selectedCount: number }> {
  const check = validateNotNull(shape, 'fillet: shape');
  if (isErr(check)) return check;
  const paramErr = validatePositiveParam(
    radius,
    {
      code: 'INVALID_FILLET_RADIUS',
      scalar: 'Fillet radius must be positive and finite',
      pair: FILLET_PAIR_MESSAGE,
      scalarHint: 'Provide a positive, finite radius greater than 0',
      pairHint: FILLET_PAIR_HINT,
    },
    isFilletRadiusPair
  );
  if (paramErr) return paramErr;

  const selectedEdges = edges ?? getEdges(shape);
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
    return ok({
      filteredEdges: resolved.edges,
      kernelRadius: resolved.kernelParam,
      selectedCount: selectedEdges.length,
    });
  }

  return ok({
    filteredEdges: [...selectedEdges],
    kernelRadius: radius,
    selectedCount: selectedEdges.length,
  });
}

/**
 * How a fillet closes the corner where three of its rounds meet at a vertex.
 * The three rounds must be straight, of one radius, and between flat faces.
 */
export interface FilletCorner {
  /** The vertex of the shape where the three rounds meet. */
  readonly vertex: Vertex;
  /**
   * How far back from the vertex the round along each edge stops. Each
   * distance reaches past where a rolling ball would stop the round, and
   * stops short of the edge's far end.
   */
  readonly setbacks?: ReadonlyArray<{ readonly edge: Edge; readonly distance: number }> | undefined;
  /**
   * `'rolling'` (the default) closes the corner with a ball, or with a
   * patch when set-backs are given. `'g2'` closes it with a patch that
   * holds each round's curvature.
   */
  readonly corner?: 'rolling' | 'g2' | undefined;
}

/** Options for {@link fillet}. */
export interface FilletOptions {
  readonly trackEvolution?: boolean | undefined;
  /**
   * Corners to set back or to close with a G2 patch. Takes a constant
   * radius and the brepkit kernel, and records no face evolution.
   */
  readonly corners?: readonly FilletCorner[] | undefined;
}

function filletWithCorners(
  shape: ValidSolid,
  edges: readonly Edge[],
  radius: FilletKernelRadius,
  corners: readonly FilletCorner[]
): Result<ValidSolid> {
  if (typeof radius !== 'number') {
    return err(
      validationError(
        'FILLET_CORNERS_NEED_CONSTANT_RADIUS',
        'fillet: corner options take one constant radius',
        undefined,
        undefined,
        'Pass a single number as the radius, or drop the corner options'
      )
    );
  }
  for (const c of corners) {
    if (c.setbacks?.some((s) => !(Number.isFinite(s.distance) && s.distance > 0))) {
      return err(
        validationError('FILLET_BAD_SETBACK', 'fillet: each corner set-back must be positive')
      );
    }
  }
  const kernel = getKernel();
  if (!kernel.filletCorners) {
    return err(filletCornersUnsupportedError());
  }
  const resultShape = kernel.filletCorners(
    shape.wrapped,
    edges.map((e) => e.wrapped),
    radius,
    corners.map((c) => ({
      vertex: c.vertex.wrapped,
      setbacks: c.setbacks?.map((s) => ({ edge: s.edge.wrapped, distance: s.distance })),
      corner: c.corner,
    }))
  );
  const cast = castResultShape(resultShape);
  if (!isShape3D(cast)) {
    disposeResultShape(cast);
    return err(kernelError(BrepErrorCode.FILLET_NOT_3D, 'Fillet result is not a 3D shape'));
  }
  return ok(cast as ValidSolid);
}

/**
 * Apply a fillet (rounded edge) to selected edges of a 3D shape.
 *
 * The kernel continues a fillet along the edges that are tangent to a selected edge. So it also
 * rounds such an edge when it is not in the list, or when the callback returns `null` for it.
 *
 * @param shape - The shape to modify.
 * @param edges - Edges to fillet. Pass `undefined` to fillet all edges.
 * @param radius - Constant radius, variable radius `[r1, r2]`, or per-edge callback.
 * @param options - Evolution tracking, and how chosen corners are closed.
 * @returns Err `INVALID_FILLET_RADIUS` when a number or a pair is not positive and finite, or when a
 *   closed edge has a pair of two different radii. On another edge, a pair
 *   with one 0 passes this check, but occt-wasm and some brepkit-wasm versions before 4.12.8 cannot
 *   build it. A callback that returns 0 or less leaves that edge out (`FILLET_NO_EDGES` if no edge is
 *   left). One that returns another value that is not finite gives `INVALID_FILLET_RADIUS`. Different
 *   radii give `UNSUPPORTED_CAPABILITY` on occt-wasm before 5.9, and on some brepkit-wasm versions
 *   before 4.6.9.
 */
export function fillet(
  shape: ValidSolid,
  edges: ReadonlyArray<Edge> | undefined,
  radius: number | [number, number] | ((edge: Edge) => number | [number, number] | null),
  { trackEvolution = true, corners }: FilletOptions = {}
): Result<ValidSolid> {
  const normalized = normalizeFilletInputs(shape, edges, radius);
  if (isErr(normalized)) return normalized;
  const { filteredEdges, kernelRadius, selectedCount } = normalized.value;

  try {
    const pairErr = refusePairOnClosedEdge(filteredEdges, kernelRadius);
    if (pairErr) return pairErr;
    if (corners && corners.length > 0) {
      return filletWithCorners(shape, filteredEdges, kernelRadius, corners);
    }
    const edgeShapes = filteredEdges.map((e) => e.wrapped);

    if (!trackEvolution) {
      const resultShape = getKernel().fillet(shape.wrapped, edgeShapes, kernelRadius);
      const cast = castResultShape(resultShape);
      if (!isShape3D(cast)) {
        disposeResultShape(cast);
        return err(kernelError(BrepErrorCode.FILLET_NOT_3D, 'Fillet result is not a 3D shape'));
      }
      return ok(cast as ValidSolid);
    }

    const inputFaceHashes = collectInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().filletWithHistory(
      shape.wrapped,
      edgeShapes,
      kernelRadius,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    return finalizeShape3D(
      evolution,
      resultShape,
      [shape],
      BrepErrorCode.FILLET_NOT_3D,
      'Fillet result is not a 3D shape'
    ) as Result<ValidSolid>;
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) {
      const cornered = corners !== undefined && corners.length > 0;
      return err(cornered ? filletCornersUnsupportedError(e) : filletUnsupportedError(e));
    }
    return err(
      edgeTreatmentError('fillet', e, filteredEdges, { edgeCount: selectedCount, radius })
    );
  }
}

const BREPKIT_RADIUS_LAW_HINT =
  'On brepkit, two different radii need brepkit-wasm 4.6.9 or later. If one of them is 0, use 4.12.8 or later.';
const FILLET_UNSUPPORTED_HINT = `Use one finite radius for all edges. On occt-wasm, two different radii need occt-wasm 5.9.0 or later, and both radii of a fillet() pair must be above 0: for a radius that runs to 0, use variableFillet() on one edge. ${BREPKIT_RADIUS_LAW_HINT}`;
const VARIABLE_FILLET_PROFILE_HINT = `Give variableFillet() two radius points, one at param 0 and one at param 1, or one point for the same radius on the full edge. ${BREPKIT_RADIUS_LAW_HINT}`;
const VARIABLE_FILLET_LINEAR_HINT = `Give variableFillet() one radius point, for the same radius on the full edge. ${BREPKIT_RADIUS_LAW_HINT}`;

/**
 * `UNSUPPORTED_CAPABILITY` for a fillet the kernel cannot build as asked, from
 * its `UnsupportedKernelOperationError`.
 */
export function filletUnsupportedError(
  e: unknown,
  suggestion = FILLET_UNSUPPORTED_HINT
): BrepError {
  const kernelId = getKernel().kernelId;
  const raw = e instanceof Error ? e.message : String(e);
  return unsupportedError(
    BrepErrorCode.UNSUPPORTED_CAPABILITY,
    `fillet: the ${kernelId} kernel cannot build this fillet (${raw})`,
    e,
    { kernel: kernelId, operation: 'fillet' },
    suggestion
  );
}

/** `UNSUPPORTED_CAPABILITY` for fillet corner options on a kernel that has none. */
function filletCornersUnsupportedError(e?: unknown): BrepError {
  const kernelId = getKernel().kernelId;
  const raw = e instanceof Error ? ` (${e.message})` : '';
  return unsupportedError(
    BrepErrorCode.UNSUPPORTED_CAPABILITY,
    `fillet: the ${kernelId} kernel cannot set back or patch a fillet's corners${raw}`,
    e,
    { kernel: kernelId, operation: 'fillet' },
    'Use the brepkit kernel with brepkit-wasm 4.10.0 or later, or drop options.corners'
  );
}

// ---------------------------------------------------------------------------
// Chamfer
// ---------------------------------------------------------------------------

/**
 * `FILLET_FAILED` / `CHAMFER_FAILED`, with `metadata.failedEdges` set to the
 * edges the kernel named when it could not build them (occt-wasm 5.8+).
 */
function edgeTreatmentError(
  operation: 'fillet' | 'chamfer',
  e: unknown,
  edges: ReadonlyArray<Edge>,
  metadata: Record<string, unknown>
): BrepError {
  const raw = e instanceof Error ? e.message : String(e);
  const indexes = faultyEdgeIndexesOf(e);
  const failedEdges = indexes?.flatMap((i) => edges[i] ?? []);
  const label = operation === 'fillet' ? 'Fillet' : 'Chamfer';
  return kernelError(
    operation === 'fillet' ? 'FILLET_FAILED' : 'CHAMFER_FAILED',
    `${label} operation failed: ${raw}`,
    e,
    { operation, ...metadata, ...(failedEdges ? { failedEdges } : {}) },
    failedEdges && failedEdges.length > 0
      ? `The ${operation} could not be built on metadata.failedEdges: use a smaller size there, or leave those edges out`
      : undefined
  );
}

/**
 * `UNSUPPORTED_CAPABILITY` for a chamfer the kernel cannot build as asked
 * (asymmetric or per-edge distances), from its `UnsupportedKernelOperationError`.
 */
export function chamferUnsupportedError(e: unknown): BrepError {
  const kernelId = getKernel().kernelId;
  const raw = e instanceof Error ? e.message : String(e);
  return unsupportedError(
    BrepErrorCode.UNSUPPORTED_CAPABILITY,
    `chamfer: the ${kernelId} kernel cannot build this chamfer (${raw})`,
    e,
    { kernel: kernelId, operation: 'chamfer' },
    'Use one symmetric distance for every edge, or use the occt-wasm kernel (5.9.0 or later)'
  );
}

/**
 * Apply a chamfer (beveled edge) to selected edges of a 3D shape.
 *
 * @param shape - The shape to modify.
 * @param edges - Edges to chamfer. Pass `undefined` to chamfer all edges.
 * @param distance - Symmetric distance, asymmetric `[d1, d2]`, or per-edge callback.
 * @returns Err `UNSUPPORTED_CAPABILITY` when the kernel cannot build the
 *   distances asked for, `INVALID_CHAMFER_DISTANCE` when a number or a pair is not positive and
 *   finite. A callback that returns 0 or less leaves that edge out (`CHAMFER_NO_EDGES` if no edge is
 *   left). One that returns another value that is not finite gives `INVALID_CHAMFER_DISTANCE`.
 *   Different distances give `UNSUPPORTED_CAPABILITY` before occt-wasm 5.9, and on brepkit when they
 *   are for different edges.
 */
export function chamfer(
  shape: ValidSolid,
  edges: ReadonlyArray<Edge> | undefined,
  distance: number | [number, number] | ((edge: Edge) => number | [number, number] | null)
): Result<ValidSolid> {
  const check = validateNotNull(shape, 'chamfer: shape');
  if (isErr(check)) return check;
  const paramErr = validatePositiveParam(distance, {
    code: 'INVALID_CHAMFER_DISTANCE',
    scalar: 'Chamfer distance must be positive and finite',
    pair: 'Chamfer distances must both be positive and finite',
    scalarHint: 'Provide a positive, finite distance greater than 0',
    pairHint: 'Both distance values must be finite and greater than 0',
  });
  if (paramErr) return paramErr;

  const selectedEdges = edges ?? getEdges(shape);
  if (selectedEdges.length === 0) {
    return err(validationError(BrepErrorCode.CHAMFER_NO_EDGES, 'No edges found for chamfer'));
  }

  let filteredEdges: Edge[] = [];
  try {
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

    const inputFaceHashes = collectInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().chamferWithHistory(
      shape.wrapped,
      filteredEdges.map((e) => e.wrapped),
      kernelDistance,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    return finalizeShape3D(
      evolution,
      resultShape,
      [shape],
      BrepErrorCode.CHAMFER_NOT_3D,
      'Chamfer result is not a 3D shape'
    ) as Result<ValidSolid>;
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) return err(chamferUnsupportedError(e));
    return err(
      edgeTreatmentError('chamfer', e, filteredEdges, {
        edgeCount: selectedEdges.length,
        distance,
      })
    );
  }
}

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

/**
 * Err `FACE_NOT_IN_SHAPE` when a face belongs to another shape. A kernel can ignore such a face or
 * take the face with the same index, and then the result looks correct but is not.
 */
export function refuseForeignFaces(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  operation: string
): Err<BrepError> | undefined {
  const kernel = getKernel();
  // Not the hash: two different faces can have the same hash.
  const own = getFaces(shape);
  const faceIndex = faces.findIndex((f) => !own.some((o) => kernel.isSame(o.wrapped, f.wrapped)));
  if (faceIndex === -1) return undefined;
  return err(
    validationError(
      BrepErrorCode.FACE_NOT_IN_SHAPE,
      `${operation}: face ${faceIndex} is not a face of the shape`,
      undefined,
      { faceIndex },
      `Pick the faces with getFaces() on the same shape passed to ${operation}`
    )
  );
}

/** A draft or an offset only moves the faces, but OCCT says that it generates each from its old face. */
function movedAsModified({ modified, generated, deleted }: ShapeEvolution): ShapeEvolution {
  const all = new Map(modified);
  for (const [hash, faces] of generated) all.set(hash, [...(all.get(hash) ?? []), ...faces]);
  return {
    modified: all,
    generated: new Map(),
    deleted: new Set([...deleted].filter((hash) => !generated.has(hash))),
  };
}

/** The wall check needs each face, but it reads only a native history. Metadata needs the others. */
function thickInputHashes(shape: ValidSolid): number[] {
  return getKernelCapabilities().nativeHistory === true
    ? allInputFaceHashes([shape])
    : collectInputFaceHashes([shape]);
}

function acceptThickResult(
  input: ValidSolid,
  cast: AnyShape,
  evolution: ShapeEvolution | undefined,
  spec: ThickResultSpec,
  propagateMetadata = true
): Result<ValidSolid> {
  let checked: Result<undefined>;
  try {
    if (isShape3D(cast) || getKernel().isNull(cast.wrapped)) {
      checked = checkThickResult(input, cast as Shape3D, evolution, spec);
    } else {
      checked = err(
        spec.operation === 'shell'
          ? kernelError('SHELL_RESULT_NOT_3D', 'Shell result is not a 3D shape')
          : kernelError('OFFSET_RESULT_NOT_3D', 'Offset result is not a 3D shape')
      );
    }
  } catch (e) {
    disposeResultShape(cast);
    throw e;
  }
  if (isErr(checked)) {
    disposeResultShape(cast);
    return checked;
  }
  if (evolution && propagateMetadata) {
    const history = spec.operation === 'offset' ? movedAsModified(evolution) : evolution;
    propagateAllMetadata(history, [input], cast);
  }
  return ok(cast as ValidSolid);
}

/**
 * Create a hollow shell by removing faces and offsetting remaining walls.
 *
 * @param shape - The solid to hollow out.
 * @param faces - Faces to remove.
 * @param thickness - Wall thickness.
 * @param tolerance - Shell operation tolerance (default 1e-3).
 * @returns Err `SHELL_NO_EFFECT` when the wall is too thick and the kernel
 *   hands back the input, `SHELL_INVALID_RESULT` when the result is not a
 *   usable hollow body, `INVALID_THICKNESS` when the thickness is not positive
 *   and finite, `FACE_NOT_IN_SHAPE` when a face is not a face of `shape`.
 */
export function shell(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  thickness: number,
  tolerance = 1e-3,
  { trackEvolution = true }: { trackEvolution?: boolean | undefined } = {}
): Result<ValidSolid> {
  const check = validateNotNull(shape, 'shell: shape');
  if (isErr(check)) return check;
  const sizeErr = refuseNonPositive(thickness, 'INVALID_THICKNESS', 'Shell thickness');
  if (sizeErr) return sizeErr;
  if (faces.length === 0) {
    return err(validationError('NO_FACES', 'At least one face must be specified for shell'));
  }

  const kernel = getKernel();
  const spec: ThickResultSpec = {
    operation: 'shell',
    distance: -thickness,
    tolerance,
    openedFaceHashes: new Set(faces.map((f) => kernel.hashCode(f.wrapped, HASH_CODE_MAX))),
  };
  try {
    const foreign = refuseForeignFaces(shape, faces, 'shell');
    if (foreign) return foreign;

    // With native history the wall check needs the evolution even when the
    // caller opted out of metadata tracking.
    if (!trackEvolution && getKernelCapabilities().nativeHistory !== true) {
      const resultShape = kernel.shell(
        shape.wrapped,
        faces.map((f) => f.wrapped),
        thickness,
        tolerance
      );
      return acceptThickResult(shape, castResultShape(resultShape), undefined, spec);
    }

    const { shape: resultShape, evolution } = kernel.shellWithHistory(
      shape.wrapped,
      faces.map((f) => f.wrapped),
      thickness,
      thickInputHashes(shape),
      HASH_CODE_MAX,
      tolerance
    );
    return acceptThickResult(shape, castResultShape(resultShape), evolution, spec, trackEvolution);
  } catch (e) {
    const refused = kernelRefusal(spec, e);
    if (refused) return refused;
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

// ---------------------------------------------------------------------------
// Offset
// ---------------------------------------------------------------------------

/**
 * Offset all faces of a shape by a given distance.
 *
 * @param shape - The shape to offset (must be a 3D shape with faces).
 * @param distance - Offset distance (positive = outward, negative = inward).
 * @param tolerance - Offset tolerance (default 1e-6).
 * @returns Err `OFFSET_INVALID_RESULT` when the offset consumes the body or
 *   gives no usable solid, `OFFSET_INVALID_DISTANCE` when the distance is not
 *   finite.
 */
export function offset(shape: ValidSolid, distance: number, tolerance = 1e-6): Result<ValidSolid> {
  const check = validateNotNull(shape, 'offset: shape');
  if (isErr(check)) return check;
  if (Math.abs(distance) < 1e-10) {
    return err(validationError('ZERO_OFFSET', 'Offset distance cannot be zero'));
  }
  const sizeErr = refuseNonFinite(distance, 'OFFSET_INVALID_DISTANCE', 'Offset distance');
  if (sizeErr) return sizeErr;

  const spec: ThickResultSpec = { operation: 'offset', distance, tolerance };
  try {
    const { shape: resultShape, evolution } = getKernel().offsetWithHistory(
      shape.wrapped,
      distance,
      thickInputHashes(shape),
      HASH_CODE_MAX,
      tolerance
    );
    return acceptThickResult(shape, castResultShape(resultShape), evolution, spec);
  } catch (e) {
    const refused = kernelRefusal(spec, e);
    if (refused) return refused;
    const raw = e instanceof Error ? e.message : String(e);
    return err(kernelError('OFFSET_FAILED', `Offset operation failed: ${raw}`, e));
  }
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

/**
 * Validate draft inputs (null shape, scalar angle bounds, faces non-empty).
 * Returns an Err Result on failure, `undefined` on success.
 */
function validateDraftInputs(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  angle: DraftAngle
): Err<BrepError> | undefined {
  const check = validateNotNull(shape, 'draft: shape');
  if (isErr(check)) return check;

  if (typeof angle === 'number') {
    const angleErr = draftAngleError(angle);
    if (angleErr) return err(angleErr);
  }

  if (faces.length === 0) {
    return err(
      validationError(
        BrepErrorCode.DRAFT_NO_FACES,
        'No faces specified for draft',
        undefined,
        undefined,
        'Select at least one face to apply the draft angle to'
      )
    );
  }

  return undefined;
}

/**
 * Take the one valid solid out of a draft result, or release the result.
 * Metadata moves to that solid and not to `resultShape`, which can be a
 * compound around it.
 */
function acceptDraftResult(
  evolution: ShapeEvolution,
  resultShape: KernelShape,
  input: ValidSolid,
  metadata: Record<string, unknown>
): Result<ValidSolid> {
  const cast = castResultShape(resultShape);
  if (!isShape3D(cast)) {
    disposeResultShape(cast);
    return err(kernelError(BrepErrorCode.DRAFT_NOT_3D, 'Draft result is not a 3D shape'));
  }
  const solid = soleSolid(cast);
  if (solid === undefined) {
    return err(
      kernelError(
        BrepErrorCode.DRAFT_FAILED,
        'draft: the result is not one solid',
        undefined,
        metadata
      )
    );
  }
  let valid: boolean;
  try {
    valid = getKernel().isValid(solid.wrapped);
  } catch (e) {
    disposeResultShape(solid);
    throw e;
  }
  if (!valid) {
    disposeResultShape(solid);
    return err(
      kernelError(
        BrepErrorCode.DRAFT_FAILED,
        'draft: the result is not a valid solid. Use a smaller angle or a larger corner radius',
        undefined,
        metadata
      )
    );
  }
  propagateAllMetadata(movedAsModified(evolution), [input], solid);
  return ok(solid as ValidSolid);
}

/**
 * Apply a draft (taper) to selected faces of a 3D shape.
 *
 * Draft tilts faces by a specified angle relative to a pull direction,
 * pivoting about a neutral plane. This is essential for injection molding
 * and casting workflows where parts must release from a mold.
 *
 * @param shape - The solid to modify.
 * @param faces - Faces to draft.
 * @param pullDirection - Mold opening direction vector.
 * @param neutralPlane - A point on the plane where faces are not displaced.
 * @param angle - Constant angle in degrees, or per-face callback returning degrees (null or 0 to skip).
 * @returns Err `DRAFT_FAILED` when the kernel fails or the result is not one
 *   valid solid, for example when the tilt is wider than the radius of a
 *   rounded corner, and `DRAFT_NOT_3D` when the result is not a 3D shape.
 */
export function draft(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  pullDirection: Vec3,
  neutralPlane: Vec3,
  angle: DraftAngle
): Result<ValidSolid> {
  const inputErr = validateDraftInputs(shape, faces, angle);
  if (inputErr) return inputErr;

  try {
    const resolved = resolveDraftCallback(faces, angle);
    if (isErr(resolved)) return resolved;
    const { filteredFaces, kernelAngle } = resolved.value;
    if (filteredFaces.length === 0) {
      return err(
        validationError(
          BrepErrorCode.DRAFT_NO_FACES,
          'The angle callback skipped every face',
          undefined,
          undefined,
          'Return an angle other than 0 for at least one face'
        )
      );
    }

    const inputFaceHashes = collectInputFaceHashes([shape]);
    const { shape: resultShape, evolution } = getKernel().draftWithHistory(
      shape.wrapped,
      filteredFaces.map((f) => f.wrapped),
      [pullDirection[0], pullDirection[1], pullDirection[2]],
      [neutralPlane[0], neutralPlane[1], neutralPlane[2]],
      kernelAngle,
      inputFaceHashes,
      HASH_CODE_MAX
    );
    return acceptDraftResult(evolution, resultShape, shape, {
      operation: 'draft',
      faceCount: faces.length,
      angle,
    });
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    return err(
      kernelError(BrepErrorCode.DRAFT_FAILED, `Draft operation failed: ${raw}`, e, {
        operation: 'draft',
        faceCount: faces.length,
        angle,
      })
    );
  }
}

// ---------------------------------------------------------------------------
// Move faces
// ---------------------------------------------------------------------------

function moveFacesUnsupportedError(e?: unknown): BrepError {
  const kernelId = getKernel().kernelId;
  const raw = e instanceof Error ? ` (${e.message})` : '';
  return unsupportedError(
    BrepErrorCode.UNSUPPORTED_CAPABILITY,
    `moveFaces: the ${kernelId} kernel cannot move selected faces${raw}`,
    e,
    { kernel: kernelId, operation: 'moveFaces' },
    'Use the occt-wasm kernel with occt-wasm 5.26.0 or later'
  );
}

function invalidDistance(message: string): Err<BrepError> {
  return err(
    validationError(
      BrepErrorCode.MOVE_FACES_INVALID_DISTANCE,
      message,
      undefined,
      undefined,
      'Give each face a finite distance'
    )
  );
}

/**
 * Move faces with face history: the work behind {@link moveFaces} and
 * `moveFacesWithEvolution`. Metadata on the input faces follows them to the
 * result. With `trackEveryFace`, the evolution covers every input face, not
 * only the faces of a shape with metadata.
 */
export function runMoveFaces(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  distance: FaceDistance,
  options: MoveFacesOptions,
  trackEveryFace: boolean
): Result<{ readonly shape: Shape3D; readonly evolution: ShapeEvolution }> {
  const check = validateNotNull(shape, 'moveFaces: shape');
  if (isErr(check)) return check;
  if (faces.length === 0) {
    return err(
      validationError(BrepErrorCode.NO_FACES, 'At least one face must be specified for moveFaces')
    );
  }
  const others = options.others ?? 0;
  if (!Number.isFinite(others)) return invalidDistance('moveFaces: options.others is not finite');

  const kernel = getKernel();
  if (!kernel.moveFacesWithHistory) return err(moveFacesUnsupportedError());

  try {
    const distances = faces.map((face) =>
      typeof distance === 'function' ? distance(face) : distance
    );
    if (!distances.every(Number.isFinite)) {
      return invalidDistance('moveFaces: every face needs a finite distance');
    }
    const { shape: resultShape, evolution } = kernel.moveFacesWithHistory(
      shape.wrapped,
      faces.map((f) => f.wrapped),
      distances,
      others,
      trackEveryFace ? allInputFaceHashes([shape]) : collectInputFaceHashes([shape]),
      HASH_CODE_MAX,
      options.tolerance
    );
    const result = finalizeShape3D(
      evolution,
      resultShape,
      [shape],
      BrepErrorCode.MOVE_FACES_NOT_3D,
      'moveFaces result is not a 3D shape'
    );
    return isErr(result) ? result : ok({ shape: result.value, evolution });
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) return err(moveFacesUnsupportedError(e));
    const raw = e instanceof Error ? e.message : String(e);
    return err(
      kernelError(
        BrepErrorCode.MOVE_FACES_FAILED,
        `moveFaces failed: ${raw}`,
        e,
        { operation: 'moveFaces', faceCount: faces.length },
        getSuggestionForCode(BrepErrorCode.MOVE_FACES_FAILED)
      )
    );
  }
}

/**
 * Move faces of a solid along their normals, as a "move face" or "offset
 * face" feature does. The faces around a moved face extend or trim to meet
 * it, and the edges stay sharp.
 *
 * A face's distance also moves every face tangent to it, so a fillet stays
 * tangent to the face it blends. Two selected faces of one tangent chain need
 * the same distance.
 *
 * @param distance - One distance, or a per-face callback. Positive moves a
 *   face out of the material: `-0.2` on a bore wall opens the bore by 0.2.
 * @returns Err `MOVE_FACES_FAILED` when the kernel cannot build the result,
 *   `UNSUPPORTED_CAPABILITY` on a kernel without the operation.
 */
export function moveFaces(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>,
  distance: FaceDistance,
  options: MoveFacesOptions = {}
): Result<ValidSolid> {
  const result = runMoveFaces(shape, faces, distance, options, false);
  return isErr(result) ? result : ok(result.value.shape as ValidSolid);
}

// ---------------------------------------------------------------------------
// Stretch
// ---------------------------------------------------------------------------

function stretchUnsupportedError(e?: unknown): BrepError {
  const kernelId = getKernel().kernelId;
  const raw = e instanceof Error ? ` (${e.message})` : '';
  return unsupportedError(
    BrepErrorCode.UNSUPPORTED_CAPABILITY,
    `stretch: the ${kernelId} kernel cannot stretch a shape${raw}`,
    e,
    { kernel: kernelId, operation: 'stretch' },
    'Use the occt-wasm kernel with occt-wasm 5.27.0 or later'
  );
}

function isPlaneInput(at: Face | PlaneInput): at is PlaneInput {
  return typeof at === 'string' || !('wrapped' in at);
}

function stretchKernelError(e: unknown): Err<BrepError> {
  if (isUnsupportedKernelOperationError(e)) return err(stretchUnsupportedError(e));
  const raw = e instanceof Error ? e.message : String(e);
  return err(
    kernelError(
      BrepErrorCode.STRETCH_FAILED,
      `stretch failed: ${raw}`,
      e,
      { operation: 'stretch' },
      getSuggestionForCode(BrepErrorCode.STRETCH_FAILED)
    )
  );
}

function runStretchKernel(
  shape: ValidSolid,
  at: Face | Plane,
  distance: number,
  hashes: number[]
): { shape: KernelShape; evolution: ShapeEvolution } | undefined {
  const kernel = getKernel();
  if (isPlaneInput(at)) {
    return kernel.stretchWithHistory?.(
      shape.wrapped,
      [...at.origin],
      [...at.zDir],
      distance,
      hashes,
      HASH_CODE_MAX
    );
  }
  return kernel.stretchFaceWithHistory?.(
    shape.wrapped,
    at.wrapped,
    distance,
    hashes,
    HASH_CODE_MAX
  );
}

/**
 * Stretch with face history: the work behind {@link stretch} and
 * `stretchWithEvolution`. Metadata on the input faces follows them to the
 * result. With `trackEveryFace`, the evolution covers every input face, not
 * only the faces of a shape with metadata.
 */
export function runStretch(
  shape: ValidSolid,
  at: Face | PlaneInput,
  distance: number,
  trackEveryFace: boolean
): Result<{ readonly shape: Shape3D; readonly evolution: ShapeEvolution }> {
  const check = validateNotNull(shape, 'stretch: shape');
  if (isErr(check)) return check;
  if (!Number.isFinite(distance)) {
    return err(
      validationError(
        BrepErrorCode.STRETCH_INVALID_DISTANCE,
        'stretch: the distance is not finite',
        undefined,
        undefined,
        'Give a finite distance'
      )
    );
  }
  let target: Face | Plane;
  if (typeof at === 'string') {
    const plane = resolvePlane(at);
    if (isErr(plane)) return plane;
    target = plane.value;
  } else {
    target = at;
  }

  try {
    if (!isPlaneInput(target)) {
      const foreign = refuseForeignFaces(shape, [target], 'stretch');
      if (foreign) return foreign;
    }
    const hashes = trackEveryFace ? allInputFaceHashes([shape]) : collectInputFaceHashes([shape]);
    const run = runStretchKernel(shape, target, distance, hashes);
    if (run === undefined) return err(stretchUnsupportedError());
    const result = finalizeShape3D(
      run.evolution,
      run.shape,
      [shape],
      BrepErrorCode.STRETCH_NOT_3D,
      'stretch result is not a 3D shape'
    );
    return isErr(result) ? result : ok({ shape: result.value, evolution: run.evolution });
  } catch (e) {
    return stretchKernelError(e);
  }
}

/**
 * Stretch a solid: move the part on one side of a plane, and make the faces
 * that cross the plane longer or shorter, so they stay joined to it.
 *
 * With a plane, the part on the side of its normal (`zDir`) moves by
 * `distance` along the normal. With a planar face of the shape, the face
 * moves along its outward normal, with everything between it and the nearest
 * prism section behind it.
 *
 * The shape between the plane and its moved copy must be a prism along the
 * normal: every face it crosses must be a plane parallel to the normal, or a
 * cylinder or extrusion along it. A negative distance takes out a slab of
 * that thickness. Unlike {@link moveFaces}, faces tangent to a moved face keep
 * their size: the rounds at the ends of a moved wall move with it.
 *
 * @returns Err `STRETCH_FAILED` when the kernel cannot build the result,
 *   `UNSUPPORTED_CAPABILITY` on a kernel without the operation.
 */
export function stretch(
  shape: ValidSolid,
  at: Face | PlaneInput,
  distance: number
): Result<ValidSolid> {
  const result = runStretch(shape, at, distance, false);
  return isErr(result) ? result : ok(result.value.shape as ValidSolid);
}

// ---------------------------------------------------------------------------
// Variable-radius fillet
// ---------------------------------------------------------------------------

/** Specification for a radius point along a variable-radius fillet. */
export interface VariableFilletRadius {
  /** Normalized position on the edge (0 = start, 1 = end). */
  readonly param: number;
  readonly radius: number;
}

function validateFilletRadii(
  radii: ReadonlyArray<VariableFilletRadius>
): Result<VariableFilletRadius[]> {
  if (radii.length === 0) {
    return err(
      validationError(
        BrepErrorCode.VARIABLE_FILLET_FAILED,
        'radii must contain at least one radius spec'
      )
    );
  }
  if (radii.some((r) => !(r.param >= 0 && r.param <= 1))) {
    return err(
      validationError(
        BrepErrorCode.VARIABLE_FILLET_FAILED,
        'Each radius param must be between 0 (start) and 1 (end)'
      )
    );
  }
  if (
    radii.some((r) => !Number.isFinite(r.radius) || r.radius < 0) ||
    radii.every((r) => r.radius === 0)
  ) {
    return err(
      validationError(
        BrepErrorCode.VARIABLE_FILLET_FAILED,
        'Radius values must be finite and not negative, and one must be positive'
      )
    );
  }
  return ok([...radii].sort((a, b) => a.param - b.param));
}

function isForeignEdge(shape: Shape3D, edge: Edge): boolean {
  return !getEdges(shape).some((own) => isSameShape(own, edge));
}

function buildVariableFillet(
  shape: ValidSolid,
  edge: Edge,
  points: ReadonlyArray<VariableFilletRadius>
): { shape: KernelShape; evolution?: ShapeEvolution } {
  const kernel = getKernel();
  const start = safeIndex(points, 0).radius;
  const end = safeIndex(points, points.length - 1).radius;
  if (points.length <= 2) {
    try {
      return kernel.filletWithHistory(
        shape.wrapped,
        [edge.wrapped],
        start === end ? start : [start, end],
        collectInputFaceHashes([shape]),
        HASH_CODE_MAX
      );
    } catch (e) {
      // occt-wasm builds a radius that runs to 0 only without face history.
      if (!isUnsupportedKernelOperationError(e)) throw e;
    }
  }
  const spec = JSON.stringify({
    edge: kernel.hashCode(edge.wrapped, HASH_CODE_MAX),
    radii: points.map((r) => ({ param: r.param, radius: r.radius })),
  });
  return { shape: kernel.filletVariable(shape.wrapped, spec) };
}

/**
 * Apply a variable-radius fillet to an edge.
 *
 * The radius varies along the edge according to the provided spec points, in
 * any order. Each point specifies a normalized parameter (0 = start, 1 = end)
 * and radius. A radius may be 0, so the fillet runs out to nothing there, as
 * long as one is positive. A closed edge, such as the rim of a cylinder, takes only
 * one radius: its start and its end are one point.
 *
 * Face tags, colors, and origins carry over as in {@link fillet}. On occt-wasm,
 * a radius that runs to 0 keeps the tags and colors only of the faces that the
 * fillet does not change. Before occt-wasm 5.9, that is so for each linear radius.
 *
 * **Cross-kernel note:** occt-wasm, brepkit and opencascade.js build a constant
 * radius, or a linear one between a point at 0 and a point at 1, and return
 * `UNSUPPORTED_CAPABILITY` for another profile. On brepkit, a linear radius needs
 * brepkit-wasm 4.6.9 or later, and some versions before 4.12.8 cannot run it to 0.
 */
export function variableFillet(
  shape: ValidSolid,
  edge: Edge,
  radii: ReadonlyArray<VariableFilletRadius>
): Result<ValidSolid> {
  const validated = validateFilletRadii(radii);
  if (isErr(validated)) return validated;
  const points = validated.value;
  const [first, second] = points;
  if (
    points.length === 2 &&
    first?.radius !== second?.radius &&
    (first?.param !== 0 || second?.param !== 1)
  ) {
    return err(
      filletUnsupportedError(
        new Error('its two radius points are not at the ends of the edge'),
        VARIABLE_FILLET_PROFILE_HINT
      )
    );
  }

  try {
    if (isForeignEdge(shape, edge)) {
      return err(
        validationError(
          BrepErrorCode.VARIABLE_FILLET_FAILED,
          'The edge is not an edge of the solid'
        )
      );
    }
    const ends: [number, number] = [
      safeIndex(points, 0).radius,
      safeIndex(points, points.length - 1).radius,
    ];
    const pairErr = refusePairOnClosedEdge([edge], ends, BrepErrorCode.VARIABLE_FILLET_FAILED);
    if (pairErr) return pairErr;
    const { shape: result, evolution } = buildVariableFillet(shape, edge, points);
    const wrapped = soleSolid(castResultShape(result));
    if (!wrapped) {
      return err(
        kernelError(
          BrepErrorCode.VARIABLE_FILLET_FAILED,
          'Variable-radius fillet did not produce a solid'
        )
      );
    }
    if (evolution) propagateAllMetadata(evolution, [shape], wrapped);
    else propagateUnchangedFaceMetadata(shape, wrapped);
    return ok(wrapped as ValidSolid);
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) {
      return err(
        filletUnsupportedError(
          e,
          points.length > 2 ? VARIABLE_FILLET_PROFILE_HINT : VARIABLE_FILLET_LINEAR_HINT
        )
      );
    }
    return err(
      kernelError(BrepErrorCode.VARIABLE_FILLET_FAILED, 'Variable-radius fillet failed', e)
    );
  }
}

// ---------------------------------------------------------------------------
// Remove faces
// ---------------------------------------------------------------------------

interface FaceSignature {
  readonly hash: number;
  readonly type: string;
  readonly area: number;
  readonly center: readonly [number, number, number];
  readonly box: readonly number[];
}

function faceSignature(face: KernelShape): FaceSignature {
  const kernel = getKernel();
  const { min, max } = kernel.boundingBox(face);
  return {
    hash: kernel.hashCode(face, HASH_CODE_MAX),
    type: kernel.surfaceType(face),
    area: kernel.area(face),
    center: kernel.surfaceCenterOfMass(face),
    box: [...min, ...max],
  };
}

const near = (a: readonly number[], b: readonly number[], tol: number): boolean =>
  a.every((v, i) => Math.abs(v - (b[i] ?? Number.NaN)) <= tol);

// Type, area, and centroid alone match a different face of the same kind (an
// r=2 x 10 hole and an r=4 x 5 collar on one axis); the bounding box tells
// them apart, as it does for a face rebuilt in place.
function sameFace(a: FaceSignature, b: FaceSignature): boolean {
  if (a.hash === b.hash) return true;
  if (a.type !== b.type || Math.abs(a.area - b.area) > 1e-6 * Math.max(1, a.area)) return false;
  const tol = 1e-6 * Math.max(1, Math.sqrt(a.area));
  return near(a.center, b.center, tol) && near(a.box, b.box, tol);
}

/**
 * Indexes of the picked faces still in `result`, as themselves or rebuilt in
 * place: where the faces around a pick cannot close its gap, defeaturing
 * hands that face back instead of failing.
 */
function keptFaceIndexes(picked: ReadonlyArray<Face>, result: Solid): number[] {
  const remaining = getFaces(result).map((f) => faceSignature(f.wrapped));
  const kept: number[] = [];
  picked.forEach((face, i) => {
    const signature = faceSignature(face.wrapped);
    if (remaining.some((other) => sameFace(signature, other))) kept.push(i);
  });
  return kept;
}

/**
 * The one solid a result holds, taking ownership of `result`: occt-wasm's
 * defeaturing returns the healed body wrapped in a compound. `undefined` (with
 * everything released) when the result holds no solid or more than one.
 */
function soleSolid(result: AnyShape): Solid | undefined {
  if (isSolid(result)) return result;
  const kernel = getKernel();
  const solids = [...kernel.iterShapes(result.wrapped, 'solid')];
  disposeResultShape(result);
  const [only, ...extra] = solids;
  for (const s of extra) kernel.dispose(s);
  if (only === undefined || extra.length > 0) {
    if (only !== undefined) kernel.dispose(only);
    return undefined;
  }
  return castResultShapeWithKnownType(only, 'solid') as Solid;
}

function validateRemoveFacesInputs(
  shape: ValidSolid,
  faces: ReadonlyArray<Face>
): Err<BrepError> | undefined {
  const check = validateNotNull(shape, 'removeFaces: shape');
  if (isErr(check)) return check;
  if (faces.length === 0) {
    return err(
      validationError(
        BrepErrorCode.NO_FACES,
        'removeFaces: at least one face must be specified',
        undefined,
        undefined,
        'Pick the faces of the feature to remove'
      )
    );
  }
  return refuseForeignFaces(shape, faces, 'removeFaces');
}

function removeFacesKernelError(e: unknown, faceCount: number): Err<BrepError> {
  if (isUnsupportedKernelOperationError(e)) {
    const kernelId = getKernel().kernelId;
    return err(
      unsupportedError(
        BrepErrorCode.UNSUPPORTED_CAPABILITY,
        `removeFaces: the ${kernelId} kernel has no defeaturing`,
        e,
        { kernel: kernelId },
        'Use the occt-wasm kernel, which provides defeaturing'
      )
    );
  }
  const raw = e instanceof Error ? e.message : String(e);
  return err(
    kernelError(BrepErrorCode.REMOVE_FACES_FAILED, `removeFaces failed: ${raw}`, e, {
      operation: 'removeFaces',
      faceCount,
    })
  );
}

/**
 * Remove faces from a solid and close the gap with the faces around them
 * (OCCT defeaturing): a hole, pocket, boss, or fillet face disappears and its
 * neighbours extend to meet.
 *
 * @param shape - The solid to edit.
 * @param faces - Faces of `shape` to remove.
 * @returns Err `REMOVE_FACES_INCOMPLETE` (with `metadata.keptFaceIndexes`)
 *   when a picked face is still in the result because its neighbours could not
 *   close the gap, `REMOVE_FACES_FAILED` when the kernel fails or the result is
 *   not one valid solid, and `UNSUPPORTED_CAPABILITY` on a kernel without
 *   defeaturing.
 */
export function removeFaces(shape: ValidSolid, faces: ReadonlyArray<Face>): Result<ValidSolid> {
  const invalid = validateRemoveFacesInputs(shape, faces);
  if (invalid) return invalid;

  const kernel = getKernel();
  let result: Solid | undefined;
  try {
    result = soleSolid(
      castResultShape(
        kernel.defeature(
          shape.wrapped,
          faces.map((f) => f.wrapped)
        )
      )
    );
  } catch (e) {
    return removeFacesKernelError(e, faces.length);
  }

  if (result === undefined || !kernel.isValid(result.wrapped)) {
    if (result) disposeResultShape(result);
    return err(
      kernelError(
        BrepErrorCode.REMOVE_FACES_FAILED,
        'removeFaces: the result is not one valid solid',
        undefined,
        { operation: 'removeFaces', faceCount: faces.length }
      )
    );
  }

  const kept = keptFaceIndexes(faces, result);
  if (kept.length > 0) {
    disposeResultShape(result);
    return err(
      kernelError(
        BrepErrorCode.REMOVE_FACES_INCOMPLETE,
        `removeFaces: ${kept.length} of ${faces.length} face(s) could not be removed; the faces around them cannot close the gap`,
        undefined,
        { operation: 'removeFaces', keptFaceIndexes: kept },
        'Remove the whole feature, or leave out the faces listed in metadata.keptFaceIndexes'
      )
    );
  }
  propagateMetadataByHash([shape], result);
  return ok(result as ValidSolid);
}
