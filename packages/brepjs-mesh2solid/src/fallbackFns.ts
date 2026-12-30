/**
 * Why tier 1 did not rebuild a mesh, as a fixed list. A reason text holds
 * numbers and kernel messages; a category never does.
 */
export const FALLBACK_CATEGORIES = [
  /** A mesh body has a hole, so no closed solid can come from it. */
  'open-body',
  /** Triangles fit no plane, cylinder, cone, sphere or torus. */
  'no-surface-fit',
  /** A scan with too many sphere and torus fits to arrange. */
  'freeform-part',
  /** The kernel could not split the fitted surfaces along their intersections. */
  'arrangement-failed',
  /** No rebuilt face lies on a mesh body. */
  'body-not-covered',
  /** The mesh does not split into few enough smooth charts. */
  'no-smooth-charts',
  /** A B-spline face could not be cut along its boundary. */
  'chart-not-trimmed',
  /** The rebuilt faces leave a gap. */
  'faces-do-not-close',
  /** An internal cavity could not be cut from the body around it. */
  'cavity-not-cut',
  /** The faces close, but the kernel makes no valid solid from them. */
  'invalid-solid',
  /** The rebuilt solid is too far from the mesh. */
  'too-far-from-mesh',
  /** The engine or the kernel threw. */
  'crash',
] as const;

export type FallbackCategory = (typeof FALLBACK_CATEGORIES)[number];

export type Failure = { ok: false; category: FallbackCategory; reason: string };

export function fail(category: FallbackCategory, reason: string): Failure {
  return { ok: false, category, reason };
}
