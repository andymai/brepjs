/**
 * Roof generation from a wire using straight skeleton extrusion.
 * Produces a solid roof shape where each edge slopes inward at a given angle.
 *
 * ADR-0006: the straight skeleton stays in TypeScript, because it only prepares the
 * corners of the faces. The kernel builds the actual B-Rep faces and solid.
 */

import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import type { ClosedWire, Dimension, Wire } from '@/core/shapeTypes.js';
import { createSolid, disposeResultShape, isSolid } from '@/core/shapeTypes.js';
import { DEG2RAD } from '@/core/constants.js';
import { DisposalScope } from '@/core/disposal.js';
import type { Vec3 } from '@/core/types.js';
import type { PlanarWire, ValidSolid } from '@/core/validityTypes.js';
import { isValidSolid } from '@/core/validityTypes.js';
import { type Result, ok, err } from '@/core/result.js';
import { kernelError, BrepErrorCode } from '@/core/errors.js';
import { getEdges } from '@/topology/shapeFns.js';
import { curveStartPoint } from '@/topology/curveFns.js';
import { makePolygon } from '@/topology/surfaceBuilders.js';
import { computeStraightSkeleton } from './straightSkeleton.js';
import type { SkPoint2D } from './straightSkeleton.js';

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface RoofOptions {
  /** Roof slope angle in degrees (default: 45). */
  readonly angle?: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractPolygon(w: Wire<Dimension>): SkPoint2D[] {
  const edges = getEdges(w);
  const pts = edges.map((e) => {
    const pt = curveStartPoint(e);
    return { x: pt[0], y: pt[1] };
  });
  // Strip duplicate closing vertex if present
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (
    pts.length > 1 &&
    first &&
    last &&
    Math.abs(first.x - last.x) < 1e-10 &&
    Math.abs(first.y - last.y) < 1e-10
  ) {
    pts.pop();
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Main function
// ---------------------------------------------------------------------------

/**
 * Create a roof solid from a planar wire using the straight skeleton algorithm.
 * Each polygon edge produces a sloped face rising toward the skeleton ridge.
 *
 * @param w - A planar wire defining the roof footprint
 * @param options - Optional angle (degrees) for the roof slope
 * @returns A Result containing the roof Solid, or an error
 */
export function roof(
  w: ClosedWire<Dimension> & PlanarWire<Dimension>,
  options?: RoofOptions
): Result<ValidSolid> {
  const angle = (options?.angle ?? 45) * DEG2RAD;
  const tanAngle = Math.tan(angle);

  try {
    const polygon = extractPolygon(w);
    if (polygon.length < 3) {
      return err(
        kernelError(
          BrepErrorCode.ROOF_FAILED,
          'Wire must have at least 3 edges for roof generation'
        )
      );
    }

    const skeletonResult = computeStraightSkeleton(polygon);
    if (!skeletonResult.ok) return skeletonResult;
    const skeleton = skeletonResult.value;
    if (skeleton.faces.length === 0) {
      return err(
        kernelError(BrepErrorCode.ROOF_FAILED, 'Straight skeleton computation produced no faces')
      );
    }

    const kernel = getKernel();
    using scope = new DisposalScope();
    const faces: KernelShape[] = [];
    for (const points of [
      skeleton.faces.flatMap(({ vertices: [p] }): Vec3[] => (p ? [[p.x, p.y, 0]] : [])).reverse(),
      ...skeleton.faces.map(({ vertices, heights }) =>
        vertices.map(({ x, y }, i): Vec3 => [x, y, (heights[i] ?? 0) * tanAngle])
      ),
    ]) {
      const face = makePolygon(points);
      if (!face.ok) {
        return err(
          kernelError(BrepErrorCode.ROOF_FAILED, 'Failed to build a roof face', face.error)
        );
      }
      faces.push(scope.register(face.value).wrapped);
    }

    let solid: KernelShape;
    try {
      solid = kernel.sewAndSolidify(faces, 1e-6);
      const fixed = kernel.fixShape(solid);
      // fixShape returns a fresh slot on arena kernels; release the pre-fix solid.
      if (fixed !== solid) kernel.dispose(solid);
      const result = createSolid(fixed);
      // Faces that do not close give a shell or an invalid solid, without an exception.
      if (isSolid(result) && isValidSolid(result)) return ok(result);
      disposeResultShape(result);
      return err(kernelError(BrepErrorCode.ROOF_FAILED, 'The roof faces do not close'));
    } catch (solidifyErr) {
      if (solid) kernel.dispose(solid);
      try {
        const sewn = createSolid(kernel.sew(faces, 1e-6));
        // sew() doesn't guarantee a valid solid — validate before branding
        if (isValidSolid(sewn)) return ok(sewn);
        disposeResultShape(sewn);
        return err(
          kernelError(BrepErrorCode.ROOF_FAILED, 'Sew fallback produced invalid solid', solidifyErr)
        );
      } catch (sewErr) {
        return err(kernelError(BrepErrorCode.ROOF_FAILED, 'Failed to sew roof faces', sewErr));
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return err(kernelError(BrepErrorCode.ROOF_FAILED, `Roof generation failed: ${msg}`, e));
  }
}
