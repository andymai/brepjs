/**
 * Face scoring for geometric fallback matching.
 * Modeled on the existing pattern in originTrackingFns.ts.
 */

import type { GeometricHint } from './shapeRefTypes.js';
import type { Face } from '@/core/shapeTypes.js';
import { normalAt, faceCenter, faceGeomType } from '@/topology/faceFns.js';
import { measureArea } from '@/measurement/measureFns.js';

// ---------------------------------------------------------------------------
// Scorer type
// ---------------------------------------------------------------------------

/** Scoring function: higher score = better match. Returns -Infinity to reject. */
export type FaceScorer = (hint: GeometricHint, face: Face) => number;

// ---------------------------------------------------------------------------
// Default scorer
// ---------------------------------------------------------------------------

/** Centroid distance, in model units, that a face of any size can move. */
const MIN_REACH = 10;
/**
 * Penalties from just beyond {@link MIN_REACH} to the full reach. The first one is a clear
 * step up from the 1.0 at MIN_REACH, so of two faces with the same normal, the one within
 * MIN_REACH wins. The last one keeps an aligned match above the minimum score.
 */
const FAR_PENALTY = [1.11, 1.49] as const;

/**
 * Penalty for a centroid that moved by `distance`, or `Infinity` when the face
 * is out of reach. The reach is the side of a square with the hint's area, and
 * at least {@link MIN_REACH}.
 */
function distancePenalty(distance: number, area = 0): number {
  if (distance <= MIN_REACH) return (distance / MIN_REACH) ** 2;
  const reach = Math.sqrt(area);
  if (distance > reach) return Infinity;
  const [near, far] = FAR_PENALTY;
  return near + ((far - near) * (distance - MIN_REACH)) / (reach - MIN_REACH);
}

/**
 * Default face scorer combining surface type, normal alignment, centroid proximity,
 * and area similarity.
 *
 * Scoring breakdown:
 * - Surface type match: +1.0 (mismatch when both defined: -Infinity)
 * - Normal dot product: weighted contribution (rejected if < 0.707)
 * - Centroid distance: penalty of (distance / 10)² up to 10 model units, then
 *   1.11 to 1.49 up to the square root of the hint's area (rejected beyond both)
 * - Area ratio: penalized if |log(hintArea / faceArea)| > 1.0
 */
export function defaultScorer(hint: GeometricHint, face: Face): number {
  let score = 0;

  // Surface type
  const faceType = faceGeomType(face);
  if (hint.surfaceType !== undefined) {
    if (faceType === hint.surfaceType) {
      score += 1.0;
    } else {
      return -Infinity;
    }
  }

  // Normal dot product
  if (hint.normal !== undefined) {
    const faceNormal = normalAt(face);
    const dot =
      hint.normal[0] * faceNormal[0] +
      hint.normal[1] * faceNormal[1] +
      hint.normal[2] * faceNormal[2];
    if (dot < 0.707) return -Infinity;
    score += dot;
  }

  // Centroid distance penalty
  if (hint.centroid !== undefined) {
    const faceCentroid = faceCenter(face);
    const dx = hint.centroid[0] - faceCentroid[0];
    const dy = hint.centroid[1] - faceCentroid[1];
    const dz = hint.centroid[2] - faceCentroid[2];
    const penalty = distancePenalty(Math.hypot(dx, dy, dz), hint.area);
    if (penalty === Infinity) return -Infinity;
    score -= penalty;
  }

  // Area ratio penalty
  if (hint.area !== undefined && hint.area > 0) {
    const areaResult = measureArea(face);
    if (areaResult.ok && areaResult.value > 0) {
      const logRatio = Math.abs(Math.log(hint.area / areaResult.value));
      if (logRatio > 1.0) {
        score -= logRatio;
      }
    }
  }

  return score;
}
