/**
 * Basic extrusion operations — extrude and revolve.
 *
 * Sweep-based operations (sweep, supportExtrude, complexExtrude, twistExtrude)
 * have moved to `./sweepFns.js`.
 */

import { getKernel } from '@/kernel/index.js';
import type { Vec3 } from '@/core/types.js';
import { vecDot, vecLength, vecNormalize } from '@/core/vecOps.js';
import type {
  Dimension,
  Face,
  OrientedFace,
  Shape3D,
  Shell,
  ValidSolid,
  Wire,
} from '@/core/shapeTypes.js';
import type { PlanarFace } from '@/core/validityTypes.js';
import {
  castResultShape,
  disposeDowncastSource,
  disposeResultShape,
  isShape3D,
  isShell,
  isWire,
  createSolid,
} from '@/core/shapeTypes.js';
import { type Result, ok, err } from '@/core/result.js';
import { typeCastError, validationError, kernelError, BrepErrorCode } from '@/core/errors.js';
import { recordExtrudeRoles } from '@/topology/shapeRef/extrudeRoleFns.js';
import { getCachedSurfaceType } from '@/topology/topologyQueryFns.js';
import { refuseNonFinite, refuseNonFiniteVec, refuseNonFiniteVector } from '@/core/sizeChecks.js';

export type { ExtrusionProfile, SweepOptions } from './extrudeUtils.js';

// ---------------------------------------------------------------------------
// Basic extrusion
// ---------------------------------------------------------------------------

// The kernel sweeps a planar face along a vector in its own plane into a solid
// that passes isValid and has no volume, and a boolean with that solid as the
// tool empties the other operand. The cosine is between two unit vectors.
const IN_PLANE_COSINE = 1e-9;

function normalIfVectorInPlane(face: Face<Dimension>, vec: Vec3): Vec3 | null {
  if (getCachedSurfaceType(face) !== 'plane') return null;
  // A plane has one normal, so the uv point is arbitrary. (0, 0) needs no uvBounds query,
  // which the manifold kernel can answer only through an OCCT replay of the face.
  const normal = getKernel().surfaceNormal(face.wrapped, 0, 0);
  return Math.abs(vecDot(normal, vecNormalize(vec))) < IN_PLANE_COSINE ? normal : null;
}

function inPlaneMessage(label: string, vec: Vec3, normal: Vec3): string {
  const fmt = (v: Vec3): string => `[${v.map((c) => Number(c.toFixed(6))).join(', ')}]`;
  return `${label}: the extrusion vector ${fmt(vec)} is in the plane of the face (normal ${fmt(normal)}), so the solid would have no volume. A number height extrudes along Z; pass a vector with a component along the normal`;
}

/**
 * Extrude a face along a vector to produce a solid.
 *
 * The result carries semantic face roles (`extrude:start`, `extrude:end`,
 * `extrude:side:<i>`, `extrude:hole<j>:side:<i>`) that
 * `assignRoles(solid, 'extrude')` returns in place of positional names.
 *
 * An open wire extrudes into a shell, one face for each of its edges.
 *
 * @param face - The planar face to extrude, or an open wire.
 * @param extrusionVec - Direction and magnitude of the extrusion as `[x, y, z]`.
 * @returns `Result` containing the extruded solid (a shell for a wire), or an error if
 *   validation or operation fails: `EXTRUDE_INVALID_VECTOR` when the length of the
 *   vector is not finite.
 */
export function extrude(wire: Wire<Dimension>, extrusionVec: Vec3): Result<Shell>;
export function extrude(
  face: OrientedFace<Dimension> & PlanarFace<Dimension>,
  extrusionVec: Vec3
): Result<ValidSolid>;
export function extrude(
  face: (OrientedFace<Dimension> & PlanarFace<Dimension>) | Wire<Dimension>,
  extrusionVec: Vec3
): Result<ValidSolid | Shell> {
  if (getKernel().isNull(face.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, 'extrude: face is a null shape'));
  }
  if (vecLength(extrusionVec) < 1e-10) {
    return err(validationError('EXTRUDE_ZERO_VECTOR', 'extrude: extrusion vector has zero length'));
  }
  const sizeErr = refuseNonFiniteVector(extrusionVec, 'extrude');
  if (sizeErr) return sizeErr;

  try {
    const kernel = getKernel();
    const len = vecLength(extrusionVec);
    const dir = vecNormalize(extrusionVec);
    if (isWire(face)) {
      const sheet = castResultShape(kernel.extrude(face.wrapped, [...dir], len));
      if (isShell(sheet)) return ok(sheet);
      disposeResultShape(sheet);
      return err(typeCastError('EXTRUDE_NOT_SHELL', 'Extruding a wire did not produce a shell'));
    }
    const normal = normalIfVectorInPlane(face, extrusionVec);
    if (normal !== null) {
      return err(
        validationError('EXTRUDE_VECTOR_IN_PLANE', inPlaneMessage('extrude', extrusionVec, normal))
      );
    }
    const shape = kernel.extrude(face.wrapped, [...dir], len);
    const downcastShape = kernel.downcast(shape, 'solid');
    const solid = createSolid(downcastShape) as ValidSolid;
    disposeDowncastSource(shape, solid);
    recordExtrudeRoles(solid, face, extrusionVec);
    return ok(solid);
  } catch (e) {
    return err(
      kernelError('EXTRUDE_FAILED', 'Extrusion operation failed', e, {
        operation: 'extrude',
        vectorLength: vecLength(extrusionVec),
      })
    );
  }
}

/**
 * Revolve a face around an axis to create a solid of revolution.
 *
 * An open wire revolves into a shell.
 *
 * @param face - The face to revolve, or an open wire.
 * @param center - A point on the rotation axis. Defaults to the origin.
 * @param direction - Direction vector of the rotation axis. Defaults to Z-up.
 * @param angle - Rotation angle in **radians**. Defaults to 2π (a full revolution).
 * @returns `Result` containing the revolved 3D shape, or an error:
 *   - `NULL_SHAPE_INPUT` when the face is a null shape.
 *   - `REVOLVE_INVALID_ANGLE` when the angle is not finite.
 *   - `REVOLVE_INVALID_AXIS` when a value of the center or the length of the direction is not finite.
 *   - `REVOLUTION_NOT_3D` when the result is not 3D.
 *   - `REVOLVE_FAILED` when the kernel cannot build the result.
 */
export function revolve(
  face: (OrientedFace<Dimension> & PlanarFace<Dimension>) | Wire<Dimension>,
  center: Vec3 = [0, 0, 0],
  direction: Vec3 = [0, 0, 1],
  angle = 2 * Math.PI
): Result<Shape3D> {
  if (getKernel().isNull(face.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, 'revolve: face is a null shape'));
  }
  const { REVOLVE_INVALID_ANGLE, REVOLVE_INVALID_AXIS } = BrepErrorCode;
  const sizeErr =
    refuseNonFinite(angle, REVOLVE_INVALID_ANGLE, 'Revolve angle') ??
    refuseNonFinite(vecLength(direction), REVOLVE_INVALID_AXIS, 'The length of the revolve axis') ??
    refuseNonFiniteVec(center, REVOLVE_INVALID_AXIS, 'The revolve center');
  if (sizeErr) return sizeErr;

  try {
    const kernel = getKernel();
    const shape = kernel.revolveVec(face.wrapped, [...center], [...direction], angle);
    const result = castResultShape(shape);

    if (!isShape3D(result)) {
      disposeResultShape(result);
      return err(typeCastError('REVOLUTION_NOT_3D', 'Revolution did not produce a 3D shape'));
    }
    return ok(result);
  } catch (e) {
    return err(
      kernelError('REVOLVE_FAILED', 'Revolution operation failed', e, {
        operation: 'revolve',
        angle,
      })
    );
  }
}

// ---------------------------------------------------------------------------
// Batch extrusion
// ---------------------------------------------------------------------------

/** Configuration for a single entry in a batch extrude operation. */
export interface ExtrudeAllEntry {
  /** The planar face to extrude. */
  face: OrientedFace<Dimension> & PlanarFace<Dimension>;
  /** Height (number for Z-direction) or full direction vector. */
  height: number | Vec3;
}

/**
 * Batch extrude: build N independent extrusions in a single kernel call.
 *
 * Uses the C++ ExtrudeBatch extractor when available (single WASM call),
 * falling back to N individual extrude operations otherwise.
 *
 * @returns Array of valid solids, one per entry, or an error: `EXTRUDE_INVALID_VECTOR` when the
 *   length of a vector is not finite.
 */
export function extrudeAll(entries: readonly ExtrudeAllEntry[]): Result<ValidSolid[]> {
  if (entries.length === 0) return ok([]);

  const kernel = getKernel();
  const kernelEntries: Array<{
    face: unknown;
    direction: [number, number, number];
    length: number;
  }> = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e) continue;
    if (kernel.isNull(e.face.wrapped)) {
      return err(
        validationError(
          BrepErrorCode.NULL_SHAPE_INPUT,
          `extrudeAll: entry ${i} has a null shape as its face`
        )
      );
    }
    const vec: Vec3 = typeof e.height === 'number' ? [0, 0, e.height] : e.height;
    const len = vecLength(vec);
    if (len < 1e-10) {
      return err(
        validationError(
          'EXTRUDE_ALL_ZERO_VECTOR',
          `extrudeAll: entry ${i} has zero-length extrusion vector`
        )
      );
    }
    const sizeErr = refuseNonFiniteVector(vec, `extrudeAll: entry ${i}`);
    if (sizeErr) return sizeErr;
    const normal = normalIfVectorInPlane(e.face, vec);
    if (normal !== null) {
      return err(
        validationError(
          'EXTRUDE_ALL_VECTOR_IN_PLANE',
          inPlaneMessage(`extrudeAll: entry ${i}`, vec, normal)
        )
      );
    }
    const direction = [...vecNormalize(vec)] as [number, number, number];
    kernelEntries.push({ face: e.face.wrapped, direction, length: len });
  }

  try {
    const shapes =
      kernel.extrudeBatch?.(kernelEntries) ??
      kernelEntries.map((e) => kernel.extrude(e.face, e.direction, e.length));

    return ok(
      shapes.map((shape) => {
        const downcast = kernel.downcast(shape, 'solid');
        const solid = createSolid(downcast) as ValidSolid;
        disposeDowncastSource(shape, solid);
        return solid;
      })
    );
  } catch (e) {
    return err(kernelError('EXTRUDE_ALL_FAILED', 'Batch extrusion operation failed', e));
  }
}

// ---------------------------------------------------------------------------
// Re-exports for backward compatibility
// ---------------------------------------------------------------------------

export { sweep, supportExtrude, complexExtrude, twistExtrude } from './sweepFns.js';
