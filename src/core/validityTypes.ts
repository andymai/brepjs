/**
 * Topological validity phantom brands (ADR-0005).
 *
 * Phantom types that encode topological invariants as type-level brands.
 * Smart constructors check the invariant at runtime; type guards narrow in-place.
 * A brand on its own does not prove that a check ran: many functions only set it.
 * On manifold the wire checks are weak: an open wire can pass `isClosedWire()`,
 * and a wire that is not planar can pass `isPlanarWire()`.
 *
 * - ClosedWire<D>: wire forms a closed loop
 * - OrientedFace<D>: face has consistent normal orientation
 * - ManifoldShell: shell is watertight
 * - ValidSolid: solid passes the validity check of the kernel
 */

// Type-only imports — erased at runtime, no circular dependency
import type { Dimension } from './dimensionTypes.js';
import type { Wire, Face, Shell, Solid } from './shapeTypes.js';
import type { Result } from './result.js';

import { ok, err } from './result.js';
import { getKernel } from '@/kernel/index.js';

// ---------------------------------------------------------------------------
// Phantom brand symbols
// ---------------------------------------------------------------------------

/** Phantom brand: wire forms a closed loop. */
declare const __closed: unique symbol;
/** Phantom brand: face has consistent normal orientation. */
declare const __oriented: unique symbol;
/** Phantom brand: shell is manifold (watertight, no dangling faces). */
declare const __manifold: unique symbol;
/** Phantom brand: solid passes the validity check of the kernel. */
declare const __valid: unique symbol;

// ---------------------------------------------------------------------------
// Topological validity types
// ---------------------------------------------------------------------------

/**
 * A wire that forms a closed loop.
 * `closedWire()`, `wireLoop()` and `isClosedWire()` check this. Other functions,
 * such as `outerWire()`, only set the type.
 * Assignable to `Wire<D>` — a subtype, not a separate type.
 */
export type ClosedWire<D extends Dimension = '3D'> = Wire<D> & { readonly [__closed]: true };

/**
 * A face with consistent normal orientation.
 * `orientedFace()` and `isOrientedFace()` check only that the kernel accepts the
 * face as valid. Other functions, such as `face()`, only set the type.
 * Assignable to `Face<D>`.
 */
export type OrientedFace<D extends Dimension = '3D'> = Face<D> & { readonly [__oriented]: true };

/**
 * A shell proven to be manifold (watertight, no dangling faces).
 * Obtained via `manifoldShell()` or `isManifoldShell()`.
 * Assignable to `Shell`.
 */
export type ManifoldShell = Shell & { readonly [__manifold]: true };

/**
 * A solid that passes the validity check of the kernel.
 * `validSolid()` and `isValidSolid()` run the check, and so do some operations,
 * such as `healSolid()`. Others, such as the primitives and the booleans, only
 * set the type. If you are not sure about a solid, run the check.
 * Assignable to `Solid`.
 */
export type ValidSolid = Solid & { readonly [__valid]: true };

// ---------------------------------------------------------------------------
// Type guards (runtime checks via kernel)
// ---------------------------------------------------------------------------

/**
 * Type guard — check if a wire is closed (forms a loop).
 * Uses the kernel's `curveIsClosed` to verify at runtime.
 */
export function isClosedWire<D extends Dimension>(wire: Wire<D>): wire is ClosedWire<D> {
  return getKernel().curveIsClosed(wire.wrapped);
}

/**
 * Type guard — check if a face is valid and thus safe to use in operations.
 *
 * Uses the validity check of the kernel. The OCCT kernels run
 * `BRepCheck_Analyzer`, which verifies geometric and topological correctness.
 * brepkit checks solids only, so each brepkit face passes. manifold accepts a
 * face from `face()` or `polygon()`, and rejects each face from `getFaces()`.
 * Faces produced by kernel operations (makeFace,
 * extrude, revolve, boolean ops) are oriented by construction. For faces
 * from STEP/IGES imports or external sources, validity does not guarantee
 * consistent normal orientation — use with caution or re-orient first.
 */
export function isOrientedFace<D extends Dimension>(face: Face<D>): face is OrientedFace<D> {
  return getKernel().isValid(face.wrapped);
}

/**
 * Type guard — check if a shell is manifold (watertight, no dangling faces).
 * Checks kernel validity, then attempts `solidFromShell` — if the shell
 * can form a valid solid, it is manifold by definition.
 *
 * The temporary solid created for the proof is disposed immediately to avoid
 * WASM memory leaks.
 */
export function isManifoldShell(shell: Shell): shell is ManifoldShell {
  const kernel = getKernel();
  if (!kernel.isValid(shell.wrapped)) return false;
  // Use strict validation for the manifold proof — relaxed validation
  // may accept open shells sewn into a "solid" that aren't truly watertight.
  const validate = kernel.isValidStrict?.bind(kernel) ?? kernel.isValid.bind(kernel);
  // A manifold shell can be converted to a solid — try it as a proof
  try {
    const solid = kernel.solidFromShell(shell.wrapped);
    const valid = validate(solid);
    // Dispose the temporary solid to prevent WASM memory leaks
    try {
      kernel.dispose(solid);
    } catch {
      /* best-effort cleanup */
    }
    return valid;
  } catch {
    return false;
  }
}

/**
 * Type guard: check if a solid passes the validity check of the kernel. The OCCT
 * kernels run `BRepCheck_Analyzer`, brepkit runs `validateSolidRelaxed`, and
 * manifold makes sure that the mesh is not empty and has no error status.
 */
export function isValidSolid(solid: Solid): solid is ValidSolid {
  return getKernel().isValid(solid.wrapped);
}

// ---------------------------------------------------------------------------
// Smart constructors — return Result<T, string> for consistency with core Result type
// ---------------------------------------------------------------------------

/**
 * Prove that a wire is closed, returning a branded `ClosedWire` on success.
 * This is the primary smart constructor for `ClosedWire`.
 *
 * @example
 * ```ts
 * const w = wire([e1, e2, e3]);
 * const closed = closedWire(unwrap(w));
 * if (isOk(closed) && isPlanarWire(closed.value)) {
 *   const f = face(closed.value); // face() takes a ClosedWire & PlanarWire
 * }
 * ```
 */
export function closedWire<D extends Dimension>(wire: Wire<D>): Result<ClosedWire<D>, string> {
  if (isClosedWire(wire)) return ok(wire);
  return err('Wire is not closed: start and end points do not coincide');
}

/**
 * Run the `isOrientedFace()` check, returning a branded `OrientedFace` on success.
 */
export function orientedFace<D extends Dimension>(face: Face<D>): Result<OrientedFace<D>, string> {
  if (isOrientedFace(face)) return ok(face);
  return err('Face orientation is inconsistent or face is invalid');
}

/**
 * Prove that a shell is manifold, returning a branded `ManifoldShell` on success.
 */
export function manifoldShell(shell: Shell): Result<ManifoldShell, string> {
  if (isManifoldShell(shell)) return ok(shell);
  return err('Shell is not manifold: has free edges or is invalid');
}

/**
 * Prove that a solid is valid, returning a branded `ValidSolid` on success.
 */
export function validSolid(solid: Solid): Result<ValidSolid, string> {
  if (isValidSolid(solid)) return ok(solid);
  return err('Solid failed BRepCheck validation');
}

// ---------------------------------------------------------------------------
// Geometric validity brands (ADR-0011)
// ---------------------------------------------------------------------------

/** Phantom brand: underlying surface / edges lie in a geometric plane. */
declare const __planar: unique symbol;

/**
 * A face whose underlying surface is a geometric plane.
 * `planarFace()`, `isPlanarFace()` and `face()` check this. Other functions, such
 * as `sketchFace()`, can set the type without a check.
 * Assignable to `Face<D>`.
 */
export type PlanarFace<D extends Dimension = '3D'> = Face<D> & { readonly [__planar]: true };

/**
 * A wire whose edges all lie in a common plane.
 * `planarWire()` and `isPlanarWire()` check this. The wire of a `Sketch` has this
 * type without a check.
 * Assignable to `Wire<D>`.
 */
export type PlanarWire<D extends Dimension = '3D'> = Wire<D> & { readonly [__planar]: true };

// ---------------------------------------------------------------------------
// Geometric validity type guards
// ---------------------------------------------------------------------------

/** Type guard — check if a face is planar (underlying surface is a plane). */
export function isPlanarFace<D extends Dimension>(face: Face<D>): face is PlanarFace<D> {
  return getKernel().surfaceType(face.wrapped) === 'plane';
}

/**
 * Type guard — check if a wire is planar (all edges lie in a common plane).
 * Strategy: try planar-only face construction first (fast path on OCCT — throws
 * for non-planar wires). If that succeeds, verify the surface type. If it
 * fails, fall back to general mode and check whether the resulting surface is
 * a plane. This handles kernel-specific differences in the planar flag.
 */
export function isPlanarWire<D extends Dimension>(wire: Wire<D>): wire is PlanarWire<D> {
  const kernel = getKernel();
  // Helper: build face, check surface type, dispose
  const checkFace = (onlyPlane: boolean): boolean => {
    try {
      const tempFace = kernel.makeFace(wire.wrapped, onlyPlane);
      const stype = kernel.surfaceType(tempFace);
      try {
        kernel.dispose(tempFace);
      } catch {
        /* best-effort cleanup */
      }
      return stype === 'plane';
    } catch {
      return false;
    }
  };
  // Planar-only mode: OCCT throws for non-planar, brepkit may not
  const planarResult = checkFace(true);
  if (planarResult) return true;
  // General mode fallback: build any surface and inspect its type
  return checkFace(false);
}

// ---------------------------------------------------------------------------
// Geometric validity smart constructors
// ---------------------------------------------------------------------------

/** Prove that a face is planar, returning a branded `PlanarFace` on success. */
export function planarFace<D extends Dimension>(face: Face<D>): Result<PlanarFace<D>, string> {
  if (isPlanarFace(face)) return ok(face);
  return err('Face is not planar: underlying surface is not a geometric plane');
}

/** Prove that a wire is planar, returning a branded `PlanarWire` on success. */
export function planarWire<D extends Dimension>(wire: Wire<D>): Result<PlanarWire<D>, string> {
  if (isPlanarWire(wire)) return ok(wire);
  return err('Wire is not planar: edges do not lie in a common plane');
}
