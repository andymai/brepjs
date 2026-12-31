/**
 * Functional convex hull operation.
 *
 * Computes the 3D convex hull of one or more shapes using QuickHull.
 */

import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import type { Solid, AnyShape, Dimension } from '@/core/shapeTypes.js';
import { castResultShape, disposeResultShape, isSolid } from '@/core/shapeTypes.js';
import { type Result, ok, err, isErr } from '@/core/result.js';
import { validationError, kernelError, BrepErrorCode } from '@/core/errors.js';

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface HullOptions {
  /**
   * The largest distance between a curved face or edge and the hull (default: 0.1). A smaller
   * value gives more facets and takes more time. The corners of the shapes are always exact.
   * On a curved face or edge, the distance can always be 1/2000 of the size of the face or edge.
   */
  tolerance?: number;
}

// ---------------------------------------------------------------------------
// Pre-validation
// ---------------------------------------------------------------------------

function validateNotNull(shape: { wrapped: KernelShape }, label: string): Result<undefined> {
  if (getKernel().isNull(shape.wrapped)) {
    return err(validationError(BrepErrorCode.NULL_SHAPE_INPUT, `${label} is a null shape`));
  }
  return ok(undefined);
}

// ---------------------------------------------------------------------------
// hull()
// ---------------------------------------------------------------------------

/**
 * Compute the 3D convex hull of one or more shapes.
 *
 * Returns the convex solid through the corners of the input, and through points on its curved
 * edges and faces. The hull of a solid with only flat faces is exact.
 *
 * @param shapes - One or more 3D shapes to hull.
 * @param options - Optional tolerance settings.
 */
export function hull(
  shapes: ReadonlyArray<AnyShape<Dimension>>,
  options: HullOptions = {}
): Result<Solid> {
  if (shapes.length === 0) {
    return err(
      validationError(
        BrepErrorCode.HULL_EMPTY_INPUT,
        'hull: at least one shape is required',
        undefined,
        undefined,
        'Provide one or more shapes to compute a convex hull'
      )
    );
  }

  for (const [i, shape] of shapes.entries()) {
    const check = validateNotNull(shape, `hull: shapes[${i}]`);
    if (isErr(check)) return check;
  }

  const tolerance = options.tolerance ?? 0.1;

  try {
    const kernel = getKernel();
    const ocShapes = shapes.map((s) => s.wrapped);
    const resultOc = kernel.hull(ocShapes, tolerance);
    const cast = castResultShape(resultOc);

    if (!isSolid(cast)) {
      disposeResultShape(cast);
      return err(
        kernelError(
          BrepErrorCode.HULL_NOT_3D,
          'Hull result is not a solid; input may be degenerate'
        )
      );
    }

    return ok(cast);
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);

    // Distinguish degenerate from general failures
    if (raw.includes('coplanar') || raw.includes('fewer than') || raw.includes('degenerate')) {
      return err(kernelError(BrepErrorCode.HULL_DEGENERATE, `Hull degenerate: ${raw}`, e));
    }

    return err(kernelError(BrepErrorCode.HULL_FAILED, `Hull operation failed: ${raw}`, e));
  }
}
