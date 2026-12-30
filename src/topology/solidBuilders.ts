/**
 * Solid and primitive construction helpers — boxes, cylinders, spheres, cones,
 * tori, ellipsoids, vertices, compounds, and offsets.
 */

import { getKernel } from '@/kernel/index.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { Vec3 } from '@/core/types.js';
import { type Result, ok, err, andThen } from '@/core/result.js';
import { BrepErrorCode, kernelError, typeCastError, unsupportedError } from '@/core/errors.js';
import { refuseNonFinite } from '@/core/sizeChecks.js';
import type {
  AnyShape,
  Dimension,
  Shape3D,
  Compound,
  Face,
  ValidSolid,
  Vertex,
  Shell,
} from '@/core/shapeTypes.js';
import {
  createSolid,
  createCompound,
  createVertex,
  isShape3D,
  isShell,
  isSolid,
  castResultShape,
  disposeResultShape,
} from '@/core/shapeTypes.js';
import { cast, downcast } from './cast.js';
import { weldShapes } from './shapeUtils.js';

/**
 * Creates a cylinder with the given radius and height.
 *
 * @category Solids
 */
export function makeCylinder(
  radius: number,
  height: number,
  location: Vec3 = [0, 0, 0],
  direction: Vec3 = [0, 0, 1]
): ValidSolid {
  return createSolid(
    getKernel().makeCylinder(radius, height, [...location], [...direction])
  ) as ValidSolid;
}

/**
 * Creates a sphere with the given radius.
 *
 * @category Solids
 */
export function makeSphere(radius: number): ValidSolid {
  return createSolid(getKernel().makeSphere(radius)) as ValidSolid;
}

/**
 * Creates a cone (or frustum) with the given radii and height.
 *
 * @category Solids
 */
export function makeCone(
  radius1: number,
  radius2: number,
  height: number,
  location: Vec3 = [0, 0, 0],
  direction: Vec3 = [0, 0, 1]
): ValidSolid {
  return createSolid(
    getKernel().makeCone(radius1, radius2, height, [...location], [...direction])
  ) as ValidSolid;
}

/**
 * Creates a torus with the given major and minor radii.
 *
 * @category Solids
 */
export function makeTorus(
  majorRadius: number,
  minorRadius: number,
  location: Vec3 = [0, 0, 0],
  direction: Vec3 = [0, 0, 1]
): ValidSolid {
  return createSolid(
    getKernel().makeTorus(majorRadius, minorRadius, [...location], [...direction])
  ) as ValidSolid;
}

/**
 * Creates an ellipsoid with the given axis lengths.
 *
 * The algorithm creates a unit BSpline sphere surface, transforms its
 * control-point poles with an affinity matrix to match the requested
 * axis half-lengths, then sews the result into a solid.
 *
 * @category Solids
 */
export function makeEllipsoid(aLength: number, bLength: number, cLength: number): ValidSolid {
  return createSolid(getKernel().makeEllipsoid(aLength, bLength, cLength)) as ValidSolid;
}

/**
 * Creates a box with the given corner points.
 *
 * @category Solids
 */
export function makeBox(corner1: Vec3, corner2: Vec3): ValidSolid {
  return createSolid(getKernel().makeBoxFromCorners([...corner1], [...corner2])) as ValidSolid;
}

/** Create a vertex at a 3D point. */
export function makeVertex(point: Vec3): Vertex {
  return createVertex(getKernel().makeVertex(point[0], point[1], point[2]));
}

/**
 * Create an offset shape from a face.
 *
 * @param offset - Signed offset distance (positive = outward).
 * @param tolerance - Geometric tolerance for the offset algorithm.
 * @returns Err `OFFSET_INVALID_DISTANCE` if `offset` is not finite, or an error if the result is
 *   not a valid 3D shape.
 */
export function makeOffset(face: Face, offset: number, tolerance = 1e-6): Result<Shape3D> {
  const sizeErr = refuseNonFinite(offset, BrepErrorCode.OFFSET_INVALID_DISTANCE, 'Offset distance');
  if (sizeErr) return sizeErr;
  const resultShape = getKernel().offset(face.wrapped, offset, tolerance);

  return andThen(downcast(resultShape), (downcasted) =>
    andThen(cast(downcasted), (newShape) => {
      if (!isShape3D(newShape))
        return err(typeCastError('OFFSET_NOT_3D', 'Could not offset to a 3d shape'));
      return ok(newShape);
    })
  );
}

/**
 * Build a compound from multiple shapes.
 *
 * @param shapeArray - Shapes to group into a single compound.
 * @returns A new Compound containing all input shapes.
 */
export function makeCompound(shapeArray: AnyShape<Dimension>[]): Compound {
  return createCompound(getKernel().makeCompound(shapeArray.map((s) => s.wrapped)));
}

/**
 * Welds faces and shells into a single shell and then makes a solid.
 *
 * @param facesOrShells - An array of faces and shells to be welded.
 * @returns A solid that contains all the faces and shells. Err `SOLID_BUILD_FAILED` when they do
 *   not weld into one shell, or when the shell is not closed. Err `UNSUPPORTED_CAPABILITY` on a
 *   kernel that cannot make a solid from faces.
 *
 * @category Solids
 */
export function makeSolid(facesOrShells: Array<Face | Shell>): Result<ValidSolid> {
  const { SOLID_BUILD_FAILED, UNSUPPORTED_CAPABILITY } = BrepErrorCode;
  const kernel = getKernel();
  try {
    // The welded shell is an intermediate consumed by solidFromShell (the solid
    // shares its refcounted TShape); dispose it. castResultShape releases the
    // pre-downcast orphan of the solid result.
    using shell = weldShapes(facesOrShells);
    if (!isShell(shell)) {
      return err(typeCastError(SOLID_BUILD_FAILED, 'The faces do not weld into one shell'));
    }
    const solid = castResultShape(kernel.solidFromShell(shell.wrapped));
    let isUsable = false;
    try {
      isUsable = isSolid(solid) && kernel.isValid(solid.wrapped);
      if (isUsable) return ok(solid as ValidSolid);
    } finally {
      if (!isUsable) disposeResultShape(solid);
    }
    return err(typeCastError(SOLID_BUILD_FAILED, 'The faces do not make a closed, valid solid'));
  } catch (e) {
    if (isUnsupportedKernelOperationError(e)) {
      const reason = e instanceof Error ? e.message : String(e);
      const message = `solid: the ${kernel.kernelId} kernel cannot weld these faces (${reason})`;
      return err(unsupportedError(UNSUPPORTED_CAPABILITY, message, e));
    }
    return err(kernelError(SOLID_BUILD_FAILED, 'Could not make a solid of the faces', e));
  }
}
