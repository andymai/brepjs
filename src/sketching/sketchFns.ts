/**
 * Standalone functions for Sketch and CompoundSketch operations.
 *
 * These functions hold the canonical implementations; the matching class
 * methods (`Sketch.extrude`, `CompoundSketch.face`, etc.) delegate here.
 */

import type { Plane } from '@/core/planeTypes.js';
import { createPlane } from '@/core/planeOps.js';
import {
  addHolesInFace,
  assembleWire,
  makeCompound,
  makeFace,
  makeLine,
  makeNewFaceWithinFace,
  makeSolid,
} from '@/topology/shapeHelpers.js';
import { type Result, err, unwrap } from '@/core/result.js';
import { copyShape } from '@/topology/cast.js';
import { cutAll } from '@/topology/booleanFns.js';
import { openWireError } from '@/topology/surfaceBuilders.js';
import { toVec3, type Vec3, type PointInput } from '@/core/types.js';
import { vecScale, vecNormalize, vecCross, vecDistance, vecLength, vecSub } from '@/core/vecOps.js';
import { DisposalScope } from '@/core/disposal.js';
import { extrude, revolve } from '@/operations/extrudeFns.js';
import { sweep, complexExtrude, twistExtrude } from '@/operations/sweepFns.js';
import { firstOrThrow, getAtOrThrow } from '@/utils/arrayAccess.js';
import { BrepErrorCode, bug } from '@/core/errors.js';
import { refuseNonFinite, refuseNonFiniteAxis } from '@/core/sizeChecks.js';
import type { ExtrusionProfile, SweepOptions } from '@/operations/extrudeUtils.js';
import { loft } from '@/operations/loftFns.js';
import type { LoftOptions } from '@/operations/loftFns.js';
import type {
  ClosedWire,
  Face,
  OrientedFace,
  Shape3D,
  Shell,
  Wire,
  PlanarWire,
} from '@/core/shapeTypes.js';
import { createFace, createWire } from '@/core/shapeTypes.js';
import type { PlanarFace } from '@/core/validityTypes.js';
import type { SketchData } from '@/2d/blueprints/lib.js';
import { getEdges } from '@/topology/topologyQueryFns.js';
import {
  curveEndPoint,
  curvePointAt,
  curveStartPoint,
  curveTangentAt,
} from '@/topology/curveFns.js';
import Sketch, { type SketchInterface } from './sketch.js';
import CompoundSketch from './compoundSketch.js';

// ---------------------------------------------------------------------------
// SketchData wrappers
// ---------------------------------------------------------------------------

/** Wrap SketchData into a Sketch instance. */
export function wrapSketchData(data: SketchData): Sketch {
  const opts: { defaultOrigin?: PointInput; defaultDirection?: PointInput } = {};
  if (data.defaultOrigin) opts.defaultOrigin = data.defaultOrigin;
  if (data.defaultDirection) opts.defaultDirection = data.defaultDirection;
  // SketchData.wire is produced by Drawing.sketchOnPlane on a closed planar profile.
  const sketch = new Sketch(data.wire as ClosedWire & PlanarWire, opts);
  if (data.baseFace) sketch.baseFace = data.baseFace;
  return sketch;
}

/** Wrap an array of SketchData into a CompoundSketch. */
export function wrapSketchDataArray(dataArr: SketchData[]): CompoundSketch {
  return new CompoundSketch(dataArr.map(wrapSketchData));
}

/**
 * Collapse a sketch-like (the `SketchInterface | Sketches` union that
 * `Drawing.sketchOnPlane` can return) to a single {@link Sketch} for use as a
 * loft or sweep section. A single-wire profile passes through; a multi-piece
 * profile keeps its first wire and disposes the rest, since loft/sweep sections
 * are single wires.
 */
export function asSketch(sketchLike: SketchInterface): Sketch {
  const [first, ...rest] = profilePieces(sketchLike);
  for (const extra of rest) extra.delete();
  return first;
}

/** The pieces of a loft or sweep section. The section is the first one. */
function profilePieces(sketchLike: SketchInterface): [Sketch, ...Array<Sketch | CompoundSketch>] {
  if (sketchLike instanceof Sketch) return [sketchLike];
  const pieces = (sketchLike as { sketches?: unknown }).sketches;
  if (Array.isArray(pieces)) {
    const [first, ...rest] = pieces as Array<Sketch | CompoundSketch>;
    if (first instanceof Sketch) return [first, ...rest];
  }
  bug('asSketch', 'Expected a single-wire profile to loft or sweep.');
}

// ---------------------------------------------------------------------------
// Sketch operations (canonical implementations)
// ---------------------------------------------------------------------------

/** Throw `WIRE_NOT_CLOSED` when an outline is open, before an operation consumes a sketch. */
export function requireClosed(sketches: ReadonlyArray<Sketch | CompoundSketch>): void {
  const outlines = sketches.flatMap((s) => (s instanceof Sketch ? [s] : s.sketches));
  const openWire = openWireError(outlines.map((s) => s.wire));
  if (openWire) unwrap(err(openWire));
}

/** A point this close to the axis of a revolution lies on it. */
const ON_AXIS = 1e-7;

/**
 * The highest degree of a kernel curve is 25, so a curve that only touches the axis is away from it
 * at one of these parameters or more.
 */
const AXIS_SAMPLES = Array.from({ length: 32 }, (_, i) => (i + 1) / 33);

function revolutionAxisOf(
  sketch: Sketch | CompoundSketch,
  revolutionAxis?: PointInput,
  origin?: PointInput
): { center: Vec3; dir: Vec3 } {
  const { defaultOrigin } = sketch instanceof Sketch ? sketch : sketch.outerSketch;
  const center = origin ? toVec3(origin) : defaultOrigin;
  const dir: Vec3 = revolutionAxis ? toVec3(revolutionAxis) : [0, 0, 1];
  const refusal = refuseNonFiniteAxis(center, dir);
  if (refusal) unwrap(refusal);
  return { center, dir };
}

/** Says if the outline has two ends that both lie on the axis, but not the whole outline. */
function meetsAxisAtEnds(wire: Wire, center: Vec3, dir: Vec3): boolean {
  const unit = vecNormalize(dir);
  const isOnAxis = (p: Vec3): boolean => vecLength(vecCross(vecSub(p, center), unit)) <= ON_AXIS;
  const [start, end] = [curveStartPoint(wire), curveEndPoint(wire)];
  if (!isOnAxis(start) || !isOnAxis(end) || vecDistance(start, end) <= ON_AXIS) return false;
  return !getEdges(wire).every((edge) =>
    AXIS_SAMPLES.every((t) => isOnAxis(curvePointAt(edge, t)))
  );
}

/**
 * Throw `WIRE_NOT_CLOSED` for an outline that a revolution does not close. An open outline with
 * both ends on the axis is the usual half section of a turned part.
 */
export function requireRevolvable(
  sketches: ReadonlyArray<Sketch | CompoundSketch>,
  revolutionAxis?: PointInput,
  origin?: PointInput
): void {
  using scope = new DisposalScope();
  for (const sketch of sketches) {
    const { center, dir } = revolutionAxisOf(sketch, revolutionAxis, origin);
    const outlines = sketch instanceof Sketch ? [sketch] : sketch.sketches;
    requireClosed(outlines.map((s) => closedAlongAxis(s, center, dir, scope)));
  }
}

/**
 * The sketch, or a copy that a line along the axis closes when the outline is open and both of its
 * ends lie on the axis. `scope` owns the copy.
 */
function closedAlongAxis(sketch: Sketch, center: Vec3, dir: Vec3, scope: DisposalScope): Sketch {
  if (!openWireError([sketch.wire]) || !meetsAxisAtEnds(sketch.wire, center, dir)) return sketch;
  using line = makeLine(curveEndPoint(sketch.wire), curveStartPoint(sketch.wire));
  const closedWire = unwrap(assembleWire([sketch.wire, line])) as ClosedWire & PlanarWire;
  const { defaultOrigin, defaultDirection, baseFace } = sketch;
  const closed = scope.register(new Sketch(closedWire, { defaultOrigin, defaultDirection }));
  // The kernel leaves out the edges that do not connect, such as a second part of the outline.
  if (getEdges(closedWire).length !== getEdges(sketch.wire).length + 1) return sketch;
  if (baseFace) closed.baseFace = baseFace;
  return closed;
}

/** Build a face from a sketch's closed planar wire. */
export function sketchFace(sketch: Sketch): OrientedFace & PlanarFace {
  let face: Face;
  if (!sketch.baseFace) {
    face = unwrap(makeFace(sketch.wire));
  } else {
    requireClosed([sketch]);
    face = makeNewFaceWithinFace(sketch.baseFace, sketch.wire);
  }
  return face as OrientedFace & PlanarFace;
}

/** Return an independent clone of the sketch's wire. */
export function sketchWires(sketch: Sketch): Wire {
  return createWire(unwrap(copyShape(sketch.wire.wrapped)));
}

/**
 * Revolve a sketch around an axis to produce a solid of revolution.
 *
 * Accepts anything `Drawing.sketchOnPlane` returns: a profile with holes or
 * several profiles revolves each one and returns them as a compound.
 *
 * @remarks Consumes the sketch — calling twice throws on the second call.
 */
export function sketchRevolve(
  sketch: SketchInterface,
  revolutionAxis?: PointInput,
  config: { origin?: PointInput } = {}
): Shape3D {
  if (!(sketch instanceof Sketch)) {
    const solid = sketch.revolve(revolutionAxis, config);
    // CompoundSketch leaves its wires to the caller; Sketches consumes its own profiles.
    if (sketch instanceof CompoundSketch) sketch.delete();
    return solid;
  }
  using scope = new DisposalScope();
  const { center, dir } = revolutionAxisOf(sketch, revolutionAxis, config.origin);
  using face = unwrap(makeFace(closedAlongAxis(sketch, center, dir, scope).wire));
  const solid = unwrap(revolve(face, center, dir));
  sketch.delete();
  return solid;
}

/**
 * Throw for a distance or a twist angle that is not finite. The extrusion functions cannot report
 * these: the scaled vector turns Infinity into NaN, and a NaN angle is falsy, so it reads as no twist.
 */
function assertFiniteExtrusion(distance: number, twistAngle: number | undefined): void {
  const refusal =
    refuseNonFinite(distance, BrepErrorCode.EXTRUDE_INVALID_VECTOR, 'The extrusion distance') ??
    refuseNonFinite(twistAngle ?? 0, BrepErrorCode.TWIST_INVALID_ANGLE, 'Twist angle');
  if (refusal) unwrap(refusal);
}

/**
 * Extrude a sketch to a given distance.
 *
 * Supports profile (taper) extrusion via `extrusionProfile`, twist extrusion
 * via `twistAngle`, and direction/origin overrides. Accepts anything
 * `Drawing.sketchOnPlane` returns: a profile with holes or several profiles
 * extrudes each one and returns them as a compound.
 *
 * @remarks Consumes the sketch — calling twice throws on the second call.
 */
export function sketchExtrude(
  sketch: SketchInterface,
  extrusionDistance: number,
  config: {
    extrusionDirection?: PointInput;
    extrusionProfile?: ExtrusionProfile;
    twistAngle?: number;
    origin?: PointInput;
  } = {}
): Shape3D {
  if (!(sketch instanceof Sketch)) {
    const solid = sketch.extrude(extrusionDistance, config);
    // CompoundSketch leaves its wires to the caller; Sketches consumes its own profiles.
    if (sketch instanceof CompoundSketch) sketch.delete();
    return solid;
  }
  const { extrusionDirection, extrusionProfile, twistAngle, origin } = config;
  assertFiniteExtrusion(extrusionDistance, twistAngle);
  const direction: Vec3 = extrusionDirection ? toVec3(extrusionDirection) : sketch.defaultDirection;
  const extrusionVec = vecScale(vecNormalize(direction), extrusionDistance);
  const originVec: Vec3 = origin ? toVec3(origin) : sketch.defaultOrigin;

  if (extrusionProfile && !twistAngle) {
    const solid = unwrap(
      complexExtrude(sketch.wire, [...originVec], [...extrusionVec], extrusionProfile)
    );
    sketch.delete();
    return solid;
  }

  if (twistAngle) {
    const solid = unwrap(
      twistExtrude(sketch.wire, twistAngle, [...originVec], [...extrusionVec], extrusionProfile)
    );
    sketch.delete();
    return solid;
  }

  using face = unwrap(makeFace(sketch.wire));
  const solid = unwrap(extrude(face, [...extrusionVec]));
  sketch.delete();
  return solid;
}

/**
 * Sweep a profile sketch (built by `sketchOnPlane`) along this sketch's wire path.
 *
 * @remarks Consumes both this sketch and the one returned by `sketchOnPlane` —
 * calling either twice throws on the second call.
 */
export function sketchSweep(
  sketch: Sketch,
  sketchOnPlane: (plane: Plane, origin: Vec3) => SketchInterface,
  sweepConfig: SweepOptions = {}
): Shape3D {
  const startPoint = curveStartPoint(sketch.wire);
  const tangent = curveTangentAt(sketch.wire, 1e-9);
  const normal = vecNormalize(vecScale(tangent, -1));
  const defaultDir: Vec3 = sketch.defaultDirection;
  const xDir = vecScale(vecCross(normal, defaultDir), -1);

  // The callback may return a Sketches (plural) when the Drawing used a 2D
  // boolean that split the profile into multiple pieces; asSketch extracts the
  // first wire and disposes the rest to prevent WASM leaks.
  const profile = asSketch(
    sketchOnPlane(createPlane([...startPoint], [...xDir], [...normal]), [...startPoint])
  );

  const config: SweepOptions = {
    forceProfileSpineOthogonality: true,
    ...sweepConfig,
  };
  if (sketch.baseFace) {
    config.support = sketch.baseFace.wrapped;
  }
  try {
    const shape = unwrap(sweep(profile.wire, sketch.wire, config));
    sketch.delete();
    return shape;
  } finally {
    // The profile is consumed too (see remarks), and sweep leaves it alive.
    profile.delete();
  }
}

/**
 * Loft between this sketch and one or more other sketches.
 *
 * @remarks Consumes all input sketches — calling twice throws on the second call.
 */
export function sketchLoft(
  sketch: Sketch,
  otherSketches: SketchInterface | SketchInterface[],
  loftConfig: LoftOptions = {},
  returnShell = false
): Shape3D {
  const others = Array.isArray(otherSketches) ? otherSketches : [otherSketches];
  const sections = [[sketch] as const, ...others.map(profilePieces)];
  const sketchArray = sections.map(([first]) => first);
  if (!returnShell) {
    // The holes of a compound sketch belong to its section. The later pieces of a batch do not.
    requireClosed([...sketchArray, ...others.filter((other) => other instanceof CompoundSketch)]);
  }
  const shape = unwrap(
    loft(
      sketchArray.map((s) => s.wire),
      loftConfig,
      returnShell
    )
  );

  for (const piece of sections.flat()) piece.delete();
  return shape;
}

// ---------------------------------------------------------------------------
// CompoundSketch operations (canonical implementations)
// ---------------------------------------------------------------------------

/**
 * Build a holed twist/profile-extruded solid by extruding the outer boundary
 * and each hole wire as independent solids, then boolean-subtracting the holes.
 *
 * A single-wire twist/profile sweep already yields a valid, consistently-
 * oriented solid. The previous approach assembled the per-wire lateral *shells*
 * plus shared caps into one solid, which produced an inconsistently-oriented
 * (invalid) result whose signed volume even flipped sign between occt-wasm
 * versions — the cause of the #1366 twist/profile compound-extrude failure
 * under occt-wasm 3.3.0. Subtracting valid solids is robust to kernel
 * orientation conventions.
 */
const holedSweptSolid = (
  sketches: Sketch[],
  solidGenerator: (sketch: Sketch) => Result<Shape3D>
): Shape3D => {
  const outer = unwrap(solidGenerator(firstOrThrow(sketches)));
  const holes = sketches.slice(1).map((s) => unwrap(solidGenerator(s)));
  if (holes.length === 0) return outer;
  try {
    return unwrap(cutAll(outer, holes, { unsafe: true }));
  } finally {
    // cutAll is immutable and doesn't consume its inputs, so the per-wire
    // intermediates must be disposed or each hole leaks a WASM solid per call.
    outer.delete();
    for (const h of holes) h.delete();
  }
};

/** Build a face from a compound sketch (outer boundary with holes). */
export function compoundSketchFace(sketch: CompoundSketch): OrientedFace & PlanarFace {
  requireClosed([sketch]);
  const baseFace = sketch.outerSketch.face();
  const newFace = addHolesInFace(
    baseFace,
    sketch.innerSketches.map((s) => s.wire)
  );
  // addHolesInFace returns a fresh face sharing baseFace's TShape — release the
  // orphaned base (its slot would otherwise leak on arena kernels).
  baseFace[Symbol.dispose]();
  return newFace;
}

/** Return all wires (outer + holes) combined into a compound shape. */
export function compoundSketchWires(sketch: CompoundSketch) {
  const wires = sketch.sketches.map((s) => s.wire);
  return makeCompound(wires);
}

/**
 * Extrude a compound sketch (outer + holes) along the default or given direction.
 *
 * Supports twist and profile extrusions. For twist/profile modes each
 * sub-sketch is extruded as a shell, then capped into a solid.
 */
export function compoundSketchExtrude(
  sketch: CompoundSketch,
  extrusionDistance: number,
  {
    extrusionDirection,
    extrusionProfile,
    twistAngle,
    origin,
  }: {
    extrusionDirection?: PointInput;
    extrusionProfile?: ExtrusionProfile;
    twistAngle?: number;
    origin?: PointInput;
  } = {}
): Shape3D {
  assertFiniteExtrusion(extrusionDistance, twistAngle);
  const rawVec: Vec3 = extrusionDirection
    ? toVec3(extrusionDirection)
    : sketch.outerSketch.defaultDirection;
  const normVec = vecNormalize(rawVec);
  const extrusionVec = vecScale(normVec, extrusionDistance);

  if (extrusionProfile && !twistAngle) {
    return holedSweptSolid(sketch.sketches, (s: Sketch) =>
      complexExtrude(
        s.wire,
        origin ? toVec3(origin) : sketch.outerSketch.defaultOrigin,
        extrusionVec,
        extrusionProfile
      )
    );
  }
  if (twistAngle) {
    return holedSweptSolid(sketch.sketches, (s: Sketch) =>
      twistExtrude(
        s.wire,
        twistAngle,
        origin ? toVec3(origin) : sketch.outerSketch.defaultOrigin,
        extrusionVec,
        extrusionProfile
      )
    );
  }
  using face = compoundSketchFace(sketch);
  return unwrap(extrude(face, extrusionVec));
}

/** Revolve a compound sketch (outer + holes) around an axis. */
export function compoundSketchRevolve(
  sketch: CompoundSketch,
  revolutionAxis?: PointInput,
  { origin }: { origin?: PointInput } = {}
): Shape3D {
  using scope = new DisposalScope();
  const { center, dir } = revolutionAxisOf(sketch, revolutionAxis, origin);
  const outlines = sketch.sketches.map((s) => closedAlongAxis(s, center, dir, scope));
  using face = compoundSketchFace(new CompoundSketch(outlines));
  return unwrap(revolve(face, center, dir));
}

/** Loft between two compound sketches with matching sub-sketch counts. */
export function compoundSketchLoft(
  sketch: CompoundSketch,
  other: CompoundSketch,
  loftConfig: LoftOptions = {}
): Shape3D {
  if (sketch.sketches.length !== other.sketches.length)
    bug(
      'CompoundSketch.loftWith',
      'You need to loft with another compound with the same number of sketches'
    );
  const guided = (end: LoftOptions['start']): boolean => end !== undefined && end !== 'free';
  if ((loftConfig.rails?.length ?? 0) > 0 || guided(loftConfig.start) || guided(loftConfig.end))
    bug(
      'CompoundSketch.loftWith',
      'A compound sketch takes no rails or end conditions; loft each boundary on its own with them'
    );

  requireClosed([sketch, other]);
  const shells: Array<Shell | Face> = sketch.sketches.map((base, cIndex) => {
    const outer = getAtOrThrow(other.sketches, cIndex);
    const loftOpts: LoftOptions = {};
    if (loftConfig.ruled !== undefined) loftOpts.ruled = loftConfig.ruled;
    return base.clone().loftWith(outer.clone(), loftOpts, true) as Shell;
  });

  const baseFaceRaw = compoundSketchFace(sketch);
  const baseFace = createFace(unwrap(copyShape(baseFaceRaw.wrapped)));
  baseFaceRaw[Symbol.dispose](); // orphaned once copied
  shells.push(baseFace, compoundSketchFace(other));

  const solid = unwrap(makeSolid(shells));
  // makeSolid sews the shells/caps into a closed solid (shared refcounted
  // TShapes); release the intermediates once it has consumed them.
  for (const sh of shells) sh[Symbol.dispose]();
  return solid;
}
