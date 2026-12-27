import { validationError, type BrepError } from './errors.js';
import { err, type Err } from './result.js';

/** Whether `size` is a finite number above 0. */
export function isPositiveSize(size: number): boolean {
  return Number.isFinite(size) && size > 0;
}

/**
 * Err with `code` when `size` is NaN or infinite. Call it before the kernel: some kernel operations
 * never return from such a size, and the caller cannot stop them.
 */
export function refuseNonFinite(
  size: number,
  code: string,
  label: string
): Err<BrepError> | undefined {
  if (Number.isFinite(size)) return undefined;
  return err(validationError(code, `${label} must be a finite number, got ${size}`));
}

/** Err with `code` when `size` is not positive, or not finite as in {@link refuseNonFinite}. */
export function refuseNonPositive(
  size: number,
  code: string,
  label: string
): Err<BrepError> | undefined {
  if (isPositiveSize(size)) return undefined;
  return err(validationError(code, `${label} must be positive and finite, got ${size}`));
}
