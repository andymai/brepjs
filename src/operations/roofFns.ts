/**
 * Roof generation from a wire using straight skeleton extrusion.
 * Produces a solid roof shape where each edge slopes inward at a given angle.
 *
 * ADR-0006: TypeScript prepares only the corners of the faces. The kernel builds the B-Rep.
 */

import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import type { ClosedWire, Dimension, Wire } from '@/core/shapeTypes.js';
import { createFace, createSolid, isSolid } from '@/core/shapeTypes.js';
import { DEG2RAD } from '@/core/constants.js';
import { DisposalScope } from '@/core/disposal.js';
import type { Vec3 } from '@/core/types.js';
import { vecDistance } from '@/core/vecOps.js';
import type { PlanarWire, ValidSolid } from '@/core/validityTypes.js';
import { isValidSolid } from '@/core/validityTypes.js';
import { type Result, ok, err } from '@/core/result.js';
import { kernelError, BrepErrorCode } from '@/core/errors.js';
import { getEdges } from '@/topology/shapeFns.js';
import { curveEndPoint, curveStartPoint } from '@/topology/curveFns.js';
import { makePolygon } from '@/topology/surfaceBuilders.js';
import { subShapeCount } from '@/topology/topologyQueryFns.js';
import { joinedSkeleton, signedArea } from './straightSkeleton.js';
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

/** The corners of a closed wire, and its height. Its edges can have any order and any direction. */
function extractPolygon(w: Wire<Dimension>): { polygon: SkPoint2D[]; z: number } {
  const rest = getEdges(w).map((e): [Vec3, Vec3] => [curveStartPoint(e), curveEndPoint(e)]);
  const length = rest.reduce((sum, [a, b]) => sum + vecDistance(a, b), 0);
  const heights = rest.flatMap(([a, b]) => [a[2], b[2]]);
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
  // The length alone would permit a steep strip when the strip is long and thin. The area prevents this.
  const flat = Math.min(1e-5 * length, (1e-3 * Math.abs(signedArea(corners))) / length);
  if (heights.some((z) => Math.abs(z - start[2]) > flat))
    throw new Error('The wire is not horizontal. All its corners must have the same z');
  return { polygon: corners, z: start[2] };
}

// ---------------------------------------------------------------------------
// Main function
// ---------------------------------------------------------------------------

/**
 * Create a roof solid from a planar wire using the straight skeleton algorithm.
 * Each polygon edge produces a sloped face rising toward the skeleton ridge.
 *
 * @param w - A horizontal wire defining the roof footprint. The roof stands at its height.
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
    const { polygon, z } = extractPolygon(w);
    if (polygon.length < 3) {
      return err(
        kernelError(
          BrepErrorCode.ROOF_FAILED,
          'Wire must have at least 3 edges for roof generation'
        )
      );
    }

    const kernel = getKernel();
    // The OCCT sewing leaves an edge shorter than 3e-7 open, and it can run without end when its
    // tolerance is larger than an edge. brepkit joins such an edge, but it refuses a face that is
    // more than 1e-7 out of its plane.
    const [shortestEdge, sewingTolerance] =
      kernel.kernelId === 'brepkit' ? [1e-7, 1e-6] : [3e-7, 1e-7];
    const skeletonResult = joinedSkeleton(polygon, shortestEdge);
    if (!skeletonResult.ok) return skeletonResult;
    const skeleton = skeletonResult.value;
    if (skeleton.faces.length === 0) {
      return err(
        kernelError(BrepErrorCode.ROOF_FAILED, 'Straight skeleton computation produced no faces')
      );
    }

    const failed = (message: string, cause?: unknown) =>
      err(kernelError(BrepErrorCode.ROOF_FAILED, message, cause));
    using scope = new DisposalScope();
    const faces: KernelShape[] = [];
    for (const points of [
      skeleton.faces.flatMap(({ vertices: [p] }): Vec3[] => (p ? [[p.x, p.y, z]] : [])).reverse(),
      ...skeleton.faces.map(({ vertices, heights }) =>
        vertices.map(({ x, y }, i): Vec3 => [x, y, z + (heights[i] ?? 0) * tanAngle])
      ),
    ]) {
      const f = makePolygon(points);
      if (!f.ok) return failed(`Failed to build a roof face: ${f.error.message}`, f.error);
      faces.push(scope.register(f.value).wrapped);
    }

    const sewn = kernel.sewAndSolidify(faces, sewingTolerance);
    let solid = createSolid(sewn);
    let result: ValidSolid | undefined;
    try {
      const fixed = kernel.fixShape(sewn);
      // fixShape returns a fresh slot on arena kernels; release the pre-fix solid.
      if (fixed !== sewn) {
        solid[Symbol.dispose]();
        solid = createSolid(fixed);
      }
      // isValid accepts an open shell and a face that is inside out. In a correct roof, two faces
      // share each edge, no area is below the noise of fixShape, and the slope gives the total area.
      const parts = kernel.iterShapes(fixed, 'face').map((f) => scope.register(createFace(f)));
      const sides = parts.reduce((sum, part) => sum + subShapeCount(part, 'edge'), 0);
      const shared = sides === 2 * subShapeCount(solid, 'edge');
      const area = Math.abs(signedArea(polygon)) * (1 + Math.hypot(1, tanAngle));
      const covered = Math.abs(kernel.area(fixed) - area) < 1e-4 * area;
      const outward = parts.every((f) => kernel.area(f.wrapped) > -1e-9 * area);
      if (shared && covered && outward && isSolid(solid) && isValidSolid(solid)) result = solid;
    } finally {
      if (!result) solid[Symbol.dispose]();
    }
    if (result) return ok(result);
    return failed(
      'The roof faces do not form a solid. Remove very short edges, or corners that are nearly at the same point.'
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return err(kernelError(BrepErrorCode.ROOF_FAILED, `Roof generation failed: ${msg}`, e));
  }
}
