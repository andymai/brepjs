import { type Result, ok, err } from '@/core/result.js';
import { validationError } from '@/core/errors.js';

const DEFAULT_RESOLUTION = 48;
const DEFAULT_PADDING = 2;

export const BOOLEAN_OP_CODES: Record<'union' | 'intersection' | 'difference', number> = {
  union: 0,
  intersection: 1,
  difference: 2,
};

export function resolveGridParams(opts?: {
  resolution?: number;
  padding?: number;
}): Result<{ resolution: number; padding: number }> {
  const resolution = opts?.resolution ?? DEFAULT_RESOLUTION;
  const padding = opts?.padding ?? DEFAULT_PADDING;
  if (!Number.isInteger(resolution) || resolution < 1) {
    return err(validationError('VOXEL_INVALID_RESOLUTION', 'resolution must be an integer >= 1.'));
  }
  if (!Number.isInteger(padding) || padding < 1) {
    // Surface Nets needs >= 1 voxel of air margin on every face, else the
    // extracted surface is clipped at the grid boundary.
    return err(validationError('VOXEL_INVALID_PADDING', 'padding must be an integer >= 1.'));
  }
  return ok({ resolution, padding });
}
