import { BrepErrorCode, validationError, type BrepError } from './errors.js';
import { err, type Err } from './result.js';
import type { Vec3 } from './types.js';
import { vecLength } from './vecOps.js';

type Refusal = Err<BrepError> | undefined;

/** Whether `size` is a finite number above 0. */
export function isPositiveSize(size: number): boolean {
  return Number.isFinite(size) && size > 0;
}

/**
 * Err with `code` when `size` is NaN or infinite. Call it before the kernel: some kernel operations
 * never return from such a size, and the caller cannot stop them.
 */
export function refuseNonFinite(size: number, code: string, label: string): Refusal {
  if (Number.isFinite(size)) return undefined;
  return err(validationError(code, `${label} must be a finite number, got ${size}`));
}

/** Err with `code` when `size` is not positive, or not finite as in {@link refuseNonFinite}. */
export function refuseNonPositive(size: number, code: string, label: string): Refusal {
  if (isPositiveSize(size)) return undefined;
  return err(validationError(code, `${label} must be positive and finite, got ${size}`));
}

/**
 * Throw when a named size of a primitive gives no volume. A kernel can return a solid that is not
 * valid for such a size.
 */
export function requireSizes(
  caller: string,
  sizes: Record<string, number>,
  canBeNegative = false
): void {
  for (const [name, size] of Object.entries(sizes)) {
    if (isPositiveSize(canBeNegative ? Math.abs(size) : size)) continue;
    const need = canBeNegative ? 'finite and not 0' : 'positive and finite';
    throw new Error(`${caller}: the ${name} must be ${need}, got ${size}`);
  }
}

/** Err with `code` when a component of `vec` is NaN or infinite, as in {@link refuseNonFinite}. */
export function refuseNonFiniteVec(vec: readonly number[], code: string, label: string): Refusal {
  if (vec.every(Number.isFinite)) return undefined;
  return err(validationError(code, `${label} must have finite values, got [${vec.join(', ')}]`));
}

/** Err `REVOLVE_INVALID_AXIS` when a value of the center or the length of the direction is not finite. */
export function refuseNonFiniteAxis(center: Vec3, direction: Vec3): Refusal {
  const { REVOLVE_INVALID_AXIS } = BrepErrorCode;
  return (
    refuseNonFinite(vecLength(direction), REVOLVE_INVALID_AXIS, 'The length of the revolve axis') ??
    refuseNonFiniteVec(center, REVOLVE_INVALID_AXIS, 'The revolve center')
  );
}

/** Err `EXTRUDE_INVALID_VECTOR` when the length of an extrusion vector is not finite. */
export function refuseNonFiniteVector(vec: Vec3, caller: string): Refusal {
  const label = `${caller}: the length of the extrusion vector`;
  return refuseNonFinite(vecLength(vec), BrepErrorCode.EXTRUDE_INVALID_VECTOR, label);
}
