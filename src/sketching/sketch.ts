import type { Plane } from '@/core/planeTypes.js';
import { unwrap } from '@/core/result.js';
import { copyShape } from '@/topology/cast.js';
import { toVec3, type Vec3, type PointInput } from '@/core/types.js';
import type { ExtrusionProfile, SweepOptions } from '@/operations/extrudeUtils.js';
import type { LoftOptions } from '@/operations/loftFns.js';
import type {
  ClosedWire,
  Face,
  OrientedFace,
  PlanarWire,
  Shape3D,
  Wire,
} from '@/core/shapeTypes.js';
import type { PlanarFace } from '@/core/validityTypes.js';
import { createFace, createWire } from '@/core/shapeTypes.js';
import * as fns from './sketchFns.js';

/** Common interface for sketch-like objects that can be extruded, revolved, or lofted. */
export interface SketchInterface {
  /** Transforms the lines into a face. The lines should be closed. */
  face(): OrientedFace & PlanarFace;
  /**
   * Revolves the drawing on an axis (defined by its direction and an origin
   * (defaults to the sketch origin)
   *
   * An open outline must have both of its ends on the axis.
   */
  revolve(revolutionAxis?: PointInput, config?: { origin?: PointInput }): Shape3D;
  /**
   * Extrudes the sketch to a certain distance (along the default direction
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
    extrusionConfig?: {
      extrusionDirection?: PointInput;
      extrusionProfile?: ExtrusionProfile;
      twistAngle?: number;
      origin?: PointInput;
    }
  ): Shape3D;
  /**
   * Loft between this sketch and another sketch (or an array of them)
   *
   * You can also define a `startPoint` for the loft (that will be placed
   * before this sketch) and an `endPoint` after the last one.
   *
   * You can also define if you want the loft to result in a ruled surface.
   *
   * Note that all sketches will be deleted by this operation
   */
  loftWith(
    otherSketches: SketchInterface | SketchInterface[],
    loftConfig?: LoftOptions,
    returnShell?: boolean
  ): Shape3D;
  /**
   * Sweep a profile sketch (built by the `sketchOnPlane` callback) along this
   * sketch's wire path.
   */
  sweepSketch(
    sketchOnPlane: (plane: Plane, origin: Vec3) => SketchInterface,
    sweepConfig?: SweepOptions
  ): Shape3D;
}

/**
 * Represent a closed or open wire profile with a default extrusion origin and direction.
 *
 * A Sketch wraps a single {@link Wire} and carries metadata (origin, direction,
 * optional base face) so that downstream operations like {@link Sketch.extrude},
 * {@link Sketch.revolve}, {@link Sketch.sweepSketch}, and {@link Sketch.loftWith}
 * know how to act on it without extra arguments.
 *
 * The class methods are thin delegations to the canonical functions in
 * `sketchFns.ts` (`sketchExtrude`, `sketchRevolve`, etc.). New functionality
 * should be added there.
 *
 * @remarks Most operations consume (delete) the sketch after producing a solid.
 *
 * @see {@link Sketcher} to build a Sketch interactively.
 * @see {@link CompoundSketch} for multi-wire (outer + holes) profiles.
 * @category Sketching
 */
export default class Sketch implements SketchInterface {
  /**
   * The wire is typed as `ClosedWire & PlanarWire` to reflect the contract at
   * Sketcher boundaries: `Sketcher.close()`, `closeWithMirror()`,
   * `closeWithCustomCorner()`, and the canned-sketch factories all produce
   * closed planar wires. Callers constructing `Sketch` from an arbitrary
   * `Wire` must assert validity at the construction site.
   */
  wire: ClosedWire & PlanarWire;
  /**
   * @ignore
   */
  _defaultOrigin: Vec3;
  /**
   * @ignore
   */
  _defaultDirection: Vec3;
  protected _baseFace: Face | null | undefined;
  constructor(
    wire: ClosedWire & PlanarWire,
    {
      defaultOrigin = [0, 0, 0],
      defaultDirection = [0, 0, 1],
    }: {
      defaultOrigin?: PointInput;
      defaultDirection?: PointInput;
    } = {}
  ) {
    this.wire = wire;
    this._defaultOrigin = toVec3(defaultOrigin);
    this._defaultDirection = toVec3(defaultDirection);
    this.baseFace = null;
  }

  get baseFace(): Face | null | undefined {
    return this._baseFace;
  }

  set baseFace(newFace: Face | null | undefined) {
    // `.delete()` is a no-op on arena kernels (occt-wasm); dispose reclaims the slot.
    if (this._baseFace) this._baseFace[Symbol.dispose]();
    this._baseFace = newFace ? createFace(unwrap(copyShape(newFace.wrapped))) : newFace;
  }

  /** Release all kernel resources held by this sketch. */
  delete(): void {
    // Route through Symbol.dispose so the wire/baseFace arena slots are actually
    // reclaimed on occt-wasm, where the raw `.delete()` is a no-op.
    this.wire[Symbol.dispose]();
    if (this.baseFace) this.baseFace[Symbol.dispose]();
  }

  /** Create an independent deep copy of this sketch. */
  clone(): Sketch {
    const cloned = createWire(unwrap(copyShape(this.wire.wrapped))) as ClosedWire & PlanarWire;
    const sketch = new Sketch(cloned, {
      defaultOrigin: this.defaultOrigin,
      defaultDirection: this.defaultDirection,
    });
    // The setter takes its own copy.
    if (this.baseFace) sketch.baseFace = this.baseFace;
    return sketch;
  }

  /** Get the 3D origin used as default for extrusion and revolution. */
  get defaultOrigin(): Vec3 {
    return this._defaultOrigin;
  }

  /** Set the 3D origin used as default for extrusion and revolution. */
  set defaultOrigin(newOrigin: PointInput) {
    this._defaultOrigin = toVec3(newOrigin);
  }

  /** Get the default extrusion/normal direction. */
  get defaultDirection(): Vec3 {
    return this._defaultDirection;
  }

  /** Set the default extrusion/normal direction. */
  set defaultDirection(newDirection: PointInput) {
    this._defaultDirection = toVec3(newDirection);
  }

  /**
   * Transforms the lines into a face. The lines should be closed.
   *
   * The face of a sketch on a curved base face follows that surface, although its type
   * says `PlanarFace`. Use {@link isPlanarFace} before an operation that needs a plane.
   */
  face(): OrientedFace & PlanarFace {
    return fns.sketchFace(this);
  }

  /** Return a clone of the underlying wire. */
  wires(): Wire {
    return fns.sketchWires(this);
  }

  /** Alias for {@link Sketch.face}. */
  faces(): OrientedFace & PlanarFace {
    return this.face();
  }

  /**
   * Revolves the drawing on an axis (defined by its direction and an origin
   * (defaults to the sketch origin)
   *
   * An open outline must have both of its ends on the axis. A line along the
   * axis then closes it.
   *
   * @remarks Consumes the sketch — calling this twice throws on the second call.
   */
  revolve(revolutionAxis?: PointInput, config: { origin?: PointInput } = {}): Shape3D {
    return fns.sketchRevolve(this, revolutionAxis, config);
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
   *
   * @remarks Consumes the sketch — calling this twice throws on the second call.
   */
  extrude(
    extrusionDistance: number,
    config: {
      extrusionDirection?: PointInput;
      extrusionProfile?: ExtrusionProfile;
      twistAngle?: number;
      origin?: PointInput;
    } = {}
  ): Shape3D {
    return fns.sketchExtrude(this, extrusionDistance, config);
  }

  /**
   * Sweep along this sketch another sketch defined in the function
   * `sketchOnPlane`.
   *
   * @remarks Consumes both this sketch and the one returned by `sketchOnPlane` —
   * calling either consumer twice throws on the second call.
   */
  sweepSketch(
    sketchOnPlane: (plane: Plane, origin: Vec3) => SketchInterface,
    sweepConfig: SweepOptions = {}
  ): Shape3D {
    return fns.sketchSweep(this, sketchOnPlane, sweepConfig);
  }

  /** Loft between this sketch and another sketch (or an array of them)
   *
   * You can also define a `startPoint` for the loft (that will be placed
   * before this sketch) and an `endPoint` after the last one.
   *
   * You can also define if you want the loft to result in a ruled surface.
   *
   * Note that all sketches will be deleted by this operation
   */
  loftWith(
    otherSketches: SketchInterface | SketchInterface[],
    loftConfig: LoftOptions = {},
    returnShell = false
  ): Shape3D {
    return fns.sketchLoft(this, otherSketches, loftConfig, returnShell);
  }
}
