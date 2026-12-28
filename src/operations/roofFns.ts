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
import { createSolid } from '@/core/shapeTypes.js';
import { DEG2RAD } from '@/core/constants.js';
import { DisposalScope } from '@/core/disposal.js';
import type { Vec3 } from '@/core/types.js';
import { vecDistance } from '@/core/vecOps.js';
import type { PlanarWire, ValidSolid } from '@/core/validityTypes.js';
import { type Result, ok, err } from '@/core/result.js';
import { kernelError, BrepErrorCode } from '@/core/errors.js';
import { getEdges } from '@/topology/shapeFns.js';
import { curveEndPoint, curveStartPoint } from '@/topology/curveFns.js';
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

/** The corners of a closed wire. Its edges can have any order and any direction. */
function extractPolygon(w: Wire<Dimension>): SkPoint2D[] {
  const rest = getEdges(w).map((e): [Vec3, Vec3] => [curveStartPoint(e), curveEndPoint(e)]);
  const length = rest.reduce((sum, [a, b]) => sum + vecDistance(a, b), 0);
  const corners: SkPoint2D[] = [];
  const start: Vec3 = rest[0]?.[0] ?? [0, 0, 0];
  let at = start;
  let gaps = 0;
  while (rest.length > 0) {
    const steps = rest.map(([a, b]) => {
      const [near, far] = vecDistance(at, a) <= vecDistance(at, b) ? [a, b] : [b, a];
      return { near, far, gap: vecDistance(at, near) };
    });
    const step = steps.reduce((best, other) => (other.gap < best.gap ? other : best));
    rest.splice(steps.indexOf(step), 1);
    corners.push({ x: step.near[0], y: step.near[1] });
    gaps += step.gap;
    at = step.far;
  }
  gaps += vecDistance(at, start);
  if (gaps > 1e-5 * length) throw new Error('The edges of the wire do not form one closed loop');
  return corners;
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
      if (!face.ok) throw new Error('Failed to build a roof face', { cause: face.error });
      faces.push(scope.register(face.value).wrapped);
    }

    let solid = kernel.sewAndSolidify(faces, 1e-6);
    // Faces that do not close give a shell or an invalid solid, without an exception.
    const isClosed = () => kernel.shapeType(solid) === 'solid' && kernel.isValid(solid);
    let valid = false;
    try {
      valid = isClosed();
      // On a valid solid, fixShape can remove an edge shorter than 3e-7 and leave an open shell.
      if (valid) return ok(createSolid(solid) as ValidSolid);
      const fixed = kernel.fixShape(solid);
      // fixShape returns a fresh slot on arena kernels; release the pre-fix solid.
      if (fixed !== solid) kernel.dispose(solid);
      solid = fixed;
      valid = isClosed();
    } finally {
      if (!valid) kernel.dispose(solid);
    }
    if (valid) return ok(createSolid(solid) as ValidSolid);
    return err(kernelError(BrepErrorCode.ROOF_FAILED, 'The roof faces do not close'));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return err(kernelError(BrepErrorCode.ROOF_FAILED, `Roof generation failed: ${msg}`, e));
  }
}
