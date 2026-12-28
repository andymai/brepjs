/**
 * Kernel capability flags — let callers route work by what a kernel *is*, not by
 * its id. The headline need: send export/measurement to an exact B-rep kernel
 * and fast previews to a mesh kernel without hard-coding `'manifold'` vs
 * `'occt-wasm'` at every call site.
 *
 * `tessellationModel` also tells the quality layer (see {@link ./quality.js})
 * *how* a kernel's mesh resolution is controlled:
 * - `'build-time'`  — the mesh is fixed when the solid is built (e.g. Manifold's
 *   global circular-segment setting); quality must be applied *before* building.
 * - `'extract-time'`— the shape is exact and tessellated on demand with a
 *   per-call deflection (e.g. OCCT); quality is the default deflection at
 *   `mesh()`/export time.
 * - `'none'`        — no tessellation control (or not a meshing kernel).
 * @module
 */

export type TessellationModel = 'build-time' | 'extract-time' | 'none';

export interface KernelCapabilities {
  /** Exact B-rep geometry (vs. a mesh approximation). */
  readonly exact: boolean;
  /** Can serialize to B-rep exchange formats (BREP/STEP). */
  readonly brepExport: boolean;
  /** Volume/area/length match the analytic value (vs. mesh-approximate). */
  readonly exactMeasurement: boolean;
  /** How tessellation resolution is controlled — see module docs. */
  readonly tessellationModel: TessellationModel;
  /**
   * `*WithHistory` maps come from the kernel's own operation history, so a
   * face listed as generated from a source face is that face's offset, sweep,
   * or fillet. Kernels that rebuild the maps by geometric matching leave it unset.
   */
  readonly nativeHistory?: boolean | undefined;
  /**
   * `sew` keeps every face's orientation, so faces wound consistently sew into a
   * consistently oriented shell, and `solidFromShell` bounds the solid by that
   * shell as it is (after `reverseShape`, by its inside-out twin). Mesh import
   * relies on it to build solids without an orientation repair pass. Kernels
   * that reorient while sewing leave it unset.
   */
  readonly sewKeepsOrientation?: boolean | undefined;
  /**
   * A rigid move (`locate`) gives a shape that shares the geometry of its
   * source and has a new location, and the kernel's operations take such a
   * shape as they take a copy. `translate` and `rotate` then move by location:
   * constant time, and one mesh for all moved copies of a shape. Kernels that
   * copy the geometry on each move leave it unset.
   */
  readonly placementSharesGeometry?: boolean | undefined;
  /**
   * `importSTL` returns the bodies of the mesh: a solid per closed body, a
   * shell per open one, and a face per triangle that joins no other. The STL
   * importer uses that result as it is. Kernels that return the facets as a
   * compound of loose faces, for the importer to sew, leave it unset.
   */
  readonly stlImportReturnsBodies?: boolean | undefined;
  /**
   * `makeFaceOnSurface` trims the given surface, so a face within a curved face
   * has the exact area. Kernels that fill the outline with a surface of their
   * own leave it unset.
   */
  readonly trimsCurvedSurfaces?: boolean | undefined;
}

/** Default for an exact B-rep kernel (OCCT family, brepkit). */
export const EXACT_BREP_CAPABILITIES: KernelCapabilities = {
  exact: true,
  brepExport: true,
  exactMeasurement: true,
  tessellationModel: 'extract-time',
};

/** Ids of the OCCT-family kernels, in the order that a mesh kernel prefers for exact results. */
export const OCCT_KERNEL_IDS = ['occt', 'occt-wasm'] as const;

/** OCCT-family kernels: exact B-rep with OCCT's own shape history and sewing. */
export const OCCT_CAPABILITIES: KernelCapabilities = {
  ...EXACT_BREP_CAPABILITIES,
  nativeHistory: true,
  sewKeepsOrientation: true,
  placementSharesGeometry: true,
  trimsCurvedSurfaces: true,
};

/**
 * Conservative fallback for a kernel that doesn't declare capabilities: assume
 * exact B-rep so export/measurement aren't wrongly blocked, but claim no
 * tessellation control.
 */
export const DEFAULT_CAPABILITIES: KernelCapabilities = {
  exact: true,
  brepExport: true,
  exactMeasurement: true,
  tessellationModel: 'none',
};
