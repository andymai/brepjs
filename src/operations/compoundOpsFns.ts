/**
 * Compound operations — high-level CAD features built from primitives + booleans.
 *
 * drill(), pocket(), boss(), mirrorJoin(), rectangularPattern()
 */

import type { Vec3 } from '@/core/types.js';
import type { Result } from '@/core/result.js';
import { ok, err, isErr } from '@/core/result.js';
import type { ClosedWire, Face, PlanarWire, Shape3D, Wire } from '@/core/shapeTypes.js';
import type { OrientedFace, PlanarFace } from '@/core/validityTypes.js';
import { validationError, queryError, BrepErrorCode } from '@/core/errors.js';
import { refuseNonFinite, refuseNonFiniteVec, refuseNonPositive } from '@/core/sizeChecks.js';
import { vecScale, vecNormalize, vecIsZero, vecCross, vecLength } from '@/core/vecOps.js';
import type {
  Shapeable,
  FinderFn,
  DrawingLike,
  DrillOptions,
  PocketOptions,
  BossOptions,
  MirrorJoinOptions,
  RectangularPatternOptions,
} from '@/topology/apiTypes.js';
import { resolve } from '@/topology/apiTypes.js';
import { clone, getBounds, getFaces, translate, mirror } from '@/topology/shapeFns.js';
import { applyMatrix } from '@/topology/transformFns.js';
import { fuse, cut, fuseAll } from '@/topology/booleanFns.js';
import { DisposalScope } from '@/core/disposal.js';
import { extrude } from './extrudeFns.js';
import { refuseCount, refuseNonFiniteStep } from './patternFns.js';
import { faceFinder } from '@/query/finderFns.js';
import { normalAt, faceCenter } from '@/topology/faceFns.js';
import { makeFace as _makeFace, makeCylinder as _makeCylinder } from '@/topology/shapeHelpers.js';
import { firstOrThrow, getAtOrThrow } from '@/utils/arrayAccess.js';
import { wasmIndex } from '@/utils/vec3.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Resolve a face selection: Face, FinderFn, or default (top Z-facing face). */
function resolveTargetFace(
  shape: Shape3D,
  faceSpec: Face | FinderFn<Face> | undefined
): Result<Face> {
  if (faceSpec === undefined) {
    // Default: top face — face whose center has the highest Z
    const faces = getFaces(shape);
    if (faces.length === 0) {
      return err(
        validationError(BrepErrorCode.COMPOUND_NO_FACES, 'compoundOps: shape has no faces')
      );
    }
    let best = firstOrThrow(faces);
    let bestZ = faceCenter(best)[2];
    for (let i = 1; i < faces.length; i++) {
      const f = getAtOrThrow(faces, i);
      const z = faceCenter(f)[2];
      if (z > bestZ) {
        best = f;
        bestZ = z;
      }
    }
    return ok(best);
  }
  if (typeof faceSpec === 'function') {
    const finder = faceSpec(faceFinder());
    const found = finder.findAll(shape);
    if (found.length === 0) {
      return err(
        queryError(
          BrepErrorCode.COMPOUND_FACE_NOT_FOUND,
          'compoundOps: face finder matched no faces'
        )
      );
    }
    return ok(wasmIndex(found, 0));
  }
  return ok(faceSpec);
}

type ProfileFace = OrientedFace & PlanarFace;

/**
 * Build the profile's face in the XY plane. A Drawing's sketch is released once
 * its face exists; a caller's Wire is expected to be closed and planar.
 */
function profileFace(profile: DrawingLike | Wire): Result<ProfileFace> {
  if ('sketchOnPlane' in profile && typeof profile.sketchOnPlane === 'function') {
    const sketch = profile.sketchOnPlane('XY');
    try {
      // A sketched drawing is a closed planar face by construction.
      return ok(sketch.face() as ProfileFace);
    } catch (e) {
      return err(
        validationError(
          'COMPOUND_PROFILE_INVALID',
          `compoundOps: the profile does not make a single face: ${e instanceof Error ? e.message : String(e)}`
        )
      );
    } finally {
      sketch.delete?.();
    }
  }
  return _makeFace(profile as ClosedWire & PlanarWire);
}

/**
 * Move a face drawn in XY onto a target face: its origin to `center`, its Z axis
 * to `normal`. Faces parallel to XY keep the world X and Y axes; on any other
 * face local Y runs up the face (world +Z projected onto it) and local X is
 * Y x normal, which points right when the face is seen from outside.
 */
function placeOnFace(face: ProfileFace, normal: Vec3, center: Vec3): Result<ProfileFace> {
  const [nx, ny, nz] = normal;
  if (Math.abs(nz) > 1 - 1e-9) return ok(translate(face, center));
  const yDir = vecNormalize([-nx * nz, -ny * nz, 1 - nz * nz]);
  const xDir = vecCross(yDir, normal);
  return applyMatrix(face, {
    linear: [xDir[0], yDir[0], nx, xDir[1], yDir[1], ny, xDir[2], yDir[2], nz],
    translation: center,
  });
}

/** Extrude the profile, placed on the target face, by `distance` along the face normal. */
function profileTool(
  shape: Shape3D,
  faceSpec: Face | FinderFn<Face> | undefined,
  profile: DrawingLike | Wire,
  distance: number
): Result<Shape3D> {
  const targetResult = resolveTargetFace(shape, faceSpec);
  if (isErr(targetResult)) return targetResult;
  const normal = vecNormalize(normalAt(targetResult.value));
  const center = faceCenter(targetResult.value);

  // The flat face and its placed copy are intermediates of the extrusion.
  using scope = new DisposalScope();
  const flat = profileFace(profile);
  if (isErr(flat)) return flat;
  scope.register(flat.value);
  const placed = placeOnFace(flat.value, normal, center);
  if (isErr(placed)) return placed;
  scope.register(placed.value);
  return extrude(placed.value, vecScale(normal, distance));
}

// ---------------------------------------------------------------------------
// drill — create hole(s) by cutting a cylinder
// ---------------------------------------------------------------------------

/**
 * Drill a hole through a 3D shape.
 *
 * Creates a cylinder at the specified position and cuts it from the shape.
 * If no depth is given, cuts all the way through (computed from bounding box).
 * A depth of Infinity cuts from `at` to the end of the shape.
 *
 * @returns Err `DRILL_INVALID_RADIUS` when the radius is not positive and
 *   finite, `DRILL_INVALID_DEPTH` when the depth is NaN or -Infinity,
 *   `DRILL_INVALID_AXIS` when a value of `at` or the length of `axis` is not finite.
 */
export function drill<T extends Shape3D>(shape: Shapeable<T>, options: DrillOptions): Result<T> {
  const s = resolve(shape);
  const { at, radius, axis: rawAxis } = options;
  const axis = rawAxis ?? [0, 0, 1];

  const sizeErr = refuseNonPositive(radius, 'DRILL_INVALID_RADIUS', 'Drill radius');
  if (sizeErr) return sizeErr;
  if (Number.isNaN(options.depth) || options.depth === -Infinity) {
    const message = `Drill depth cannot be NaN or -Infinity, got ${options.depth}`;
    return err(validationError(BrepErrorCode.DRILL_INVALID_DEPTH, message));
  }
  if (vecIsZero(axis)) {
    return err(validationError('DRILL_ZERO_AXIS', 'Drill axis cannot be zero'));
  }
  const axisErr =
    refuseNonFinite(vecLength(axis), BrepErrorCode.DRILL_INVALID_AXIS, 'Drill axis length') ??
    refuseNonFiniteVec(at, BrepErrorCode.DRILL_INVALID_AXIS, 'Drill position');
  if (axisErr) return axisErr;

  const dir = vecNormalize(axis);

  // Resolve position — Vec2 projects onto axis origin
  const pos: Vec3 = at.length === 2 ? [at[0], at[1], 0] : [at[0], at[1], at[2]];

  // Compute depth and starting position
  let tool: Shape3D;
  if (options.depth !== undefined && options.depth !== Infinity) {
    // Explicit depth: cylinder starts at pos, extends along dir
    tool = _makeCylinder(radius, options.depth, pos, dir);
  } else {
    // Through-all: project bounding box onto drill axis to find exact extent,
    // then add a small overshoot. This avoids creating an oversized tool that
    // confuses the mesh boolean's inside/outside classification.
    const b = getBounds(s);
    const corners: Vec3[] = [
      [b.xMin, b.yMin, b.zMin],
      [b.xMax, b.yMin, b.zMin],
      [b.xMin, b.yMax, b.zMin],
      [b.xMax, b.yMax, b.zMin],
      [b.xMin, b.yMin, b.zMax],
      [b.xMax, b.yMin, b.zMax],
      [b.xMin, b.yMax, b.zMax],
      [b.xMax, b.yMax, b.zMax],
    ];
    // Project each corner onto the drill axis relative to pos
    let tMin = Infinity;
    let tMax = -Infinity;
    for (const c of corners) {
      const t = (c[0] - pos[0]) * dir[0] + (c[1] - pos[1]) * dir[1] + (c[2] - pos[2]) * dir[2];
      if (t < tMin) tMin = t;
      if (t > tMax) tMax = t;
    }
    const overshoot = 1;
    tMin -= overshoot;
    tMax += overshoot;
    if (options.depth === Infinity) {
      // Start at pos. A shape that is behind pos leaves nothing to cut, so keep the tool small.
      tMin = 0;
      tMax = Math.max(tMax, overshoot);
    }
    const depth = tMax - tMin;
    const startPos: Vec3 = [pos[0] + dir[0] * tMin, pos[1] + dir[1] * tMin, pos[2] + dir[2] * tMin];
    tool = _makeCylinder(radius, depth, startPos, dir);
  }

  try {
    return cut(s, tool, { unsafe: true }) as Result<T>;
  } finally {
    // cut is immutable and does not consume the tool — dispose it.
    tool[Symbol.dispose]();
  }
}

// ---------------------------------------------------------------------------
// pocket — cut a 2D profile into a face
// ---------------------------------------------------------------------------

/**
 * Cut a pocket (2D profile extruded inward) into a shape.
 *
 * The profile (Drawing or Wire) is positioned on the target face and extruded
 * inward by the specified depth, then subtracted from the shape.
 *
 * @returns Err `POCKET_INVALID_DEPTH` when the depth is not positive and finite.
 */
export function pocket<T extends Shape3D>(shape: Shapeable<T>, options: PocketOptions): Result<T> {
  const s = resolve(shape);
  const { profile, depth } = options;

  const sizeErr = refuseNonPositive(depth, 'POCKET_INVALID_DEPTH', 'Pocket depth');
  if (sizeErr) return sizeErr;

  const toolResult = profileTool(s, options.face, profile, -depth);
  if (isErr(toolResult)) return toolResult;
  // cut is immutable and does not consume the tool.
  using tool = toolResult.value;
  return cut(s, tool, { unsafe: true }) as Result<T>;
}

// ---------------------------------------------------------------------------
// boss — extrude a 2D profile onto a face
// ---------------------------------------------------------------------------

/**
 * Add a boss (2D profile extruded outward) onto a shape.
 *
 * The profile (Drawing or Wire) is positioned on the target face and extruded
 * outward by the specified height, then fused with the shape.
 *
 * @returns Err `BOSS_INVALID_HEIGHT` when the height is not positive and finite.
 */
export function boss<T extends Shape3D>(shape: Shapeable<T>, options: BossOptions): Result<T> {
  const s = resolve(shape);
  const { profile, height } = options;

  const sizeErr = refuseNonPositive(height, 'BOSS_INVALID_HEIGHT', 'Boss height');
  if (sizeErr) return sizeErr;

  const toolResult = profileTool(s, options.face, profile, height);
  if (isErr(toolResult)) return toolResult;
  // fuse is immutable and does not consume the tool.
  using tool = toolResult.value;
  return fuse(s, tool, { unsafe: true }) as Result<T>;
}

// ---------------------------------------------------------------------------
// mirrorJoin — mirror and fuse in one step
// ---------------------------------------------------------------------------

/**
 * Mirror a shape and fuse it with the original.
 *
 * Common pattern: model half a part, then mirror-join for symmetry.
 */
export function mirrorJoin<T extends Shape3D>(
  shape: Shapeable<T>,
  options?: MirrorJoinOptions
): Result<T> {
  const s = resolve(shape);
  const normal = options?.normal ?? [1, 0, 0];
  const planeOrigin = options?.at;

  if (vecIsZero(normal)) {
    return err(validationError('MIRROR_ZERO_NORMAL', 'Mirror plane normal cannot be zero'));
  }

  using mirrored = mirror(s, normal, planeOrigin);
  return fuse(s, mirrored, { unsafe: true }) as Result<T>;
}

// ---------------------------------------------------------------------------
// rectangularPattern — 2D array of copies fused together
// ---------------------------------------------------------------------------

/**
 * Create a rectangular (2D grid) pattern of a shape.
 *
 * Replicates the shape along two directions with specified counts and spacings,
 * then fuses all copies into a single shape.
 *
 * @returns Err `PATTERN_INVALID_COUNT`, `PATTERN_INVALID_DIRECTION` or
 *   `PATTERN_INVALID_SPACING` when a value is not finite.
 */
export function rectangularPattern<T extends Shape3D>(
  shape: Shapeable<T>,
  options: RectangularPatternOptions
): Result<T> {
  const s = resolve(shape);
  const { xDir, xCount, xSpacing, yDir, yCount, ySpacing } = options;

  const countErr = refuseCount(xCount, 'Pattern X') ?? refuseCount(yCount, 'Pattern Y');
  if (countErr) return countErr;
  if (vecIsZero(xDir)) {
    return err(validationError('PATTERN_ZERO_DIRECTION', 'X direction cannot be zero'));
  }
  if (vecIsZero(yDir)) {
    return err(validationError('PATTERN_ZERO_DIRECTION', 'Y direction cannot be zero'));
  }

  if (xCount === 1 && yCount === 1) return clone(s);
  const stepErr =
    refuseNonFiniteStep(xDir, xSpacing, 'Pattern X') ??
    refuseNonFiniteStep(yDir, ySpacing, 'Pattern Y');
  if (stepErr) return stepErr;

  const xNorm = vecNormalize(xDir);
  const yNorm = vecNormalize(yDir);

  // Collect all copies first, then batch-fuse with native N-way boolean.
  // This replaces sequential fuse() (N-1 pairwise operations on growing shapes)
  // with a single BRepAlgoAPI_BuilderAlgo call.
  const copies: Shape3D[] = [s];
  const owned: Shape3D[] = []; // the translated copies we allocate (not the caller's `s`)
  for (let xi = 0; xi < xCount; xi++) {
    for (let yi = 0; yi < yCount; yi++) {
      if (xi === 0 && yi === 0) continue; // skip original
      const offset: Vec3 = [
        xNorm[0] * xSpacing * xi + yNorm[0] * ySpacing * yi,
        xNorm[1] * xSpacing * xi + yNorm[1] * ySpacing * yi,
        xNorm[2] * xSpacing * xi + yNorm[2] * ySpacing * yi,
      ];
      const c = translate(s, offset);
      copies.push(c);
      owned.push(c);
    }
  }

  try {
    return fuseAll(copies, { unsafe: true }) as Result<T>;
  } finally {
    // fuseAll is immutable and does not consume its inputs — dispose the copies
    // we created (never `s`, which the caller owns).
    for (const c of owned) c[Symbol.dispose]();
  }
}
