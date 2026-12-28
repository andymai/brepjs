/**
 * Functional thread operation — builds a helical screw thread.
 *
 * occt-wasm's `BRepOffsetAPI_MakePipeShell` (the `sweep` path) cannot reliably
 * sweep a profile along a helix, so the thread is built the way the OCCT bottle
 * tutorial does it: by lofting (`BRepOffsetAPI_ThruSections`) through a series of
 * tooth cross-sections rotated around the axis. The result is the helical thread
 * *ridge* — fuse it to a core cylinder for an external thread, or cut it from a
 * bore (with `inward: true`) for an internal thread.
 */

import { getKernel } from '@/kernel/index.js';
import type { Vec3 } from '@/core/types.js';
import type { Dimension, Wire, Shape3D } from '@/core/shapeTypes.js';
import { type Err, type Result, err, isOk } from '@/core/result.js';
import { BrepErrorCode, type BrepError, validationError } from '@/core/errors.js';
import { refuseNonFinite, refuseNonPositive } from '@/core/sizeChecks.js';
import { DisposalScope } from '@/core/disposal.js';
import { line, wire } from '@/topology/primitiveFns.js';
import { loft } from './loftFns.js';

/**
 * For each kernel, the smallest measured number of loft sections that runs out of memory in a Node
 * process with a 4 GB heap (occt-wasm 5.28.0, occt 0.16.0, manifold-3d 3.5.5, brepkit-wasm
 * 4.12.7). The OCCT kernels fill the WebAssembly memory. manifold and brepkit fill the JavaScript
 * heap, which ends the process.
 */
const SECTION_LIMITS: Record<string, { sharp: number; flat: number }> = {
  'occt-wasm': { sharp: 19_000, flat: 14_500 },
  occt: { sharp: 19_500, flat: 14_500 },
  manifold: { sharp: 400_000, flat: 325_000 },
};

/** The numbers of brepkit, which builds the longest threads, for each kernel without its own. */
const DEFAULT_SECTION_LIMITS = { sharp: 500_000, flat: 400_000 };

/** Err when `count` reaches the section limit of the current kernel. */
function refuseTooManySections(
  count: number,
  crest: 'sharp' | 'flat',
  { pitch, height, sectionsPerTurn }: { pitch: number; height: number; sectionsPerTurn: number }
): Err<BrepError> | undefined {
  const { kernelId } = getKernel();
  const limit = (SECTION_LIMITS[kernelId] ?? DEFAULT_SECTION_LIMITS)[crest];
  if (count < limit) return undefined;
  return err(
    validationError(
      BrepErrorCode.THREAD_TOO_MANY_SECTIONS,
      `height ${height} / pitch ${pitch} * sectionsPerTurn ${sectionsPerTurn} gives ${count} sections. With a ${crest} crest on the ${kernelId} kernel, there must be fewer than ${limit}`,
      undefined,
      undefined,
      'Use a larger pitch, a smaller height or fewer sectionsPerTurn. All sizes are in millimeters: if a size is in meters, multiply it by 1000.'
    )
  );
}

/** Configuration for {@link thread}. Units are mm; angles derive from pitch. */
export interface ThreadOptions {
  /** Core radius (external) or nominal hole radius (internal), at the thread root. */
  radius: number;
  /** Axial distance per full turn. */
  pitch: number;
  /** Total thread length along the axis. Turn count = `height / pitch`. */
  height: number;
  /** Radial thread height (crest minus root). Defaults to `0.6 * pitch` (≈ISO 60° V). */
  depth?: number;
  /** Axial half-width of the tooth at the root. Defaults to `0.42 * pitch`. */
  toothHalfWidth?: number;
  /**
   * Axial half-width of a flat crest, giving a trapezoidal tooth instead of a
   * pointed V. `0` (default) is a sharp V (ISO/UN). Use a positive value for a
   * power-screw profile: `≈0.18 * pitch` ≈ Acme/trapezoidal, up near
   * `toothHalfWidth` ≈ square thread. Must be `< toothHalfWidth`.
   */
  crest?: number;
  /** Loft sections per turn — higher is smoother but slower. Defaults to `20`. */
  sectionsPerTurn?: number;
  /** Left-handed thread. Defaults to `false` (right-handed). */
  lefthand?: boolean;
  /** Point the tooth toward the axis (for an internal thread to `cut` from a bore). */
  inward?: boolean;
}

/**
 * Build a helical screw-thread ridge by lofting rotated tooth sections.
 *
 * @param options - {@link ThreadOptions}.
 * @returns `Result` with the thread-ridge solid, or an error with a `THREAD_` code when an option
 *   is out of its range or not finite. The code is `THREAD_TOO_MANY_SECTIONS` when the number
 *   of sections (`height / pitch * sectionsPerTurn`) reaches the limit of the kernel: 19,000 on
 *   occt-wasm, 19,500 on occt, 400,000 on manifold and 500,000 on other kernels. With a flat crest,
 *   the limit is 14,500 on occt-wasm and occt, 325,000 on manifold and 400,000 on other kernels.
 *   Just below a limit, a thread can still run out of memory: the limits are measured in steps, and
 *   other shapes use the same memory.
 *
 * @example External thread (Ø12 rod, 2.5 mm pitch):
 * ```ts
 * const ridge = thread({ radius: 6, pitch: 2.5, height: 7.5 });
 * const rod = fuse(cylinder(6.15, 7.5), unwrap(ridge));
 * ```
 * @example Internal thread (tapped Ø6 hole):
 * ```ts
 * const ridge = thread({ radius: 3, pitch: 1, height: 6, inward: true });
 * const nut = cut(boredBlock, unwrap(ridge));
 * ```
 */
export function thread(options: ThreadOptions): Result<Shape3D> {
  const {
    radius,
    pitch,
    height,
    depth = 0.6 * pitch,
    toothHalfWidth = 0.42 * pitch,
    crest = 0,
    sectionsPerTurn = 20,
    lefthand = false,
    inward = false,
  } = options;

  const sizeErr =
    refuseNonPositive(radius, 'THREAD_INVALID_RADIUS', 'radius') ??
    refuseNonPositive(pitch, 'THREAD_INVALID_PITCH', 'pitch') ??
    refuseNonPositive(height, 'THREAD_INVALID_HEIGHT', 'height') ??
    refuseNonPositive(depth, 'THREAD_INVALID_DEPTH', 'depth') ??
    refuseNonFinite(toothHalfWidth, 'THREAD_INVALID_TOOTH_WIDTH', 'toothHalfWidth');
  if (sizeErr) return sizeErr;
  if (!(crest >= 0 && crest < toothHalfWidth)) {
    return err(validationError('THREAD_INVALID_CREST', 'crest must be >= 0 and < toothHalfWidth'));
  }
  if (sectionsPerTurn < 3) {
    return err(validationError('THREAD_TOO_FEW_SECTIONS', 'sectionsPerTurn must be >= 3'));
  }
  const countErr = refuseNonFinite(sectionsPerTurn, 'THREAD_INVALID_SECTIONS', 'sectionsPerTurn');
  if (countErr) return countErr;

  const turns = height / pitch;
  const nSec = Math.max(2, Math.round(turns * sectionsPerTurn));
  const crestType = crest > 0 ? 'flat' : 'sharp';
  const tooMany = refuseTooManySections(nSec, crestType, { pitch, height, sectionsPerTurn });
  if (tooMany) return tooMany;
  const sign = lefthand ? -1 : 1;
  const apexU = inward ? -depth : depth; // tooth tip: outward (external) or inward (internal)
  const baseU = inward ? 0.3 : -0.3; // root: slightly into the mating solid for a clean boolean
  const a = toothHalfWidth;

  // The per-section edges and wires are intermediate WASM handles consumed by
  // loft — register them in a scope so they're freed on every exit path (the
  // lofted ridge is a fresh shape and survives). See docs/memory-management.md.
  using scope = new DisposalScope();
  const sections: Wire<Dimension>[] = [];
  for (let i = 0; i <= nSec; i++) {
    const th = (sign * i * 2 * Math.PI) / sectionsPerTurn;
    const z = (pitch * Math.abs(th)) / (2 * Math.PI);
    const cx = radius * Math.cos(th);
    const cy = radius * Math.sin(th);
    const rx = Math.cos(th);
    const ry = Math.sin(th);
    const pt = (u: number, v: number): Vec3 => [cx + u * rx, cy + u * ry, z + v];

    // A pointed V (crest=0) closes through a single apex; a flat crest (crest>0)
    // gives a trapezoidal power-screw tooth (Acme/square). Either way the wire is
    // geometrically closed — pass it straight to loft (ThruSections closes it; no
    // B-rep closed-wire proof needed).
    const profile =
      crest > 0
        ? [pt(baseU, -a), pt(apexU, -crest), pt(apexU, crest), pt(baseU, a)]
        : [pt(baseU, -a), pt(apexU, 0), pt(baseU, a)];
    const edges = profile.map((p, k) =>
      scope.register(line(p, profile[(k + 1) % profile.length] as Vec3))
    );
    const w = wire(edges);
    if (!isOk(w)) return w;
    sections.push(scope.register(w.value));
  }

  return loft(sections, { ruled: true });
}
