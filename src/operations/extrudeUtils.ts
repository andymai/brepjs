/**
 * Shared utilities for extrusion operations.
 * Used by both class-based (extrude.ts) and functional (extrudeFns.ts) APIs.
 */

import { getKernel } from '@/kernel/index.js';
import type { KernelType } from '@/kernel/types.js';
import type { Vec3 } from '@/core/types.js';
import { type Err, type Result, ok, err } from '@/core/result.js';
import { BrepErrorCode, validationError, type BrepError } from '@/core/errors.js';
import { refuseNonFinite } from '@/core/sizeChecks.js';
import { vecLength } from '@/core/vecOps.js';

// ---------------------------------------------------------------------------
// Sweep configuration
// ---------------------------------------------------------------------------

/** Configuration for sweep/pipe operations along a spine. */
export interface SweepOptions {
  /** Use Frenet trihedron for profile orientation */
  frenet?: boolean;
  /** Auxiliary spine for twist control */
  auxiliarySpine?: { wrapped: KernelType };
  /** Scaling law along the path */
  law?: KernelType;
  /** Transition mode at corners: 'right' (sharp), 'transformed', or 'round' */
  transitionMode?: 'right' | 'transformed' | 'round';
  /** Enable contact detection */
  withContact?: boolean;
  /** Support surface for constrained sweeps */
  support?: KernelType;
  /** Force profile to be orthogonal to spine */
  forceProfileSpineOthogonality?: boolean;

  // --- Performance tuning ---

  /**
   * Use BRepOffsetAPI_MakePipe (simple pipe) instead of MakePipeShell.
   * Much faster for constant cross-section profiles, especially rotationally
   * symmetric ones (circles, regular polygons) where orientation doesn't matter.
   * Incompatible with frenet, auxiliarySpine, law, and support options.
   */
  mode?: 'general' | 'simple';
  /** 3D approximation tolerance for MakePipeShell (default: kernel default ~1e-7). */
  tolerance?: number;
  /** Boundary tolerance for MakePipeShell. Defaults to `tolerance` if set. */
  boundTolerance?: number;
  /** Angular tolerance in radians for MakePipeShell. */
  angularTolerance?: number;
  /** Maximum B-spline degree for pipe surface approximation. */
  maxDegree?: number;
  /** Maximum number of approximation segments. */
  maxSegments?: number;
}

// ---------------------------------------------------------------------------
// Extrusion profile types
// ---------------------------------------------------------------------------

/** Configuration for extrusion profile scaling along the path. */
export interface ExtrusionProfile {
  /** Profile curve type: 's-curve' for smooth easing, 'linear' for constant scaling */
  profile?: 's-curve' | 'linear';
  /** End scale factor (1 = same size, 0.5 = half size at end) */
  endFactor?: number;
}

/** Err `EXTRUDE_INVALID_VECTOR` when the length of an extrusion vector is not finite. */
export function refuseNonFiniteVector(vec: Vec3, caller: string): Err<BrepError> | undefined {
  return refuseNonFinite(
    vecLength(vec),
    BrepErrorCode.EXTRUDE_INVALID_VECTOR,
    `${caller}: the length of the extrusion vector`
  );
}

// ---------------------------------------------------------------------------
// Law construction
// ---------------------------------------------------------------------------

/**
 * Build an kernel scaling law from an extrusion profile configuration.
 *
 * The law defines how the cross-section scales along the extrusion path.
 * An `'s-curve'` profile produces smooth ease-in/ease-out scaling, while
 * `'linear'` produces constant-rate scaling.
 *
 * @param extrusionLength - Total length of the extrusion path.
 * @param profile - Profile configuration with curve type and end scale factor.
 * @returns `Result` containing a trimmed kernel `Law_Function`, or a validation error
 *   if the profile type is unsupported.
 */
export function buildLawFromProfile(
  extrusionLength: number,
  { profile, endFactor = 1 }: ExtrusionProfile
): Result<KernelType> {
  if (extrusionLength < 1e-10) {
    return err(validationError('INVALID_EXTRUSION_LENGTH', 'Extrusion length too small (< 1e-10)'));
  }
  if (profile !== 's-curve' && profile !== 'linear') {
    return err(
      validationError('UNSUPPORTED_PROFILE', `Unsupported extrusion profile: ${String(profile)}`)
    );
  }

  const law = getKernel().buildExtrusionLaw(profile, extrusionLength, endFactor);
  return ok(law.Trim(0, extrusionLength, 1e-6));
}
