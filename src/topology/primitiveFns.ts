/**
 * Clean primitive constructors.
 *
 * Short names, smart defaults, options objects for uncommon parameters.
 * Delegates to existing implementations in shapeHelpers.ts and kernel layer.
 */

import type { Vec3 } from '@/core/types.js';
import { type Result, ok as _ok, err as _err, andThen } from '@/core/result.js';
import { isClosedWire as _isClosedWire, createSolid } from '@/core/shapeTypes.js';
import { validationError as _validationError } from '@/core/errors.js';
import type {
  Edge,
  ClosedWire,
  Wire,
  Face,
  OrientedFace,
  ValidSolid,
  Vertex,
  Shell,
  Compound,
  AnyShape,
  Dimension,
  Shape3D,
} from '@/core/shapeTypes.js';
import type { PlanarFace, PlanarWire } from '@/core/validityTypes.js';
import { DEG2RAD } from '@/core/constants.js';
import { requireSizes } from '@/core/sizeChecks.js';
import { vecNormalize, vecScale } from '@/core/vecOps.js';
import {
  makeNSidedFace as _makeNSidedFace,
  makeEdgeOnFace as _makeEdgeOnFace,
  makeNurbsSurface as _makeNurbsSurface,
  type NurbsSurfaceInput,
  type NSidedBoundaryEdge,
  type NSidedFaceOptions,
  type EdgeOnFaceOptions,
} from './surfaceBuilders.js';
import {
  makeLine as _makeLine,
  makeCircle as _makeCircle,
  makeEllipse as _makeEllipse,
  makeHelix as _makeHelix,
  makeThreePointArc as _makeThreePointArc,
  makeEllipseArc as _makeEllipseArc,
  makeBSplineApproximation as _makeBSplineApproximation,
  type BSplineApproximationOptions,
  makeBezierCurve as _makeBezierCurve,
  makeTangentArc as _makeTangentArc,
  assembleWire as _assembleWire,
  makeFace as _makeFace,
  makeNewFaceWithinFace as _makeNewFaceWithinFace,
  makeNonPlanarFace as _makeNonPlanarFace,
  makeCylinder as _makeCylinder,
  makeSphere as _makeSphere,
  makeCone as _makeCone,
  makeTorus as _makeTorus,
  makeEllipsoid as _makeEllipsoid,
  makeBox as _makeBox,
  makeVertex as _makeVertex,
  makeOffset as _makeOffset,
  makeCompound as _makeCompound,
  weldShellsAndFaces as _weldShellsAndFaces,
  makeSolid as _makeSolid,
  addHolesInFace as _addHolesInFace,
  makePolygon as _makePolygon,
} from './shapeHelpers.js';
import { getKernel } from '@/kernel/index.js';
import { translate } from './shapeFns.js';

// Re-export the approximation config type
export type { BSplineApproximationOptions } from './shapeHelpers.js';

// ---------------------------------------------------------------------------
// Solid primitives
// ---------------------------------------------------------------------------

/** Options for {@link box}. */
export interface BoxOptions {
  /** Center at this point (center semantics, like {@link sphere}). */
  at?: Vec3;
  /** Center the box at the origin (or at the `at` point). Default: false. */
  centered?: boolean;
}

/**
 * Create a box with the given dimensions.
 *
 * @param width  - Size along X.
 * @param depth  - Size along Y.
 * @param height - Size along Z.
 * @throws If a size is 0 or not finite.
 */
export function box(
  width: number,
  depth: number,
  height: number,
  options?: BoxOptions
): ValidSolid {
  requireSizes('box', { width, depth, height }, true);
  const solid = createSolid(getKernel().makeBox(width, depth, height)) as ValidSolid;

  const center = options?.at ?? (options?.centered ? ([0, 0, 0] as Vec3) : undefined);
  if (center) {
    using base = solid; // dispose the corner-origin box; translate returns a fresh one
    return translate(base, [center[0] - width / 2, center[1] - depth / 2, center[2] - height / 2]);
  }
  return solid;
}

/** Options for {@link cylinder}. */
export interface CylinderOptions {
  /** Base position. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Cylinder axis direction. Default: [0, 0, 1] (Z-up). */
  axis?: Vec3;
  /** Center vertically instead of base at origin. */
  centered?: boolean;
}

/**
 * Create a cylinder with the given radius and height.
 *
 * @throws If a size is not positive and finite.
 */
export function cylinder(radius: number, height: number, options?: CylinderOptions): ValidSolid {
  requireSizes('cylinder', { radius, height });
  const at = options?.at ?? [0, 0, 0];
  const axis = options?.axis ?? [0, 0, 1];
  const solid = _makeCylinder(radius, height, at, axis);
  if (options?.centered) {
    const halfShift = vecScale(vecNormalize(axis), -height * 0.5);
    using base = solid; // dispose the pre-translate solid; translate returns a fresh one
    return translate(base, halfShift);
  }
  return solid;
}

/** Options for {@link sphere}. */
export interface SphereOptions {
  /** Center position. Default: [0, 0, 0]. */
  at?: Vec3;
}

/**
 * Create a sphere with the given radius.
 *
 * @throws If the radius is not positive and finite.
 */
export function sphere(radius: number, options?: SphereOptions): ValidSolid {
  requireSizes('sphere', { radius });
  const solid = _makeSphere(radius);
  if (options?.at) {
    using base = solid; // dispose the origin sphere; translate returns a fresh one
    return translate(base, options.at);
  }
  return solid;
}

/** Options for {@link cone}. */
export interface ConeOptions {
  /** Base position. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Cone axis direction. Default: [0, 0, 1]. */
  axis?: Vec3;
  /** Center vertically instead of base at origin. */
  centered?: boolean;
}

/**
 * Create a cone (or frustum) with the given radii and height.
 *
 * @param bottomRadius - Radius at the base.
 * @param topRadius    - Radius at the top (0 for a full cone).
 * @param height       - Height of the cone.
 * @throws If the height or the larger radius is not positive and finite.
 */
export function cone(
  bottomRadius: number,
  topRadius: number,
  height: number,
  options?: ConeOptions
): ValidSolid {
  requireSizes('cone', { 'larger radius': Math.max(bottomRadius, topRadius), height });
  const at = options?.at ?? [0, 0, 0];
  const axis = options?.axis ?? [0, 0, 1];
  const solid = _makeCone(bottomRadius, topRadius, height, at, axis);
  if (options?.centered) {
    const halfShift = vecScale(vecNormalize(axis), -height * 0.5);
    using base = solid; // dispose the pre-translate cone; translate returns a fresh one
    return translate(base, halfShift);
  }
  return solid;
}

/** Options for {@link torus}. */
export interface TorusOptions {
  /** Center position. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Torus axis direction. Default: [0, 0, 1]. */
  axis?: Vec3;
}

/**
 * Create a torus with the given major and minor radii.
 *
 * @throws If a radius is not positive and finite.
 */
export function torus(
  majorRadius: number,
  minorRadius: number,
  options?: TorusOptions
): ValidSolid {
  requireSizes('torus', { 'major radius': majorRadius, 'minor radius': minorRadius });
  return _makeTorus(majorRadius, minorRadius, options?.at ?? [0, 0, 0], options?.axis ?? [0, 0, 1]);
}

/** Options for {@link ellipsoid}. */
export interface EllipsoidOptions {
  /** Center position. Default: [0, 0, 0]. */
  at?: Vec3;
}

/**
 * Create an ellipsoid with the given axis half-lengths.
 *
 * @param rx - Half-length along X.
 * @param ry - Half-length along Y.
 * @param rz - Half-length along Z.
 * @throws If a half-length is 0 or not finite.
 */
export function ellipsoid(
  rx: number,
  ry: number,
  rz: number,
  options?: EllipsoidOptions
): ValidSolid {
  requireSizes('ellipsoid', { rx, ry, rz }, true);
  const solid = _makeEllipsoid(rx, ry, rz);
  if (options?.at) {
    using base = solid; // dispose the origin ellipsoid; translate returns a fresh one
    return translate(base, options.at);
  }
  return solid;
}

// ---------------------------------------------------------------------------
// Curve primitives
// ---------------------------------------------------------------------------

/** Create a straight edge between two 3D points. */
export function line(from: Vec3, to: Vec3): Edge {
  return _makeLine(from, to);
}

/** Options for {@link circle}. */
export interface CircleOptions {
  /** Center. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Axis direction. Default: [0, 0, 1]. */
  axis?: Vec3;
}

/** Create a circular edge with the given radius. */
export function circle(radius: number, options?: CircleOptions): Edge {
  const axisDir = options?.axis ?? [0, 0, 1];
  return _makeCircle(radius, options?.at ?? [0, 0, 0], axisDir);
}

/** Options for {@link ellipse}. */
export interface EllipseOptions {
  /** Center. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Axis direction. Default: [0, 0, 1]. */
  axis?: Vec3;
  /** Major axis direction. */
  xDir?: Vec3;
}

/**
 * Create an elliptical edge.
 *
 * @returns An error if `minorRadius` exceeds `majorRadius`, or if `xDir` is parallel to `axis`.
 */
export function ellipse(
  majorRadius: number,
  minorRadius: number,
  options?: EllipseOptions
): Result<Edge> {
  const axisDir = options?.axis ?? [0, 0, 1];
  return _makeEllipse(majorRadius, minorRadius, options?.at ?? [0, 0, 0], axisDir, options?.xDir);
}

/** Options for {@link helix}. */
export interface HelixOptions {
  /** Base position. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Helix axis. Default: [0, 0, 1]. */
  axis?: Vec3;
  /** Wind in left-hand direction. Default: false. */
  lefthand?: boolean;
}

/**
 * Create a helical wire.
 *
 * @param pitch  - Vertical distance per full turn.
 * @param height - Total height.
 * @param radius - Helix radius.
 * @throws If `pitch` is 0.
 */
export function helix(pitch: number, height: number, radius: number, options?: HelixOptions): Wire {
  return _makeHelix(
    pitch,
    height,
    radius,
    options?.at ?? [0, 0, 0],
    options?.axis ?? [0, 0, 1],
    options?.lefthand ?? false
  );
}

/** Create a circular arc edge passing through three points. */
export function threePointArc(p1: Vec3, p2: Vec3, p3: Vec3): Edge {
  return _makeThreePointArc(p1, p2, p3);
}

/** Options for {@link ellipseArc}. */
export interface EllipseArcOptions {
  /** Center. Default: [0, 0, 0]. */
  at?: Vec3;
  /** Axis direction. Default: [0, 0, 1]. */
  axis?: Vec3;
  /** Major axis direction. */
  xDir?: Vec3;
}

/**
 * Create an elliptical arc edge between two angles.
 *
 * All angles are in **degrees** (unlike the legacy `makeEllipseArc` which used radians).
 *
 * @param startAngle - Start angle in degrees.
 * @param endAngle   - End angle in degrees.
 * @returns An error if `minorRadius` exceeds `majorRadius`, or if `xDir` is parallel to `axis`.
 */
export function ellipseArc(
  majorRadius: number,
  minorRadius: number,
  startAngle: number,
  endAngle: number,
  options?: EllipseArcOptions
): Result<Edge> {
  const axisDir = options?.axis ?? [0, 0, 1];
  return _makeEllipseArc(
    majorRadius,
    minorRadius,
    startAngle * DEG2RAD,
    endAngle * DEG2RAD,
    options?.at ?? [0, 0, 0],
    axisDir,
    options?.xDir
  );
}

/**
 * Create a B-spline edge that approximates a set of 3D points.
 *
 * @returns An error if the approximation algorithm fails.
 */
export function bsplineApprox(points: Vec3[], config?: BSplineApproximationOptions): Result<Edge> {
  return _makeBSplineApproximation(points, config);
}

/**
 * Create a Bezier curve edge from control points.
 *
 * @param points - Two or more control points.
 */
export function bezier(points: Vec3[]): Result<Edge> {
  return _makeBezierCurve(points);
}

/**
 * Create a circular arc edge tangent to a direction at the start point.
 */
export function tangentArc(startPoint: Vec3, startTgt: Vec3, endPoint: Vec3): Edge {
  return _makeTangentArc(startPoint, startTgt, endPoint);
}

// ---------------------------------------------------------------------------
// Topology constructors
// ---------------------------------------------------------------------------

/**
 * Assemble edges and/or wires into a single connected wire.
 */
export function wire(listOfEdges: (Edge | Wire)[]): Result<Wire> {
  return _assembleWire(listOfEdges);
}

/**
 * Assemble edges into a wire and verify it forms a closed loop.
 *
 * Combines {@link wire} + the `closedWire` smart constructor in a single step.
 * Returns an error if the edges cannot be assembled or the wire is not closed.
 *
 * @example
 * ```ts
 * const cw = unwrap(wireLoop([e1, e2, e3, e4]));
 * if (isPlanarWire(cw)) {
 *   const f = unwrap(face(cw)); // face() takes a ClosedWire & PlanarWire
 * }
 * ```
 */
export function wireLoop(listOfEdges: (Edge | Wire)[]): Result<ClosedWire> {
  return andThen(_assembleWire(listOfEdges), (w) => {
    if (_isClosedWire(w)) return _ok(w);
    return _err(
      _validationError(
        'WIRE_NOT_CLOSED',
        'Assembled wire is not closed: start and end points do not coincide'
      )
    );
  });
}

/**
 * Create a planar face from a closed wire, optionally with holes.
 * The resulting face is always oriented (consistent normal direction).
 */
export function face(
  w: ClosedWire & PlanarWire,
  holes?: Array<ClosedWire & PlanarWire>
): Result<OrientedFace & PlanarFace> {
  return _makeFace(w, holes);
}

/**
 * Create a non-planar face from a wire using surface filling.
 * The resulting face is always oriented.
 */
export function filledFace(w: ClosedWire): Result<OrientedFace> {
  return _makeNonPlanarFace(w);
}

/**
 * Fill a closed boundary with a smooth face that blends into the faces given
 * as each edge's `support` (OCCT's N-sided filling), optionally through
 * points and guide curves. Needs the occt-wasm kernel.
 */
export function nSidedFace(
  boundary: readonly (Edge | NSidedBoundaryEdge)[],
  options?: NSidedFaceOptions
): Result<Face> {
  return _makeNSidedFace(boundary, options);
}

/**
 * A face over a whole B-spline surface given exactly by its poles and knots,
 * rational when `weights` is given: what `getNurbsSurfaceData` reads back.
 * Needs the occt-wasm kernel.
 */
export function nurbsSurface(data: NurbsSurfaceInput): Result<Face> {
  return _makeNurbsSurface(data);
}

/**
 * An edge lying exactly on a face's surface through the given points.
 * Needs the occt-wasm kernel.
 */
export function edgeOnFace(
  face: Face,
  points: readonly Vec3[],
  options?: EdgeOnFaceOptions
): Result<Edge> {
  return _makeEdgeOnFace(face, points, options);
}

/**
 * Create a face bounded by a wire on an existing face's surface.
 * The resulting face inherits orientation from the origin face.
 */
export function subFace(originFace: Face, w: ClosedWire): OrientedFace {
  return _makeNewFaceWithinFace(originFace, w);
}

/**
 * Create a polygonal face from three or more coplanar points.
 * The resulting face is always oriented.
 */
export function polygon(points: Vec3[]): Result<OrientedFace & PlanarFace> {
  return _makePolygon(points);
}

/** Create a vertex at a 3D point. */
export function vertex(point: Vec3): Vertex {
  return _makeVertex(point);
}

/**
 * Build a compound from multiple shapes.
 */
export function compound(shapeArray: AnyShape<Dimension>[]): Compound {
  return _makeCompound(shapeArray);
}

/**
 * Weld faces and shells into a single solid.
 * The resulting solid is always validated.
 *
 * @returns Err `SOLID_BUILD_FAILED` when the faces do not weld into one closed shell.
 */
export function solid(facesOrShells: Array<Face | Shell>): Result<ValidSolid> {
  return _makeSolid(facesOrShells);
}

/**
 * Create an offset shape from a face.
 */
export function offsetFace(f: Face, distance: number, tolerance?: number): Result<Shape3D> {
  return _makeOffset(f, distance, tolerance);
}

/**
 * Weld faces and shells into a single shell.
 */
export function sewShells(facesOrShells: Array<Face | Shell>, ignoreType?: boolean): Result<Shell> {
  return _weldShellsAndFaces(facesOrShells, ignoreType);
}

/**
 * Add hole wires to an existing face.
 * The resulting face preserves orientation.
 */
export function addHoles(
  f: PlanarFace,
  holes: Array<ClosedWire & PlanarWire>
): OrientedFace & PlanarFace;
export function addHoles(f: Face, holes: ClosedWire[]): OrientedFace;
export function addHoles(f: Face, holes: ClosedWire[]): OrientedFace {
  return _addHolesInFace(f, holes);
}
