/**
 * Pattern operations — linear, circular, and grid array replication.
 * Composes translate/rotate transforms with boolean fuse.
 */

import type { Vec3 } from '@/core/types.js';
import type { Shape3D } from '@/core/shapeTypes.js';
import type { Result } from '@/core/result.js';
import { ok, err } from '@/core/result.js';
import { vecLength, vecNormalize, vecIsZero } from '@/core/vecOps.js';
import { fuseAll, type BooleanOptions } from '@/topology/booleanFns.js';
import { validationError } from '@/core/errors.js';
import { refuseNonFinite, refuseNonFiniteVec } from '@/core/sizeChecks.js';
import { getKernel } from '@/kernel/index.js';
import { castResultShape } from '@/core/shapeTypes.js';
import { clone } from '@/topology/shapeFns.js';

/** Err `PATTERN_INVALID_COUNT` when `count` is less than 1 or not finite. */
export function refuseCount(count: number, name = 'Pattern') {
  if (Number.isFinite(count) && count >= 1) return undefined;
  const message = `${name} count must be at least 1 and finite, got ${count}`;
  return err(validationError('PATTERN_INVALID_COUNT', message));
}

/** Err when the length of the direction of a pattern, or its spacing, is not finite. */
export function refuseNonFiniteStep(direction: Vec3, spacing: number, name = 'Pattern') {
  const length = vecLength(direction);
  return (
    refuseNonFinite(length, 'PATTERN_INVALID_DIRECTION', `${name} direction length`) ??
    refuseNonFinite(spacing, 'PATTERN_INVALID_SPACING', `${name} spacing`)
  );
}

/**
 * Create a linear pattern of a shape along a direction.
 *
 * @param shape - The shape to replicate
 * @param direction - Direction vector for the pattern
 * @param count - Total number of copies (including the original)
 * @param spacing - Distance between each copy along the direction
 * @param options - Boolean options for the fuse operation
 * @returns Fused shape of all copies, or Err `PATTERN_INVALID_COUNT`, `PATTERN_INVALID_DIRECTION`
 *   or `PATTERN_INVALID_SPACING` when a value is not finite.
 */
export function linearPattern(
  shape: Shape3D,
  direction: Vec3,
  count: number,
  spacing: number,
  options?: BooleanOptions
): Result<Shape3D> {
  const countErr = refuseCount(count);
  if (countErr) return countErr;
  if (count === 1) return clone(shape);
  if (vecIsZero(direction))
    return err(validationError('PATTERN_ZERO_DIRECTION', 'Pattern direction cannot be zero'));
  const stepErr = refuseNonFiniteStep(direction, spacing);
  if (stepErr) return stepErr;

  const dir = vecNormalize(direction);
  const ocShapes = getKernel().linearPattern(shape.wrapped, [...dir], spacing, count);
  const copies = ocShapes.map((s) => castResultShape(s) as Shape3D);

  // No glue by default: OCCT's glue modes skip face/face intersection, so
  // copies that overlap rather than touch would come back unfused.
  try {
    return fuseAll(copies, { ...options, unsafe: true });
  } finally {
    // fuseAll is immutable and does not consume its inputs — dispose the copies.
    for (const c of copies) c[Symbol.dispose]();
  }
}

/**
 * Create a circular pattern of a shape around an axis.
 *
 * A full turn (`fullAngle` of ±360) spaces the copies `fullAngle / count`
 * apart, so the last copy does not land on the first. Any other angle is an
 * open arc: the first copy stays in place, the last lands at `fullAngle`, and
 * they are spaced `fullAngle / (count - 1)` apart.
 *
 * @param shape - The shape to replicate
 * @param axis - Rotation axis direction
 * @param count - Total number of copies (including the original)
 * @param fullAngle - Angle in degrees the copies span (default: 360)
 * @param center - Center point of rotation (default: [0,0,0])
 * @param options - Boolean options for the fuse operation
 * @returns Fused shape of all copies, or Err `PATTERN_INVALID_COUNT`, `PATTERN_INVALID_AXIS` (the
 *   axis or the center) or `PATTERN_INVALID_ANGLE` when a value is not finite.
 */
export function circularPattern(
  shape: Shape3D,
  axis: Vec3,
  count: number,
  fullAngle: number = 360,
  center: Vec3 = [0, 0, 0],
  options?: BooleanOptions
): Result<Shape3D> {
  const countErr = refuseCount(count);
  if (countErr) return countErr;
  if (count === 1) return clone(shape);
  if (vecIsZero(axis))
    return err(validationError('PATTERN_ZERO_AXIS', 'Pattern axis cannot be zero'));
  const sizeErr =
    refuseNonFinite(vecLength(axis), 'PATTERN_INVALID_AXIS', 'The length of the pattern axis') ??
    refuseNonFiniteVec(center, 'PATTERN_INVALID_AXIS', 'The pattern center') ??
    refuseNonFinite(fullAngle, 'PATTERN_INVALID_ANGLE', 'Pattern angle');
  if (sizeErr) return sizeErr;

  // count >= 2 here, so an open arc's count - 1 gaps is never zero.
  const fullTurn = Math.abs(Math.abs(fullAngle) - 360) < 1e-9;
  const angleStep = fullAngle / (fullTurn ? count : count - 1);
  const ocShapes = getKernel().circularPattern(
    shape.wrapped,
    [...center],
    [...axis],
    angleStep,
    count
  );
  const copies = ocShapes.map((s) => castResultShape(s) as Shape3D);

  // No glue by default: OCCT's glue modes skip face/face intersection, so
  // copies that overlap rather than touch would come back unfused.
  try {
    return fuseAll(copies, { ...options, unsafe: true });
  } finally {
    // fuseAll is immutable and does not consume its inputs — dispose the copies.
    for (const c of copies) c[Symbol.dispose]();
  }
}

/**
 * Create a 2D grid pattern of a shape along two directions.
 *
 * @param shape - The shape to replicate
 * @param directionX - First direction vector for the grid
 * @param directionY - Second direction vector for the grid
 * @param countX - Number of copies along directionX
 * @param countY - Number of copies along directionY
 * @param spacingX - Distance between copies along directionX
 * @param spacingY - Distance between copies along directionY
 * @param options - Boolean options for the fuse operation (used in fallback path)
 * @returns Compound shape containing all copies, or fused result, or Err `PATTERN_INVALID_COUNT`,
 *   `PATTERN_INVALID_DIRECTION` or `PATTERN_INVALID_SPACING` when a value is not finite.
 */
export function gridPattern(
  shape: Shape3D,
  directionX: Vec3,
  directionY: Vec3,
  countX: number,
  countY: number,
  spacingX: number,
  spacingY: number,
  options?: BooleanOptions
): Result<Shape3D> {
  const countErr = refuseCount(countX, 'Pattern X') ?? refuseCount(countY, 'Pattern Y');
  if (countErr) return countErr;
  if (countX === 1 && countY === 1) return clone(shape);
  if (vecIsZero(directionX))
    return err(validationError('PATTERN_ZERO_DIRECTION', 'Grid directionX cannot be zero'));
  if (vecIsZero(directionY))
    return err(validationError('PATTERN_ZERO_DIRECTION', 'Grid directionY cannot be zero'));

  const kernel = getKernel();
  // The fallback does not use the direction or the spacing of an axis with one copy.
  const native = typeof kernel.gridPattern === 'function';
  const stepErr =
    (native || countX > 1 ? refuseNonFiniteStep(directionX, spacingX, 'Pattern X') : undefined) ??
    (native || countY > 1 ? refuseNonFiniteStep(directionY, spacingY, 'Pattern Y') : undefined);
  if (stepErr) return stepErr;

  const dirX = vecNormalize(directionX);
  const dirY = vecNormalize(directionY);

  // Use native gridPattern if available (brepkit), otherwise fall back to nested linearPattern
  if (typeof kernel.gridPattern === 'function') {
    const compound = kernel.gridPattern(
      shape.wrapped,
      [...dirX],
      [...dirY],
      spacingX,
      spacingY,
      countX,
      countY
    );
    return ok(castResultShape(compound) as Shape3D);
  }

  // Fallback: nested linearPattern. Each call returns a fresh shape, so the
  // intermediate row is always ours to release.
  const rowResult = linearPattern(shape, directionX, countX, spacingX, options);
  if (!rowResult.ok) return rowResult;
  using row = rowResult.value;
  return linearPattern(row, directionY, countY, spacingY, options);
}
