/**
 * Shape healing and validation functions.
 *
 * Uses ShapeFix_Solid, ShapeFix_Face, ShapeFix_Wire, and BRepCheck_Analyzer
 * to validate and repair shapes.
 */

import { getKernel } from '@/kernel/index.js';
import type { AnyShape, Dimension, Face, Wire, Solid, ValidSolid } from '@/core/shapeTypes.js';
import { castResultShape, disposeResultShape, isSolid, isFace, isWire } from '@/core/shapeTypes.js';
import { type Result, ok, err, isOk } from '@/core/result.js';
import { kernelError, validationError, BrepErrorCode } from '@/core/errors.js';
import { getWires, getFaces } from './shapeFns.js';
import { getCachedIsValid, invalidateShapeCache } from './topologyQueryFns.js';

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Check if a shape is valid according to kernel geometry and topology checks.
 */
export function isValid(shape: AnyShape<Dimension>): boolean {
  return getCachedIsValid(shape);
}

// ---------------------------------------------------------------------------
// Healing
// ---------------------------------------------------------------------------

/**
 * Attempt to heal/fix a solid shape.
 *
 * Uses ShapeFix_Solid to repair topology issues like gaps, wrong orientation, etc.
 */
export function healSolid(solid: Solid): Result<ValidSolid> {
  if (!isSolid(solid)) {
    return err(validationError('NOT_A_SOLID', 'Input shape is not a solid'));
  }

  const alreadyValid = isValid(solid);

  try {
    const result = getKernel().healSolid(solid.wrapped);
    if (!result) {
      if (alreadyValid) {
        // Shape was already valid — nothing to fix, return original
        return ok(solid as ValidSolid);
      }
      // Shape was invalid but healer couldn't fix it
      return err(
        kernelError(
          BrepErrorCode.HEAL_NO_EFFECT,
          'Solid healing had no effect — shape is still invalid'
        )
      );
    }
    // castResultShape releases the orphaned pre-downcast slot on occt-wasm; the
    // guard skips in-place kernels (brepkit), where the result is the input.
    const cast = castResultShape(result);
    if (!isSolid(cast)) {
      disposeResultShape(cast);
      return err(kernelError('HEAL_RESULT_NOT_SOLID', 'Healed result is not a solid'));
    }
    // Invalidate cached validity — kernels that heal in-place (e.g. brepkit)
    // return the same handle, so the stale cache entry must be cleared.
    invalidateShapeCache(cast);
    // Verify the healed solid actually passes BRepCheck — ShapeFix_Solid
    // makes a best-effort attempt but does not guarantee full repair.
    if (!isValid(cast)) {
      disposeResultShape(cast);
      return err(
        kernelError('HEAL_SOLID_INCOMPLETE', 'Healed result is still invalid after ShapeFix_Solid')
      );
    }
    return ok(cast as ValidSolid);
  } catch (e) {
    return err(kernelError('HEAL_SOLID_FAILED', 'Solid healing failed', e));
  }
}

/**
 * Attempt to heal/fix a face.
 *
 * Uses ShapeFix_Face to repair wire ordering, orientation, and geometry issues.
 */
export function healFace<D extends Dimension>(face: Face<D>): Result<Face<D>> {
  if (!isFace(face)) {
    return err(validationError('NOT_A_FACE', 'Input shape is not a face'));
  }

  try {
    const result = getKernel().healFace(face.wrapped);
    const cast = castResultShape<D>(result);
    if (!isFace(cast)) {
      disposeResultShape(cast);
      return err(kernelError('HEAL_RESULT_NOT_FACE', 'Healed result is not a face'));
    }
    return ok(cast);
  } catch (e) {
    return err(kernelError('HEAL_FACE_FAILED', 'Face healing failed', e));
  }
}

/**
 * Attempt to heal/fix a wire.
 *
 * Uses ShapeFix_Wire to repair edge connectivity, gaps, and self-intersections.
 * Requires a face for surface context; pass `undefined` to use a default planar context.
 */
export function healWire<D extends Dimension>(wire: Wire<D>, face?: Face<D>): Result<Wire<D>> {
  if (!isWire(wire)) {
    return err(validationError('NOT_A_WIRE', 'Input shape is not a wire'));
  }

  try {
    const result = getKernel().healWire(wire.wrapped, face?.wrapped);
    const cast = castResultShape<D>(result);
    if (!isWire(cast)) {
      disposeResultShape(cast);
      return err(kernelError('HEAL_RESULT_NOT_WIRE', 'Healed result is not a wire'));
    }
    return ok(cast);
  } catch (e) {
    return err(kernelError('HEAL_WIRE_FAILED', 'Wire healing failed', e));
  }
}

/**
 * Attempt to heal any shape by dispatching to the appropriate fixer.
 *
 * Supports solids, faces, and wires. For other shape types, returns the
 * input unchanged.
 */
export function heal<T extends AnyShape<Dimension>>(shape: T): Result<T> {
  if (isSolid(shape)) {
    return healSolid(shape) as Result<T>;
  }
  if (isFace(shape)) {
    return healFace(shape) as Result<T>;
  }
  if (isWire(shape)) {
    return healWire(shape) as Result<T>;
  }
  // For unsupported types, return the shape as-is
  return ok(shape);
}

// ---------------------------------------------------------------------------
// Auto-healing pipeline
// ---------------------------------------------------------------------------

/** Diagnostic for a single healing step. */
export interface HealingStepDiagnostic {
  readonly name: string;
  readonly attempted: boolean;
  readonly succeeded: boolean;
  readonly detail?: string;
}

/** Options for autoHeal. All default to true. */
export interface AutoHealOptions {
  /** Fix wire issues (gaps, connectivity). Default: true. */
  fixWires?: boolean;
  /** Fix face issues (orientation, geometry). Default: true. */
  fixFaces?: boolean;
  /** Fix solid issues (shell gaps, orientation). Default: true. */
  fixSolids?: boolean;
  /** Tolerance for sewing. If provided, applies sewing as a healing step. */
  sewTolerance?: number;
  /** Fix the self-intersections of a wire. Has no effect on other shapes. Default: false. */
  fixSelfIntersection?: boolean;
}

/** Report of what the auto-heal pipeline did. */
export interface HealingReport {
  readonly isValid: boolean;
  /** True when the shape was already valid before healing was attempted. */
  readonly alreadyValid: boolean;
  readonly wiresHealed: number;
  readonly facesHealed: number;
  readonly solidHealed: boolean;
  readonly steps: ReadonlyArray<string>;
  readonly diagnostics: ReadonlyArray<HealingStepDiagnostic>;
}

/**
 * Automatically heal a shape using the appropriate shape-level fixer.
 *
 * If the shape is already valid, returns it unchanged with a no-op report.
 * Uses ShapeFix_Solid/Face/Wire depending on shape type, which internally
 * handles sub-shape healing and reconstruction.
 */
// brepjs-patterns-disable: max-function-lines
export function autoHeal(
  shape: AnyShape<Dimension>,
  options?: AutoHealOptions
): Result<{ shape: AnyShape<Dimension>; report: HealingReport }> {
  const fixWires = options?.fixWires !== false;
  const fixFaces = options?.fixFaces !== false;
  const fixSolids = options?.fixSolids !== false;
  const fixIntersections = options?.fixSelfIntersection === true;
  const sewTolerance = options?.sewTolerance;

  const steps: string[] = [];
  const diagnostics: HealingStepDiagnostic[] = [];

  // First check — if already valid, short-circuit
  if (isValid(shape)) {
    return ok({
      shape,
      report: {
        isValid: true,
        alreadyValid: true,
        wiresHealed: 0,
        facesHealed: 0,
        solidHealed: false,
        steps: ['Shape already valid'],
        diagnostics: [{ name: 'validation', attempted: true, succeeded: true }],
      },
    });
  }

  steps.push('Shape invalid — applying shape-level healing');

  // Count sub-shapes before healing for comparison
  const wiresBefore = getWires(shape).length;
  const facesBefore = getFaces(shape).length;

  let current: AnyShape<Dimension> = shape;
  let solidHealed = false;

  // Advance the pipeline, releasing the previous intermediate — but never the
  // caller's input `shape`, and never an in-place result (same handle).
  const setCurrent = (next: AnyShape<Dimension>): void => {
    const prev = current;
    current = next;
    if (prev !== shape && prev.wrapped !== next.wrapped) {
      disposeResultShape(prev);
    }
  };

  if (sewTolerance !== undefined && isWire(shape)) {
    steps.push('Skipped sewing: a wire has no faces');
    diagnostics.push({
      name: 'sew',
      attempted: false,
      succeeded: false,
      detail: 'a wire has no faces',
    });
  } else if (sewTolerance !== undefined) {
    try {
      setCurrent(castResultShape(getKernel().sew([current.wrapped], sewTolerance)));
      steps.push(`Applied sewing with tolerance ${sewTolerance}`);
      diagnostics.push({
        name: 'sew',
        attempted: true,
        succeeded: true,
        detail: `tolerance=${sewTolerance}`,
      });
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      steps.push(`Sewing failed: ${detail}`);
      diagnostics.push({ name: 'sew', attempted: true, succeeded: false, detail });
    }
  }

  if (fixIntersections && fixWires) {
    if (isWire(current)) {
      const fixed = fixSelfIntersection(current as Wire);
      if (isOk(fixed)) {
        setCurrent(fixed.value);
        steps.push('Applied self-intersection fix');
        diagnostics.push({ name: 'fixSelfIntersection', attempted: true, succeeded: true });
      } else {
        const detail = fixed.error.message;
        steps.push(`Self-intersection fix failed: ${detail}`);
        diagnostics.push({
          name: 'fixSelfIntersection',
          attempted: true,
          succeeded: false,
          detail,
        });
      }
    } else {
      steps.push('Skipped self-intersection fix: the shape is not a wire');
      diagnostics.push({
        name: 'fixSelfIntersection',
        attempted: false,
        succeeded: false,
        detail: 'the shape is not a wire',
      });
    }
  }

  // Apply shape-level healing (ShapeFix_Solid/Face/Wire handles sub-shapes internally)
  const shouldHealShape =
    (isSolid(current) && fixSolids) ||
    (isFace(current) && fixFaces) ||
    (isWire(current) && fixWires);

  if (shouldHealShape) {
    const healResult = heal(current);
    if (isOk(healResult)) {
      setCurrent(healResult.value);
      if (isSolid(shape)) {
        solidHealed = true;
        steps.push('Applied ShapeFix_Solid');
        diagnostics.push({ name: 'healSolid', attempted: true, succeeded: true });
      } else if (isFace(shape)) {
        steps.push('Applied ShapeFix_Face');
        diagnostics.push({ name: 'healFace', attempted: true, succeeded: true });
      } else {
        steps.push('Applied ShapeFix_Wire');
        diagnostics.push({ name: 'healWire', attempted: true, succeeded: true });
      }
    } else {
      steps.push('Shape-level healing failed');
      diagnostics.push({ name: 'healShape', attempted: true, succeeded: false });
    }
  } else {
    diagnostics.push({
      name: 'healShape',
      attempted: false,
      succeeded: false,
      detail: 'skipped by options',
    });
  }

  // Count sub-shapes after healing to detect changes
  const wiresAfter = getWires(current).length;
  const facesAfter = getFaces(current).length;
  const wiresHealed = Math.abs(wiresAfter - wiresBefore);
  const facesHealed = Math.abs(facesAfter - facesBefore);

  if (wiresHealed > 0) steps.push(`Wire count changed by ${wiresHealed}`);
  if (facesHealed > 0) steps.push(`Face count changed by ${facesHealed}`);

  // Final validation
  const valid = isValid(current);
  steps.push(valid ? 'Final validation: valid' : 'Final validation: still invalid');
  diagnostics.push({ name: 'finalValidation', attempted: true, succeeded: valid });

  return ok({
    shape: current,
    report: {
      isValid: valid,
      alreadyValid: false,
      wiresHealed,
      facesHealed,
      solidHealed,
      steps,
      diagnostics,
    },
  });
}

// ---------------------------------------------------------------------------
// General-purpose repair
// ---------------------------------------------------------------------------

/**
 * General-purpose shape repair using ShapeFix_Shape.
 * Fixes orientations, missing curves, and other common issues.
 */
export function fixShape<D extends Dimension>(shape: AnyShape<D>): Result<AnyShape<D>> {
  try {
    const kernel = getKernel();
    const fixed = kernel.fixShape(shape.wrapped);
    return ok(castResultShape<D>(fixed));
  } catch (e) {
    return err(kernelError(BrepErrorCode.FIX_SHAPE_FAILED, 'ShapeFix_Shape failed', e));
  }
}

/**
 * Convert a closed shell into a solid.
 *
 * The shell must be closed (all faces share edges) for the conversion to succeed.
 */
export function solidFromShell(shell: AnyShape): Result<ValidSolid> {
  try {
    const kernel = getKernel();
    const solidShape = kernel.solidFromShell(shell.wrapped);
    const wrapped = castResultShape(solidShape);
    if (!isSolid(wrapped)) {
      disposeResultShape(wrapped);
      return err(
        kernelError(BrepErrorCode.SOLID_FROM_SHELL_FAILED, 'solidFromShell did not produce a solid')
      );
    }
    if (!isValid(wrapped)) {
      disposeResultShape(wrapped);
      return err(
        kernelError(
          BrepErrorCode.SOLID_FROM_SHELL_FAILED,
          'solidFromShell produced an invalid solid'
        )
      );
    }
    return ok(wrapped as ValidSolid);
  } catch (e) {
    return err(
      kernelError(BrepErrorCode.SOLID_FROM_SHELL_FAILED, 'Failed to create solid from shell', e)
    );
  }
}

/**
 * Fix self-intersections in a wire.
 *
 * Uses ShapeFix_Wire to detect and repair self-intersecting edges.
 */
export function fixSelfIntersection(wire: Wire): Result<Wire> {
  try {
    const kernel = getKernel();
    const fixed = kernel.fixSelfIntersection(wire.wrapped);
    const wrapped = castResultShape(fixed);
    if (!isWire(wrapped)) {
      disposeResultShape(wrapped);
      return err(kernelError(BrepErrorCode.FIX_SELF_INTERSECTION_FAILED, 'Result is not a wire'));
    }
    return ok(wrapped);
  } catch (e) {
    return err(
      kernelError(
        BrepErrorCode.FIX_SELF_INTERSECTION_FAILED,
        'Failed to fix wire self-intersection',
        e
      )
    );
  }
}
