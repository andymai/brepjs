import type { PointInput, Vec3 } from '@/core/types.js';
import { makeCompound } from '@/topology/shapeHelpers.js';
import type { ExtrusionProfile, SweepOptions } from '@/operations/extrudeUtils.js';
import type { LoftOptions } from '@/operations/loftFns.js';
import type { Plane } from '@/core/planeTypes.js';
import type { Compound, OrientedFace, Shape3D } from '@/core/shapeTypes.js';
import type { PlanarFace } from '@/core/validityTypes.js';
import { DisposalScope } from '@/core/disposal.js';
import { bug } from '@/core/errors.js';
import { firstOrThrow } from '@/utils/arrayAccess.js';

import type CompoundSketch from './compoundSketch.js';
import Sketch, { type SketchInterface } from './sketch.js';
import { requireClosed, requireRevolvable } from './sketchFns.js';

/**
 * Batch wrapper around multiple {@link Sketch} or {@link CompoundSketch} instances.
 *
 * Applies the same operation (extrude, revolve, etc.) to every contained sketch
 * and returns the results combined into a single compound shape.
 *
 * Implements {@link SketchInterface} so it is interchangeable with a single
 * {@link Sketch} in the chained `Drawing.sketchOnPlane(...).extrude()` style.
 * Operations with no per-profile batch meaning (`face`, `loftWith`,
 * `sweepSketch`) require a single contained profile and otherwise throw.
 *
 * @category Sketching
 */
export default class Sketches implements SketchInterface {
  sketches: Array<Sketch | CompoundSketch>;

  constructor(sketches: Array<Sketch | CompoundSketch>) {
    this.sketches = sketches;
  }

  /**
   * The sole contained {@link Sketch}, for operations that have no
   * multi-profile meaning. Throws when there is more than one profile, or when
   * the single profile is a compound (face-with-holes) sketch.
   */
  private soleSketch(op: string): Sketch {
    if (this.sketches.length !== 1)
      bug(`Sketches.${op}`, `Multiple profiles — ${op} each sub-sketch individually.`);
    const only = firstOrThrow(this.sketches);
    if (!(only instanceof Sketch))
      bug(`Sketches.${op}`, `${op} is only supported on single-wire profiles.`);
    return only;
  }

  /** Release the kernel resources of every contained sketch. */
  delete(): void {
    for (const s of this.sketches) s.delete();
  }

  /** Build a face from the sole contained profile (see {@link Sketches.faces}). */
  face(): OrientedFace & PlanarFace {
    if (this.sketches.length !== 1)
      bug('Sketches.face', 'Multiple profiles — use faces() to combine them.');
    return firstOrThrow(this.sketches).face();
  }

  /** Loft from the sole contained profile to one or more other sketches. */
  loftWith(
    otherSketches: SketchInterface | SketchInterface[],
    loftConfig?: LoftOptions,
    returnShell?: boolean
  ): Shape3D {
    return this.soleSketch('loftWith').loftWith(otherSketches, loftConfig, returnShell);
  }

  /** Sweep a profile along the sole contained sketch's wire. */
  sweepSketch(
    sketchOnPlane: (plane: Plane, origin: Vec3) => SketchInterface,
    sweepConfig?: SweepOptions
  ): Shape3D {
    return this.soleSketch('sweepSketch').sweepSketch(sketchOnPlane, sweepConfig);
  }

  /**
   * All contour wires combined into a single compound shape.
   *
   * @remarks Allocates a **fresh** compound on every call — the result is a
   * caller-owned kernel resource. Dispose it (`using`/`Symbol.dispose`) or it
   * leaks an arena slot on arena kernels.
   */
  wires(): Compound {
    // Flatten to the borrowed per-contour wires. A CompoundSketch's own `.wires`
    // getter allocates an intermediate compound that makeCompound would only
    // reference (never free), so read its sub-sketches' wires directly instead.
    const wires = this.sketches.flatMap((s) =>
      s instanceof Sketch ? [s.wire] : s.sketches.map((sub) => sub.wire)
    );
    return makeCompound(wires);
  }

  /** Return all sketch faces combined into a single compound shape. */
  faces(): Compound {
    requireClosed(this.sketches);
    using scope = new DisposalScope();
    return makeCompound(this.sketches.map((s) => scope.register(s.face())));
  }

  /** Extrudes the sketch to a certain distance (along the default direction
   * and origin of the sketch).
   *
   * You can define another extrusion direction or origin,
   *
   * It is also possible to twist extrude with an angle (in degrees), or to
   * give a profile to the extrusion (the endFactor will scale the face, and
   * the profile will define how the scale is applied (either linearly or with
   * a s-shape).
   */
  extrude(
    extrusionDistance: number,
    extrusionConfig: {
      extrusionDirection?: PointInput;
      extrusionProfile?: ExtrusionProfile;
      twistAngle?: number;
      origin?: PointInput;
    } = {}
  ): Compound {
    const { extrusionProfile, twistAngle } = extrusionConfig;
    // A taper or a twist of an open outline gives a sheet.
    if (!extrusionProfile && !twistAngle) requireClosed(this.sketches);
    const extruded = this.sketches.map((s) => s.extrude(extrusionDistance, extrusionConfig));
    return this.consumeInto(extruded);
  }

  /**
   * Revolves the drawing on an axis (defined by its direction and an origin
   * (defaults to the sketch origin)
   */
  revolve(revolutionAxis?: PointInput, config?: { origin?: PointInput }): Compound {
    requireRevolvable(this.sketches, revolutionAxis, config?.origin);
    return this.consumeInto(this.sketches.map((s) => s.revolve(revolutionAxis, config)));
  }

  /**
   * Combine per-profile results into one compound (which holds its own references) and
   * release what the profiles leave behind: a `Sketch` deletes itself when extruded or
   * revolved, but a `CompoundSketch` leaves its wires to the caller.
   */
  private consumeInto(parts: Shape3D[]): Compound {
    const compound = makeCompound(parts);
    for (const part of parts) part[Symbol.dispose]();
    for (const s of this.sketches) if (!(s instanceof Sketch)) s.delete();
    return compound;
  }
}
