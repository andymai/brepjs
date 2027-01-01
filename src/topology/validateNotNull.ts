import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import { type Result, ok, err } from '@/core/result.js';
import { validationError, BrepErrorCode } from '@/core/errors.js';

export function validateNotNull(shape: { wrapped: KernelShape }, label: string): Result<undefined> {
  if (getKernel().isNull(shape.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, `${label} is a null shape`));
  }
  return ok(undefined);
}
