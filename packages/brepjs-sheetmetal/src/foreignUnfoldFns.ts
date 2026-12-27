import {
  type Bounds3D,
  type Result,
  type Vec3,
  type Solid,
  type Face,
  type Wire,
  ok,
  err,
  validationError,
  getFaces,
  getEdges,
  getWires,
  getCurveType,
  getSurfaceType,
  pointOnSurface,
  normalAt,
  faceCenter,
  sharedEdges,
  measureArea,
  measureDistance,
  measureLength,
  measureVolume,
  outerWire,
  isClosedWire,
  isPlanarWire,
  curvePointAt,
  curveTangentAt,
  face as planarFace,
  vertex,
  getBounds,
  isValid,
  vecAdd,
  vecSub,
  vecScale,
  vecDot,
  vecCross,
  vecLength,
  vecNormalize,
  line,
  wireLoop,
} from 'brepjs';
import type {
  UnfoldResult,
  FlatPattern,
  BendReport,
  SheetMetalWarning,
} from './types.js';
import { developedLength } from './allowanceFns.js';
import { BuildScope, disposePattern, patternShapes } from './internal.js';

/** Default neutral-axis K-factor for a purely geometric unfold (mid-surface). */
const DEFAULT_FOREIGN_K = 0.5;
/** Relative tolerance for the cylinder-fit residual (fraction of the radius). */
const FIT_RESIDUAL_TOL = 1e-2;
/** Absolute tolerance for matching parallel planes / coincident geometry. */
const GEOM_TOL = 1e-4;
/** Share of the part's material that a pattern can miss without a warning. */
const COVERAGE_TOL = 1e-2;
const FULL_TURN = 2 * Math.PI;
/** Relative difference in depth above which a panel is not at the sheet thickness. */
const DEPTH_TOL = 1e-2;
/** Inset from an outer edge to a point inside the face; a point this far outside fails {@link GEOM_TOL}. */
const EDGE_INSET = GEOM_TOL * 10;

/** A fitted cylinder recovered numerically from a face's sampled points + normals. */
export interface FittedCylinder {
  /** A point on the axis line. */
  axisOrigin: Vec3;
  /** Unit axis direction. */
  axisDir: Vec3;
  /** Fitted radius (mean distance from the axis line to the sampled points). */
  radius: number;
  /** Angular extent swept by the face about the axis, in radians. */
  angleSpan: number;
  /** Max relative residual of the fit (fraction of radius); small for a true cylinder. */
  residual: number;
}

interface Sample {
  point: Vec3;
  normal: Vec3;
}

/**
 * Sample a regular grid of surface points and their normals across the face's UV
 * bounds. `pointOnSurface` takes normalized (0-1) UV; `normalAt` re-projects the
 * sampled point to UV internally, so the pair holds for true cylinders/planes but
 * is not an exact-UV guarantee for degenerate parameterizations.
 */
function sampleFace(face: Face, n: number): Sample[] {
  const samples: Sample[] = [];
  for (let i = 0; i < n; i += 1) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    for (let j = 0; j < n; j += 1) {
      const v = n === 1 ? 0.5 : j / (n - 1);
      const point = pointOnSurface(face, u, v);
      const normal = normalAt(face, point);
      const len = vecLength(normal);
      if (len < GEOM_TOL) continue;
      samples.push({ point, normal: vecScale(normal, 1 / len) });
    }
  }
  return samples;
}

/**
 * Numerically fit a cylinder to a face.
 *
 * Every normal of a cylinder is perpendicular to the axis, so the axis direction
 * is the common perpendicular of the sampled normals: it is recovered as the
 * sign-aligned average of the cross products of pairs of non-parallel sampled
 * normals (each such cross product lies along ±axis). The axis LINE and RADIUS
 * are then found by projecting the sample points onto the plane ⟂ axis and
 * fitting a circle (algebraic least squares); the radius is the mean distance
 * from the axis line to the points. The angular span is the extent of the
 * projected points about the fitted centre. Returns `null` when the surface
 * does not fit a cylinder within {@link FIT_RESIDUAL_TOL}.
 */
export function fitCylinder(face: Face): FittedCylinder | null {
  const surf = getSurfaceType(face);
  if (!surf.ok || surf.value !== 'CYLINDRE') return null;

  const samples = sampleFace(face, 6);
  if (samples.length < 4) return null;

  const axisDir = axisFromNormals(samples.map((s) => s.normal));
  if (axisDir === null) return null;

  // Project points onto the plane ⟂ axis (in a local 2D basis) and fit a circle.
  // Coordinates are taken relative to the sample centroid: the least-squares
  // system in world coordinates loses the radius to cancellation once the part
  // sits far from the origin, as parts in an assembly export usually do.
  const basis = perpBasis(axisDir);
  let centroid: Vec3 = [0, 0, 0];
  for (const s of samples) centroid = vecAdd(centroid, s.point);
  centroid = vecScale(centroid, 1 / samples.length);
  const pts2: [number, number][] = samples.map((s) => {
    const d = vecSub(s.point, centroid);
    return [vecDot(d, basis.e1), vecDot(d, basis.e2)];
  });
  const circle = fitCircle2(pts2);
  if (circle === null) return null;

  // Lift the 2D centre back to a 3D point on the axis, level with the centroid so
  // the origin sits at a real location along the face.
  const axisOrigin = vecAdd(
    centroid,
    vecAdd(vecScale(basis.e1, circle.cx), vecScale(basis.e2, circle.cy))
  );

  // Radius = mean distance from the axis line to the sampled points; residual is
  // the max relative deviation from that radius (a true cylinder is near zero).
  let sumR = 0;
  for (const s of samples) sumR += distanceToAxis(s.point, axisOrigin, axisDir);
  const radius = sumR / samples.length;
  if (radius < GEOM_TOL) return null;
  let maxDev = 0;
  for (const s of samples) {
    const d = distanceToAxis(s.point, axisOrigin, axisDir);
    maxDev = Math.max(maxDev, Math.abs(d - radius));
  }
  const residual = maxDev / radius;
  if (residual > FIT_RESIDUAL_TOL) return null;

  const { min, max } = angularRange(pts2, circle.cx, circle.cy);
  const angleSpan = max - min;
  return { axisOrigin, axisDir, radius, angleSpan, residual };
}

/**
 * Axis direction as the common perpendicular of the cylinder normals: average the
 * cross products of pairs of sufficiently non-parallel normals, aligning each to a
 * consistent hemisphere before summing so they don't cancel. Returns `null` if no
 * pair is non-parallel (a degenerate/near-planar sample).
 */
function axisFromNormals(normals: Vec3[]): Vec3 | null {
  let acc: Vec3 = [0, 0, 0];
  let ref: Vec3 | null = null;
  for (let i = 0; i < normals.length; i += 1) {
    for (let j = i + 1; j < normals.length; j += 1) {
      const a = normals[i];
      const b = normals[j];
      if (a === undefined || b === undefined) continue;
      const c = vecCross(a, b);
      const len = vecLength(c);
      if (len < 1e-3) continue;
      let unit = vecScale(c, 1 / len);
      if (ref === null) ref = unit;
      else if (vecDot(unit, ref) < 0) unit = vecScale(unit, -1);
      acc = vecAdd(acc, unit);
    }
  }
  if (vecLength(acc) < GEOM_TOL) return null;
  return vecNormalize(acc);
}

/** An orthonormal pair spanning the plane perpendicular to `axis`. */
function perpBasis(axis: Vec3): { e1: Vec3; e2: Vec3 } {
  const seed: Vec3 = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1 = vecNormalize(vecCross(axis, seed));
  const e2 = vecNormalize(vecCross(axis, e1));
  return { e1, e2 };
}

/** Perpendicular distance from `p` to the line through `o` with unit direction `d`. */
function distanceToAxis(p: Vec3, o: Vec3, d: Vec3): number {
  const w = vecSub(p, o);
  const along = vecDot(w, d);
  const perp = vecSub(w, vecScale(d, along));
  return vecLength(perp);
}

/** Algebraic (Kåsa) least-squares circle fit to 2D points. */
function fitCircle2(pts: [number, number][]): { cx: number; cy: number; r: number } | null {
  const n = pts.length;
  if (n < 3) return null;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let sxz = 0;
  let syz = 0;
  let sz = 0;
  for (const [x, y] of pts) {
    const z = x * x + y * y;
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    sxz += x * z;
    syz += y * z;
    sz += z;
  }
  // Solve the normal equations for [A, B, C] in A·x + B·y + C = z (= x²+y²).
  const m = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, n],
  ];
  const rhs = [sxz, syz, sz];
  const sol = solve3(m, rhs);
  if (sol === null) return null;
  const [a, b, c] = sol;
  const cx = a / 2;
  const cy = b / 2;
  const r2 = c + cx * cx + cy * cy;
  if (r2 <= 0) return null;
  return { cx, cy, r: Math.sqrt(r2) };
}

/** Solve a 3×3 linear system by Cramer's rule; `null` if (near-)singular. */
function solve3(m: number[][], rhs: number[]): [number, number, number] | null {
  const det = det3(m);
  if (Math.abs(det) < 1e-12) return null;
  const mx = [
    [rhs[0] ?? 0, m[0]?.[1] ?? 0, m[0]?.[2] ?? 0],
    [rhs[1] ?? 0, m[1]?.[1] ?? 0, m[1]?.[2] ?? 0],
    [rhs[2] ?? 0, m[2]?.[1] ?? 0, m[2]?.[2] ?? 0],
  ];
  const my = [
    [m[0]?.[0] ?? 0, rhs[0] ?? 0, m[0]?.[2] ?? 0],
    [m[1]?.[0] ?? 0, rhs[1] ?? 0, m[1]?.[2] ?? 0],
    [m[2]?.[0] ?? 0, rhs[2] ?? 0, m[2]?.[2] ?? 0],
  ];
  const mz = [
    [m[0]?.[0] ?? 0, m[0]?.[1] ?? 0, rhs[0] ?? 0],
    [m[1]?.[0] ?? 0, m[1]?.[1] ?? 0, rhs[1] ?? 0],
    [m[2]?.[0] ?? 0, m[2]?.[1] ?? 0, rhs[2] ?? 0],
  ];
  return [det3(mx) / det, det3(my) / det, det3(mz) / det];
}

function det3(m: number[][]): number {
  const a = m[0] ?? [];
  const b = m[1] ?? [];
  const c = m[2] ?? [];
  return (
    (a[0] ?? 0) * ((b[1] ?? 0) * (c[2] ?? 0) - (b[2] ?? 0) * (c[1] ?? 0)) -
    (a[1] ?? 0) * ((b[0] ?? 0) * (c[2] ?? 0) - (b[2] ?? 0) * (c[0] ?? 0)) +
    (a[2] ?? 0) * ((b[0] ?? 0) * (c[1] ?? 0) - (b[1] ?? 0) * (c[0] ?? 0))
  );
}

/** Angles (radians) about a centre from the first of the 2D points to the last. */
function angularRange(pts: [number, number][], cx: number, cy: number): Range {
  const angles = pts.map(([x, y]) => Math.atan2(y - cy, x - cx)).sort((a, b) => a - b);
  const [first = 0] = angles;
  // Largest gap between consecutive sorted angles (wrapping); the range is the rest.
  let min = first;
  let maxGap = first + FULL_TURN - (angles[angles.length - 1] ?? 0);
  for (let i = 1; i < angles.length; i += 1) {
    const gap = (angles[i] ?? 0) - (angles[i - 1] ?? 0);
    if (gap <= maxGap) continue;
    maxGap = gap;
    min = angles[i] ?? 0;
  }
  return { min, max: min + FULL_TURN - maxGap };
}

/** Angle (radians) about an axis that the faces cover together. */
function coveredAngle(faces: Face[], { axisDir, axisOrigin }: FittedCylinder): number {
  const { e1, e2 } = perpBasis(axisDir);
  const ranges = faces
    .map((face) => {
      const pts = sampleFace(face, 6).map(({ point }): [number, number] => {
        const arm = vecSub(point, axisOrigin);
        return [vecDot(arm, e1), vecDot(arm, e2)];
      });
      return angularRange(pts, 0, 0);
    })
    .sort((a, b) => a.min - b.min);
  let end = Math.max(...ranges.map(({ max }) => max));
  let open = 0;
  for (const { min, max } of ranges) {
    open += Math.max(0, min + FULL_TURN - end);
    end = Math.max(end, max + FULL_TURN);
  }
  return FULL_TURN - open;
}

// ---------------------------------------------------------------------------
// Foreign-solid unfold
// ---------------------------------------------------------------------------

/** A detected flat panel: two parallel planar sides a thickness apart. */
interface DetectedFlat {
  id: string;
  /** The planar faces of each side. A seam or a rib can leave a side in several faces. */
  sides: [Face[], Face[]];
  /** Mid-surface plane normal (unit). */
  normal: Vec3;
  /** Centroid of the mid-surface. */
  center: Vec3;
  /** Mid-surface area (mean of the areas of the two sides). */
  area: number;
  /** Depth of the material between each pair of opposite sides. */
  depths: number[];
}

/** A detected bend: a pair of coaxial inner/outer cylindrical faces. */
interface DetectedBend {
  id: string;
  faces: Face[];
  fit: FittedCylinder;
  /** Inner radius (smaller of the fitted pair). */
  innerRadius: number;
  /** Swept angle in degrees. */
  angleDeg: number;
  /** Stretches of the axis that the bend covers, as distances along `fit.axisDir`. */
  spans: Range[];
}

interface Range {
  min: number;
  max: number;
}

/**
 * Unfold an ARBITRARY imported sheet-metal solid with no feature tree, by
 * detecting its geometry numerically. The supported class is roughly-uniform-
 * thickness solids whose panels are planar and whose bends are cylindrical:
 *
 * 1. Classify faces by surface type — planar faces are panel faces, cylindrical
 *    faces are bend faces. Any other surface type is reported `UNSUPPORTED_FACE`.
 * 2. Join the coplanar faces of each panel side, and pair the two sides of each
 *    flat panel (a thickness apart); pair the inner/outer cylindrical faces of each
 *    bend and fit its axis + inner radius + swept angle via {@link fitCylinder}.
 * 3. Build a bend graph (flats = nodes; a bend connects the two flats it shares
 *    edges with), take a spanning tree from a root flat, and turn any non-tree
 *    bend into a seam cut (warned).
 * 4. Walk the tree replacing each cylindrical bend region with a developed strip
 *    of length `developedLength(angle, thickness, { innerRadius, kFactor })`
 *    (`kFactor` defaults to the {@link DEFAULT_FOREIGN_K} mid-surface), laying
 *    each flat out into the plane. Bend direction (up/down) is read from the
 *    cylinder centre relative to the parent flat.
 *
 * Non-fatal warnings ride inside the Ok payload; the function fails only when the
 * input is not a recognizable sheet-metal solid at all.
 */
export function unfoldForeignSolid(
  solid: Solid,
  opts?: { kFactor?: number | undefined }
): Result<UnfoldResult> {
  if (!isValid(solid)) {
    return err(validationError('INVALID_SOLID', 'foreign solid is not a valid B-rep'));
  }
  const kFactor = opts?.kFactor ?? DEFAULT_FOREIGN_K;
  if (!Number.isFinite(kFactor) || kFactor < 0 || kFactor > 1) {
    return err(validationError('INVALID_K_FACTOR', `kFactor must be in [0, 1], got ${kFactor}`));
  }

  const warnings: SheetMetalWarning[] = [];
  const faces = getFaces<'3D'>(solid);
  if (faces.length === 0) {
    return err(validationError('EMPTY_SOLID', 'foreign solid has no faces'));
  }

  const planarFaces: Face[] = [];
  const cylFaces: Face[] = [];
  for (const face of faces) {
    const t = getSurfaceType(face);
    if (!t.ok) {
      warnings.push({ code: 'UNSUPPORTED_FACE', message: 'failed to read a face surface type; skipping' });
      continue;
    }
    if (t.value === 'PLANE') planarFaces.push(face);
    else if (t.value === 'CYLINDRE') cylFaces.push(face);
    else {
      warnings.push({
        code: 'UNSUPPORTED_FACE',
        message: `UNSUPPORTED_FACE: surface type '${t.value}' is not a planar panel or cylindrical bend; the unfold ignores it and may be incomplete`,
      });
    }
  }

  const sides = joinCoplanar(planarFaces.map(describePlanar));
  const volume = measureVolume(solid);
  const missingShare = (layout: ForeignLayout) =>
    volume.ok ? Math.abs(layout.material / volume.value - 1) : 0;

  let best: Result<ForeignLayout> = err(
    validationError('NO_THICKNESS', 'could not detect a sheet thickness (no opposed planar pair)')
  );
  let least = Infinity;
  for (const [i, thickness] of possibleThicknesses(sides).entries()) {
    const layout = unfoldAtThickness(sides, cylFaces, thickness, kFactor);
    const missing = layout.ok ? missingShare(layout.value) : Infinity;
    if (i === 0 || missing < least) {
      if (best.ok) disposePattern(best.value.pattern);
      best = layout;
      least = missing;
    } else if (layout.ok) disposePattern(layout.value.pattern);
    if (least <= COVERAGE_TOL) break;
  }
  if (!best.ok) return best;

  const { pattern, report, material } = best.value;
  warnings.push(...best.value.warnings);
  if (volume.ok && least > COVERAGE_TOL && !warnings.some(isIncomplete)) {
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message: `the pattern has ${((100 * material) / volume.value).toFixed(1)}% of the material of the part; the unfold does not recognize the rest`,
    });
  }
  return ok({ pattern, report, warnings });
}

function isIncomplete({ code }: SheetMetalWarning): boolean {
  return code === 'DETECTION_INCOMPLETE' || code === 'UNSUPPORTED_FACE';
}

function unfoldAtThickness(
  sides: PanelSide[],
  cylFaces: Face[],
  thickness: number,
  kFactor: number
): Result<ForeignLayout> {
  const warnings: SheetMetalWarning[] = [];
  const flats = pairSides(sides, thickness, warnings);
  if (flats.length === 0) {
    return err(
      validationError('NO_FLATS', 'no planar panel pairs detected; not a recognizable sheet-metal solid')
    );
  }

  const bends = pairBends(cylFaces, thickness, warnings);

  const graph = buildBendGraph(flats, bends, warnings);
  return layoutForeign(flats, graph, thickness, kFactor, warnings);
}

interface PlanarFace {
  face: Face;
  normal: Vec3;
  center: Vec3;
  /** Sample points within the face's trimmed boundary. */
  interior: Vec3[];
}

function describePlanar(face: Face): PlanarFace {
  const center = faceCenter(face);
  const normal = faceNormal(face);
  const onFace = [center, ...outlineGrid(face, normal, center)].filter((p) => liesOnFace(face, p));
  const interior = onFace.length > 0 ? onFace : pointsInsideOuterEdges(face, normal);
  return { face, normal, center, interior };
}

/**
 * Grid over the box around the outline of a planar face. The UV bounds do not give that
 * box on each kernel: brepkit gives the bounds of the plane and not of the face.
 */
function outlineGrid(face: Face, normal: Vec3, origin: Vec3): Vec3[] {
  using outline = outerWire(face);
  const { e1, e2 } = perpBasis(normal);
  const corners = getEdges(outline)
    .flatMap((edge) => [0, 0.25, 0.5, 0.75].map((t) => vecSub(curvePointAt(edge, t), origin)));
  const reach = (axis: Vec3): number[] => {
    const along = corners.map((corner) => vecDot(corner, axis));
    const min = Math.min(...along);
    const size = Math.max(...along) - min;
    return [0.125, 0.375, 0.625, 0.875].map((part) => min + part * size);
  };
  const across = reach(e2);
  return reach(e1).flatMap((u) =>
    across.map((v) => vecAdd(origin, vecAdd(vecScale(e1, u), vecScale(e2, v))))
  );
}

/**
 * Points just inside the middle of each outer edge of a planar face. A large opening
 * can swallow every grid sample of a face, but it leaves material along the outline.
 */
function pointsInsideOuterEdges(face: Face, normal: Vec3): Vec3[] {
  using outline = outerWire(face);
  return getEdges(outline)
    .flatMap((edge) => {
      const mid = curvePointAt(edge, 0.5);
      const across = vecScale(vecNormalize(vecCross(normal, curveTangentAt(edge, 0.5))), EDGE_INSET);
      return [vecAdd(mid, across), vecSub(mid, across)];
    })
    .filter((p) => liesOnFace(face, p));
}

/** True if `point` (already on the plane of the face) lies within the face's trimmed boundary. */
function liesOnFace(face: Face, point: Vec3): boolean {
  using probe = vertex(point);
  const d = measureDistance(probe, face);
  return d.ok && d.value < GEOM_TOL;
}

/** Coplanar faces that meet edge to edge, with their outward normals on the same side. */
interface PanelSide {
  faces: PlanarFace[];
  normal: Vec3;
  /** A point on the plane of the side. */
  origin: Vec3;
}

/**
 * Join the faces that make one side of a panel. A boolean can leave the seam between two
 * coplanar bodies in the solid, on both sides of the panel or on one only.
 */
function joinCoplanar(planar: PlanarFace[]): PanelSide[] {
  const rest = new Map(planar.map((p) => [p, getBounds(p.face)]));
  const sides: PanelSide[] = [];
  for (const [first, firstBounds] of rest) {
    rest.delete(first);
    const joined = [{ piece: first, bounds: firstBounds }];
    for (const { piece, bounds } of joined) {
      for (const [other, otherBounds] of rest) {
        if (!isCoplanar(piece, other) || !boundsMeet(bounds, otherBounds)) continue;
        if (!facesShareEdge(piece.face, other.face)) continue;
        rest.delete(other);
        joined.push({ piece: other, bounds: otherBounds });
      }
    }
    sides.push({
      faces: joined.map(({ piece }) => piece),
      normal: first.normal,
      origin: first.center,
    });
  }
  return sides;
}

function isCoplanar(a: PlanarFace, b: PlanarFace): boolean {
  if (vecDot(a.normal, b.normal) <= 0) return false;
  if (vecLength(vecCross(a.normal, b.normal)) > GEOM_TOL) return false;
  return Math.abs(vecDot(vecSub(b.center, a.center), a.normal)) <= GEOM_TOL * 10;
}

function boundsMeet(a: Bounds3D, b: Bounds3D): boolean {
  return (
    a.xMin <= b.xMax + GEOM_TOL &&
    b.xMin <= a.xMax + GEOM_TOL &&
    a.yMin <= b.yMax + GEOM_TOL &&
    b.yMin <= a.yMax + GEOM_TOL &&
    a.zMin <= b.zMax + GEOM_TOL &&
    b.zMin <= a.zMax + GEOM_TOL
  );
}

/**
 * Depth of the material between two parallel sides, or `null` when they do not bound a
 * slab. The outward normals of a slab point away from each other. The walls of a slot
 * are also antiparallel, but their normals point at each other.
 */
function slabDepth(a: PanelSide, b: PanelSide): number | null {
  if (vecDot(a.normal, b.normal) > -0.99) return null;
  const depth = vecDot(vecSub(a.origin, b.origin), a.normal);
  return depth > GEOM_TOL ? depth : null;
}

/**
 * Parallel sides belong to one panel only if they face each other: an interior point
 * of one projects inside the other. The depth alone also matches sides that merely sit
 * on parallel planes, such as the end caps of two flanges.
 */
function sidesOppose(a: PanelSide, b: PanelSide): boolean {
  return projectsInto(a, b) || projectsInto(b, a);
}

function projectsInto(from: PanelSide, onto: PanelSide): boolean {
  return from.faces.some(({ interior }) => interior.some((point) => isOver(point, onto)));
}

function isOver(point: Vec3, side: PanelSide): boolean {
  const foot = projectToPlane(point, side.normal, side.origin);
  return side.faces.some(({ face }) => liesOnFace(face, foot));
}

/**
 * Depth of the material behind most of a side. A pocket makes the material thinner under
 * a part of the side only, so its floor does not give the depth.
 */
function depthBehind(sides: PanelSide[], side: PanelSide): number | null {
  const behind = sides
    .flatMap((other) => {
      const depth = slabDepth(side, other);
      return depth === null ? [] : [{ other, depth }];
    })
    .sort((p, q) => p.depth - q.depth);

  const overlaps = new Map<(typeof behind)[number], number>();
  for (const piece of side.faces) {
    const share = (weigh([piece]).area ?? 1) / Math.max(1, piece.interior.length);
    for (const point of piece.interior) {
      const hit = behind.find(({ other }) => isOver(point, other));
      if (hit) overlaps.set(hit, (overlaps.get(hit) ?? 0) + share);
    }
  }
  const areaAt = new Map<number, number>();
  const parts = [...overlaps].map(([{ other, depth }, sampled]) => ({
    depth,
    sampled,
    limit: weigh(other.faces).area ?? Infinity,
  }));
  const addArea = (depth: number, area: number): void => {
    const known = [...areaAt.keys()].find((d) => Math.abs(d - depth) <= GEOM_TOL) ?? depth;
    areaAt.set(known, (areaAt.get(known) ?? 0) + area);
  };
  let missed = parts.reduce((sum, { sampled }) => sum + sampled, 0);
  for (const [i, area] of limitedShares(parts).entries()) {
    addArea(parts[i]?.depth ?? 0, area);
    missed -= area;
  }
  // Small pockets in a regular grid can take all of the sample points.
  for (const part of behind) {
    if (missed <= GEOM_TOL) break;
    if (overlaps.has(part) || !sidesOppose(side, part.other)) continue;
    const area = Math.min(missed, weigh(part.other.faces).area ?? Infinity);
    addArea(part.depth, area);
    missed -= area;
  }
  const [widest] = [...areaAt].sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  return widest?.[0] ?? behind.find(({ other }) => sidesOppose(side, other))?.depth ?? null;
}

/**
 * Sampled areas, corrected by the true area of each part. The sample points are few, so
 * narrow parts can get too many of them. What a part has over its limit goes to the
 * parts below theirs.
 */
function limitedShares(parts: { sampled: number; limit: number }[]): number[] {
  const areas = parts.map(({ sampled }) => sampled);
  for (;;) {
    let excess = 0;
    for (const [i, { limit }] of parts.entries()) {
      excess += Math.max(0, (areas[i] ?? 0) - limit);
      areas[i] = Math.min(areas[i] ?? 0, limit);
    }
    const open = parts.flatMap(({ limit }, i) => ((areas[i] ?? 0) < limit ? [i] : []));
    const total = open.reduce((sum, i) => sum + (areas[i] ?? 0), 0);
    if (excess <= GEOM_TOL || total === 0) return areas;
    for (const i of open) areas[i] = (areas[i] ?? 0) * (1 + excess / total);
  }
}

/**
 * The sheet thickness is the depth of the material behind the largest side that has
 * another side behind it. The smallest depth in the part can be a web between two slots,
 * which can be thinner than the sheet. A side whose material is narrower than the depth
 * behind it is the end of a short closed profile, or a frame with thin bars. The first is
 * the usual one, so that depth comes second.
 */
function possibleThicknesses(sides: PanelSide[]): number[] {
  const largestFirst = sides
    .map((side) => ({ side, area: weigh(side.faces).area ?? 0 }))
    .sort((p, q) => q.area - p.area);
  const narrow: number[] = [];
  for (const { side } of largestFirst) {
    const depth = depthBehind(sides, side);
    if (depth === null) continue;
    if (materialWidth(side) >= depth * (1 - WIDTH_TOL)) return [depth, ...narrow];
    if (narrow.length === 0) narrow.push(depth);
  }
  return narrow;
}

/** The side opposing `a` whose depth is nearest the sheet thickness, within tolerance. */
function oppositeSide(sides: PanelSide[], a: PanelSide, thickness: number): PanelSide | undefined {
  return sides
    .flatMap((b) => {
      const depth = slabDepth(a, b);
      const error = depth === null ? Infinity : Math.abs(depth - thickness);
      return error <= thickness * 0.5 + GEOM_TOL ? [{ b, error }] : [];
    })
    .sort((p, q) => p.error - q.error)
    .find(({ b }) => sidesOppose(a, b))?.b;
}

/**
 * Pair the sides into flat panels: each side goes with its {@link oppositeSide}. A rib
 * or a groove leaves one side of a panel in parts that do not touch, and they all go
 * with the same opposite side, so a panel is a group of sides that these pairs connect.
 */
function pairSides(
  sides: PanelSide[],
  thickness: number,
  warnings: SheetMetalWarning[]
): DetectedFlat[] {
  const links = new Map<PanelSide, PanelSide[]>(sides.map((side) => [side, []]));
  const depths = new Map<PanelSide, number>();
  for (const side of sides) {
    const opposite = oppositeSide(sides, side, thickness);
    if (opposite === undefined) continue;
    links.get(side)?.push(opposite);
    links.get(opposite)?.push(side);
    depths.set(side, slabDepth(side, opposite) ?? thickness);
  }

  const flats: DetectedFlat[] = [];
  const seen = new Set<PanelSide>();
  for (const first of sides) {
    if (seen.has(first)) continue;
    seen.add(first);
    const panel = [first];
    for (const side of panel) {
      for (const next of links.get(side) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        panel.push(next);
      }
    }
    if (panel.length === 1) warnUnpaired(first, thickness, warnings);
    else {
      const flat = flatFrom(`flat-${flats.length}`, panel, warnings);
      flats.push({ ...flat, depths: panel.flatMap((side) => depths.get(side) ?? []) });
    }
  }
  if (flats.length === 0 && sides.length > 0) {
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message:
        'no parallel planar face pairs matched the detected thickness; the part may have non-uniform thickness',
    });
  }
  return flats;
}

/**
 * A side with no opposite at the sheet thickness. A bend-edge cap or rim band is
 * plate-thin in one in-plane direction (≈ thickness): expected, so skip it quietly. A
 * face that is wide in BOTH in-plane directions is a real panel; dropping it means
 * non-uniform thickness or unrecognised topology, so flag it. (Area alone can't tell
 * them apart: a long rim is large by area.)
 */
function warnUnpaired(side: PanelSide, thickness: number, warnings: SheetMetalWarning[]): void {
  const faces = side.faces.map(({ face }) => face);
  const wide = faces.filter((face) => !isRim(face, thickness));
  const size = joinedPanelSize(faces, thickness) ?? firstPanelSize(wide, thickness);
  if (size === null) return;
  warnings.push({
    code: 'DETECTION_INCOMPLETE',
    message: `a panel-sized planar face (${size.long.toFixed(1)}×${size.short.toFixed(1)}) has no opposite face at the sheet thickness ${thickness.toFixed(3)}; omitted (possible non-uniform thickness)`,
  });
}

function flatFrom(
  id: string,
  panel: PanelSide[],
  warnings: SheetMetalWarning[]
): Omit<DetectedFlat, 'depths'> {
  const normal = (panel[0] as PanelSide).normal;
  const front = facesTowards(panel, normal);
  const back = facesTowards(panel, vecScale(normal, -1));
  const [a, b] = [weigh(front), weigh(back)];
  const measured = [a.area, b.area].filter((area) => area !== null);
  let area = measured.reduce((sum, value) => sum + value, 0) / measured.length;
  if (measured.length === 0) {
    // Neither side is measurable: fall back to the panel's bounding-box footprint so
    // developedArea isn't silently zero, and flag the estimate.
    area = front.reduce((sum, { face }) => sum + boundsFootprint(face), 0);
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message: `${id}: face area unmeasurable; using a bounding-box estimate (${area.toFixed(2)})`,
    });
  }
  return {
    id,
    sides: [front.map(({ face }) => face), back.map(({ face }) => face)],
    normal,
    center: vecScale(vecAdd(a.center, b.center), 0.5),
    area,
  };
}

function facesTowards(panel: PanelSide[], direction: Vec3): PlanarFace[] {
  return panel
    .filter((side) => vecDot(side.normal, direction) > 0)
    .flatMap((side) => side.faces);
}

/** Centroid and total area of coplanar faces; the area is `null` if a face has none to measure. */
function weigh(faces: PlanarFace[]): { area: number | null; center: Vec3 } {
  const areas = faces.map(({ face }) => measureArea(face));
  const known = areas.every((area) => area.ok);
  const weights = areas.map((area) => (known && area.ok ? area.value : 1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const center = faces.reduce<Vec3>(
    (sum, face, i) => vecAdd(sum, vecScale(face.center, (weights[i] ?? 0) / total)),
    [0, 0, 0]
  );
  return { area: known ? total : null, center };
}

function boundsFootprint(face: Face): number {
  const b = getBounds(face);
  const [dx, dy, dz] = [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin];
  return Math.max(dx * dy, dy * dz, dx * dz);
}

/**
 * Reach of a flat along a direction, over the outlines of both its sides. The UV
 * bounds of a face do not give it: they follow the axes of the plane, which an
 * imported file can turn by any angle.
 */
function outlineRange(flat: DetectedFlat, direction: Vec3): Range {
  const range: Range = { min: Infinity, max: -Infinity };
  for (const face of flat.sides.flat()) {
    using outline = outerWire(face);
    for (const edge of getEdges(outline)) {
      const reach = (t: number) => vecDot(curvePointAt(edge, t), direction);
      const straight = getCurveType(edge) === 'LINE';
      range.min = Math.min(range.min, -highest((t) => -reach(t), straight));
      range.max = Math.max(range.max, highest(reach, straight));
    }
  }
  return range;
}

const CURVE_STEPS = 64;
const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** Samples that differ by less than this are a flat run, and it has no turn to look for. */
const FLAT_RUN_TOL = 1e-9;

/** Highest value on [0, 1] of a coordinate along an edge: at an end, or at a turn of the curve. */
function highest(value: (t: number) => number, straight: boolean): number {
  if (straight) return Math.max(value(0), value(1));
  const values = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => value(i / CURVE_STEPS));
  const at = (step: number) => values[step] ?? -Infinity;
  const refined = (step: number) => {
    let lo = Math.max(0, step - 1) / CURVE_STEPS;
    let hi = Math.min(CURVE_STEPS, step + 1) / CURVE_STEPS;
    while (hi - lo > 1e-6) {
      const part = (hi - lo) * GOLDEN;
      if (value(hi - part) > value(lo + part)) hi = lo + part;
      else lo = hi - part;
    }
    return value((lo + hi) / 2);
  };
  // A turn can be higher than the highest sample when it is between two lower ones.
  const turns = values
    .map((_, step) => step)
    .filter((step) => {
      const lowest = Math.min(...values.slice(Math.max(0, step - 1), step + 2));
      return (
        at(step) >= at(step - 1) &&
        at(step) >= at(step + 1) &&
        at(step) - lowest > FLAT_RUN_TOL
      );
    });
  return Math.max(...values, ...turns.map(refined));
}

interface InPlaneSize {
  long: number;
  short: number;
}

/** A face is panel-sized when it is this many times wider than the sheet is thick. */
const PANEL_RATIO = 4;
/** Relative tolerance for a width that is measured from an area and a length. */
const WIDTH_TOL = 1e-3;

/** Size of a panel-sized planar face, openings ignored, or `null` for a narrow face. */
function panelSize(face: Face, thickness: number): InPlaneSize | null {
  const outline = outlineSize(face) ?? inPlaneSize([face]);
  return outline.short > thickness * PANEL_RATIO ? outline : null;
}

function firstPanelSize(faces: Face[], thickness: number): InPlaneSize | null {
  return faces.map((face) => panelSize(face, thickness)).find((size) => size !== null) ?? null;
}

/** Size of a panel that seams divide, also when each piece of it is narrow. */
function joinedPanelSize(faces: Face[], thickness: number): InPlaneSize | null {
  if (faces.length === 1) return null;
  const joined = inPlaneSize(faces);
  return joined.short > thickness * PANEL_RATIO ? joined : null;
}

/**
 * The rim at the open end of a closed profile has an outline as wide as the part, but
 * its material is a band between the outline and one large opening, only a thickness
 * wide.
 */
function isRim(face: Face, thickness: number): boolean {
  return bandWidth(face) <= thickness * (1 + WIDTH_TOL);
}

function materialWidth(side: PanelSide): number {
  const faces = side.faces.map(({ face }) => face);
  const joined = faces.length > 1 ? inPlaneSize(faces).short : 0;
  return Math.max(joined, ...faces.map(bandWidth));
}

/**
 * Width of the band between the outline of a face and its largest opening. Many slots
 * can leave a perforated panel with as little material as a rim, so the other openings
 * count as material.
 */
function bandWidth(face: Face): number {
  const [outline, opening] = getWires(face)
    .map((wire) => ({ area: enclosedArea(wire), length: measureLength(wire) }))
    .sort((a, b) => b.area - a.area);
  if (outline === undefined || opening === undefined) {
    return (outlineSize(face) ?? inPlaneSize([face])).short;
  }
  if (!outline.length.ok || !opening.length.ok) return Infinity;
  const middle = (outline.length.value + opening.length.value) / 2;
  return (outline.area - opening.area) / middle;
}

/** Area that a planar wire encloses, or 0 when no plane face fits it. */
function enclosedArea(wire: Wire<'3D'>): number {
  if (!isClosedWire(wire) || !isPlanarWire(wire)) return 0;
  const enclosed = planarFace(wire);
  if (!enclosed.ok) return 0;
  using filled = enclosed.value;
  const area = measureArea(filled);
  return area.ok ? area.value : 0;
}

/** In-plane size of the area that a planar face's outer wire encloses. */
function outlineSize(face: Face): InPlaneSize | null {
  using wire = outerWire(face);
  if (!isPlanarWire(wire)) return null;
  const enclosed = planarFace(wire);
  if (!enclosed.ok) return null;
  using filled = enclosed.value;
  return inPlaneSize([filled]);
}

/**
 * In-plane size of a planar face, or of the faces that seams divide it into: the sides
 * of the rectangle with the same area and perimeter. Unlike a world-axis bounding box it
 * ignores orientation, and a strip of width w along any path (a merged side face tracing
 * the whole bent profile) measures w wide.
 */
function inPlaneSize(faces: Face[]): InPlaneSize {
  const areas = faces.map((face) => measureArea(face));
  const lengths = faces.flatMap((face) => getEdges(face).map((edge) => measureLength(edge)));
  if (![...areas, ...lengths].every((measured) => measured.ok)) return boundsSize(faces);
  const total = (measured: Result<number>[]) =>
    measured.reduce((sum, value) => sum + (value.ok ? value.value : 0), 0);
  const area = total(areas);
  const half = total(lengths) / 2 - seamLength(faces);
  const disc = half * half - 4 * area;
  const short = disc > 0 ? (half - Math.sqrt(disc)) / 2 : half / 2;
  return { long: half - short, short };
}

function boundsSize(faces: Face[]): InPlaneSize {
  const bounds = faces.map((face) => getBounds(face));
  const extent = (min: 'xMin' | 'yMin' | 'zMin', max: 'xMax' | 'yMax' | 'zMax') =>
    Math.max(...bounds.map((b) => b[max])) - Math.min(...bounds.map((b) => b[min]));
  const [long = 0, short = 0] = [
    extent('xMin', 'xMax'),
    extent('yMin', 'yMax'),
    extent('zMin', 'zMax'),
  ].sort((p, q) => q - p);
  return { long, short };
}

/** Length of the edges that two of the faces share. */
function seamLength(faces: Face[]): number {
  const bounds = faces.map((face) => getBounds(face));
  let length = 0;
  for (const [i, a] of faces.entries()) {
    for (const [j, b] of faces.entries()) {
      const [boundsA, boundsB] = [bounds[i], bounds[j]];
      if (j <= i || boundsA === undefined || boundsB === undefined) continue;
      if (!boundsMeet(boundsA, boundsB)) continue;
      for (const edge of sharedEdges(a, b)) {
        const measured = measureLength(edge);
        if (measured.ok) length += measured.value;
        edge.delete();
      }
    }
  }
  return length;
}

/** One side of a bend. A seam along the axis can leave it in several faces. */
interface FittedArc {
  faces: Face[];
  fit: FittedCylinder;
}

/**
 * The inner and outer faces of one bend share an axis line, differ in radius by
 * the sheet thickness, and cover the same stretch of the axis. A shared axis line
 * alone also matches separate features that happen to line up, such as matching
 * corner rounds or holes on two parallel walls.
 */
function isBendMate(a: FittedArc, b: FittedArc, thickness: number): boolean {
  if (!isCoaxial(a.fit, b.fit)) return false;
  const radiusGap = Math.abs(a.fit.radius - b.fit.radius);
  if (Math.abs(radiusGap - thickness) > thickness * 0.5 + GEOM_TOL) return false;
  return overlapAlongAxis(a, b);
}

function isCoaxial(a: FittedCylinder, b: FittedCylinder): boolean {
  return (
    Math.abs(vecDot(a.axisDir, b.axisDir)) >= 0.99 &&
    distanceToAxis(b.axisOrigin, a.axisOrigin, a.axisDir) <= GEOM_TOL * 10
  );
}

function overlapAlongAxis(a: FittedArc, b: FittedArc): boolean {
  const [ra, rb] = [a, b].map(({ faces }) =>
    faces
      .map((face) => axialRange(face, a.fit.axisDir))
      .reduce((p, q) => ({ min: Math.min(p.min, q.min), max: Math.max(p.max, q.max) }))
  ) as [Range, Range];
  return Math.min(ra.max, rb.max) - Math.max(ra.min, rb.min) > GEOM_TOL;
}

/** True for two pieces of one cylinder with a seam between them. */
function isNextArc(a: FittedArc, b: FittedArc): boolean {
  return (
    isCoaxial(a.fit, b.fit) &&
    Math.abs(a.fit.radius - b.fit.radius) <= GEOM_TOL * 10 &&
    overlapAlongAxis(a, b) &&
    a.faces.some((face) => b.faces.some((other) => facesShareEdge(face, other)))
  );
}

function joinArcs(pieces: FittedArc[]): FittedArc[] {
  return pieces.reduce<FittedArc[]>((arcs, piece) => {
    const next = arcs.filter((arc) => isNextArc(arc, piece));
    if (next.length === 0) return [...arcs, piece];
    const faces = [...next, piece].flatMap((arc) => arc.faces);
    const fit = { ...piece.fit, angleSpan: coveredAngle(faces, piece.fit) };
    return [...arcs.filter((arc) => !next.includes(arc)), { faces, fit }];
  }, []);
}

/**
 * Pair cylindrical faces into bends: each bend has an inner + outer coaxial face
 * (same axis, radii a thickness apart) or, failing a pair, a single fitted face. When a
 * seam divides one side only, the pieces of that side all go with the whole face.
 */
function pairBends(cyl: Face[], thickness: number, warnings: SheetMetalWarning[]): DetectedBend[] {
  const pieces: FittedArc[] = [];
  for (const face of cyl) {
    const fit = fitCylinder(face);
    if (fit === null) {
      warnings.push({
        code: 'UNSUPPORTED_FACE',
        message: 'a cylindrical face did not fit a cylinder within tolerance; the bend is ignored',
      });
      continue;
    }
    pieces.push({ faces: [face], fit });
  }

  const fitted = joinArcs(pieces);
  const groups: FittedArc[][] = [];
  const left = new Set(fitted);
  for (const a of fitted) {
    if (!left.delete(a)) continue;
    const mate = [...left].find((b) => isBendMate(a, b, thickness));
    if (mate !== undefined) {
      left.delete(mate);
      groups.push([a, mate]);
      continue;
    }
    const whole = groups.find((group) => group.some((b) => isBendMate(a, b, thickness)));
    if (whole === undefined) groups.push([a]);
    else whole.push(a);
  }

  return groups.map((group, i) => {
    const [first, ...others] = [...group].sort((a, b) => a.fit.radius - b.fit.radius);
    const inner = (first as FittedArc).fit;
    const fit = others.reduce(
      (widest, { fit: next }) =>
        next.angleSpan > widest.angleSpan * (1 + FIT_RESIDUAL_TOL) ? next : widest,
      inner
    );
    return {
      id: `bend-${i}`,
      faces: group.flatMap(({ faces }) => faces),
      fit,
      innerRadius: inner.radius,
      angleDeg: (fit.angleSpan * 180) / Math.PI,
      spans: mergeRanges(
        group.flatMap(({ faces }) => faces.map((face) => axialRange(face, fit.axisDir)))
      ),
    };
  });
}

interface BendGraphEdge {
  bend: DetectedBend;
  flats: [number, number];
}

interface BendGraph {
  edges: BendGraphEdge[];
}

/**
 * Connect bends to the flats they touch: a bend's cylindrical face shares edges
 * with exactly the two flats tangent to it. A bend that touches fewer than two
 * detected flats is dropped (it is a free rim); more than two is ambiguous and
 * warned. Bends on one axis between the same two flats are one bend in parts, as two
 * flanges end to end or a relief notch leave it. Spanning-tree / seam handling happens
 * in {@link layoutForeign}.
 */
function buildBendGraph(
  flats: DetectedFlat[],
  bends: DetectedBend[],
  warnings: SheetMetalWarning[]
): BendGraph {
  const edges: BendGraphEdge[] = [];
  for (const bend of bends) {
    const touching: number[] = [];
    for (let fi = 0; fi < flats.length; fi += 1) {
      const flat = flats[fi];
      if (flat === undefined) continue;
      if (bendTouchesFlat(bend, flat)) touching.push(fi);
    }
    if (touching.length < 2) {
      if (flats.some((flat) => goesThroughFlat(bend, flat))) continue;
      warnings.push({
        code: 'DETECTION_INCOMPLETE',
        message: `bend '${bend.id}' connects ${touching.length} flats (expected 2); ignored`,
        featureId: bend.id,
      });
      continue;
    }
    if (touching.length > 2) {
      warnings.push({
        code: 'DETECTION_INCOMPLETE',
        message: `bend '${bend.id}' touches ${touching.length} flats; using the first two`,
        featureId: bend.id,
      });
    }
    const joined: [number, number] = [touching[0] as number, touching[1] as number];
    const same = edges.find(
      (e) => e.flats[0] === joined[0] && e.flats[1] === joined[1] && isSameBend(e.bend, bend)
    );
    if (same === undefined) edges.push({ bend, flats: joined });
    else same.bend = withPart(same.bend, bend);
  }
  return { edges };
}

function isSameBend(a: DetectedBend, b: DetectedBend): boolean {
  return isCoaxial(a.fit, b.fit) && Math.abs(a.innerRadius - b.innerRadius) <= GEOM_TOL * 10;
}

function withPart(bend: DetectedBend, part: DetectedBend): DetectedBend {
  const opposed = vecDot(bend.fit.axisDir, part.fit.axisDir) < 0;
  const spans = opposed ? part.spans.map(({ min, max }) => ({ min: -max, max: -min })) : part.spans;
  return {
    ...bend,
    faces: [...bend.faces, ...part.faces],
    spans: mergeRanges([...bend.spans, ...spans]),
  };
}

/** The ranges in order, with those that touch or overlap made into one. */
function mergeRanges(ranges: Range[]): Range[] {
  const merged: Range[] = [];
  for (const { min, max } of [...ranges].sort((a, b) => a.min - b.min)) {
    const last = merged[merged.length - 1];
    if (last === undefined || min > last.max + GEOM_TOL) merged.push({ min, max });
    else last.max = Math.max(last.max, max);
  }
  return merged;
}

/**
 * True for a cylinder that goes through the sheet: a round hole, the end of an
 * obround slot or a rounded corner of the outline. Its axis is along the flat normal,
 * and it meets both sides of the panel. A boss or a blind recess meets one side only,
 * so it keeps its warning.
 */
function goesThroughFlat(bend: DetectedBend, flat: DetectedFlat): boolean {
  if (Math.abs(vecDot(bend.fit.axisDir, flat.normal)) <= 0.99) return false;
  return bend.faces.some((bf) =>
    flat.sides.every((side) => side.some((face) => facesShareEdge(bf, face)))
  );
}

/**
 * True if the bend runs out into the flat. Its axis then lies in the plane of the flat,
 * which tells the flat from the end cap that closes the bend: that one is square to the
 * axis, but it shares an edge with the bend too.
 */
function bendTouchesFlat(bend: DetectedBend, flat: DetectedFlat): boolean {
  if (Math.abs(vecDot(bend.fit.axisDir, flat.normal)) > 0.1) return false;
  return flat.sides.some((side) =>
    side.some((face) => bend.faces.some((bf) => facesShareEdge(bf, face)))
  );
}

/** True if two faces share an edge. `sharedEdges` returns handles that the caller owns. */
function facesShareEdge(a: Face, b: Face): boolean {
  const edges = sharedEdges(a, b);
  for (const edge of edges) edge.delete();
  return edges.length > 0;
}

/** A pad, a pocket or a thicker wall is material that a flat pattern does not show. */
function warnOffThickness(
  flat: DetectedFlat,
  thickness: number,
  warnings: SheetMetalWarning[]
): void {
  const other = flat.depths.find((depth) => Math.abs(depth - thickness) > thickness * DEPTH_TOL);
  if (other === undefined) return;
  warnings.push({
    code: 'DETECTION_INCOMPLETE',
    message: `${flat.id} is ${other.toFixed(3)} thick in one part, and the sheet thickness is ${thickness.toFixed(3)}; the pattern does not show the difference`,
  });
}

interface ForeignLayout {
  pattern: FlatPattern;
  report: BendReport;
  warnings: SheetMetalWarning[];
  /** Volume of the flats and the bends in the layout. */
  material: number;
}

function flatMaterial({ area, depths }: DetectedFlat, thickness: number): number {
  const total = depths.reduce((sum, depth) => sum + depth, 0);
  return area * (depths.length > 0 ? total / depths.length : thickness);
}

function bendMaterial({ fit, innerRadius, spans }: DetectedBend, thickness: number): number {
  const span = spans.reduce((sum, { min, max }) => sum + max - min, 0);
  return fit.angleSpan * (innerRadius + thickness / 2) * thickness * span;
}

/**
 * The first flat of the bend-joined group with the largest total area. The two walls
 * of a slot or of a narrow frame also pass for a flat when they are about a thickness
 * apart, and such a sliver can come before the panels in the face order.
 */
function pickRoot(flats: DetectedFlat[], adjacency: Map<number, BendGraphEdge[]>): number {
  const seen = new Set<number>();
  let root = 0;
  let largest = 0;
  for (const start of flats.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [start];
    let area = 0;
    for (const i of group) {
      area += flats[i]?.area ?? 0;
      for (const next of (adjacency.get(i) ?? []).flatMap((e) => e.flats)) {
        if (seen.has(next)) continue;
        seen.add(next);
        group.push(next);
      }
    }
    if (area > largest * (1 + GEOM_TOL)) {
      largest = area;
      root = start;
    }
  }
  return root;
}

/**
 * Lay out detected flats into the developed plane. A spanning tree over the bend
 * graph (BFS from {@link pickRoot}) places each flat as a rectangle and each tree bend as a
 * developed strip; non-tree bends become seam cuts (warned). The developed area
 * is the sum of the placed flats' mid-surface areas plus each developed-strip area,
 * computed directly from detected geometry. A flat that no chain of bends joins to
 * the root has no place in the layout, so it is left out of both (warned if it is
 * panel-sized). Bend direction is read from the cylinder centre relative to the
 * parent flat's outward normal.
 */
function layoutForeign(
  flats: DetectedFlat[],
  graph: BendGraph,
  thickness: number,
  kFactor: number,
  warnings: SheetMetalWarning[]
): Result<ForeignLayout> {
  const adjacency = new Map<number, BendGraphEdge[]>();
  for (let i = 0; i < flats.length; i += 1) adjacency.set(i, []);
  for (const e of graph.edges) {
    adjacency.get(e.flats[0])?.push(e);
    adjacency.get(e.flats[1])?.push(e);
  }

  const rootIndex = pickRoot(flats, adjacency);
  const visited = new Set<number>([rootIndex]);
  const treeEdges = new Set<BendGraphEdge>();
  const treeBends: { edge: BendGraphEdge; parent: number; child: number }[] = [];
  const queue: number[] = [rootIndex];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === undefined) break;
    for (const e of adjacency.get(cur) ?? []) {
      if (treeEdges.has(e)) continue;
      const next = e.flats[0] === cur ? e.flats[1] : e.flats[0];
      if (visited.has(next)) continue;
      visited.add(next);
      treeEdges.add(e);
      treeBends.push({ edge: e, parent: cur, child: next });
      queue.push(next);
    }
  }

  for (const e of graph.edges) {
    if (treeEdges.has(e) || !visited.has(e.flats[0])) continue;
    warnings.push({
      code: 'SEAM_CUT',
      message: `closed profile: bend '${e.bend.id}' becomes a seam cut`,
      featureId: e.bend.id,
    });
  }

  for (const [i, flat] of flats.entries()) {
    if (visited.has(i)) {
      warnOffThickness(flat, thickness, warnings);
      continue;
    }
    const [front, back] = flat.sides;
    const size =
      joinedPanelSize(front, thickness) ??
      joinedPanelSize(back, thickness) ??
      firstPanelSize([...front, ...back], thickness);
    if (size === null) continue;
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message: `no bend joins ${flat.id} (${size.long.toFixed(1)}×${size.short.toFixed(1)}) to ${flats[rootIndex]?.id}; it is left out of the layout and the developed area`,
    });
  }

  // 2D placement: develop each flat into the plane preserving its real fold
  // direction (perpendicular to the bend axis), so an L-bracket lays out L-shaped,
  // not collapsed into a straight chain. Each placed flat carries a consistent
  // 3D→2D affine map (`m2`): a 3D point on the flat's plane maps to 2D via its
  // in-plane basis, so the bend line, edges and develop-out direction are all
  // derived in 3D then mapped to 2D — keeping signs/edges consistent. The root is
  // laid at the origin; a child is placed past its developed strip, out from the
  // shared bend line. The developed AREA is geometry-exact (Σ placed-flat mid-surface
  // areas + Σ developed-strip areas).
  const placed = new Map<number, PlacedFlat>();
  const root = flats[rootIndex] as DetectedFlat;
  const rootAxis = treeBends[0]?.edge.bend.fit.axisDir ?? perpBasis(root.normal).e1;
  const rootBasis = planeBasis(root.normal, rootAxis);
  placed.set(rootIndex, {
    flat: root,
    a: rootBasis.along,
    b: rootBasis.out,
    o3: root.center,
    o2: [0, 0],
    a2: [1, 0],
    b2: [0, 1],
  });

  let developedArea = root.area;
  let material = flatMaterial(root, thickness);

  using scope = new BuildScope();
  const bendReportRows: BendReport['bends'] = [];
  const rects: Rect2[] = [];
  const bendLines: FlatPattern['bendLines'] = [];
  rects.push(flatRect2(placed.get(rootIndex) as PlacedFlat));

  for (const tb of treeBends) {
    const bend = tb.edge.bend;
    const dev = developedLength(bend.angleDeg, thickness, { innerRadius: bend.innerRadius, kFactor }, (w) => warnings.push(w));
    if (!dev.ok) return dev;
    const parentPlace = placed.get(tb.parent);
    const parent = flats[tb.parent] as DetectedFlat;
    const child = flats[tb.child] as DetectedFlat;
    if (parentPlace === undefined) continue;
    const direction = bendDirection(bend, parent);

    const placement = placeChildFlat(parentPlace, child, bend, dev.value);
    const bendLine = segment2(placement.bendA, placement.bendB);
    if (bendLine === null) {
      warnings.push({
        code: 'DETECTION_INCOMPLETE',
        message: `bend '${bend.id}' has no length along ${parent.id} (zero span, or an axis that crosses the flat instead of lying in it); ${child.id} and the flats beyond it are left out of the layout and the developed area`,
        featureId: bend.id,
      });
      continue;
    }
    scope.register(bendLine);
    placed.set(tb.child, placement.child);

    rects.push(placement.strip);
    rects.push(flatRect2(placement.child));
    bendLines.push({
      id: bend.id,
      line: bendLine,
      angleDeg: bend.angleDeg,
      direction,
      inward: [-placement.outDir2[0], -placement.outDir2[1]],
    });
    const span = bend.spans.reduce((sum, { min, max }) => sum + max - min, 0);
    developedArea += child.area + dev.value * span;
    material += flatMaterial(child, thickness) + bendMaterial(bend, thickness);

    bendReportRows.push({
      id: bend.id,
      angleDeg: bend.angleDeg,
      radius: bend.innerRadius,
      allowance: dev.value,
      flatLength: placement.runLen,
      direction,
    });
  }

  const bbox = aabb2(rects);
  const outline = buildRectOutline2(bbox);
  if (!outline.ok) return outline;
  const [width, height] = [bbox.x1 - bbox.x0, bbox.y1 - bbox.y0];
  const missing = width * height - developedArea;
  // Too small to change the area sum. A pad gives an inner wire on its own side only.
  const hasOpening = [...visited].some((i) =>
    flats[i]?.sides.every((side) => side.some((face) => getWires(face).length > 1))
  );
  if (hasOpening || missing > GEOM_TOL * (width + height)) {
    warnings.push({
      code: 'DEVELOPMENT_APPROXIMATE',
      message: `the outline is the ${width.toFixed(1)}×${height.toFixed(1)} rectangle around the pattern, and ${missing.toFixed(1)} of its ${(width * height).toFixed(1)} area is not sheet; openings and cut-off corners are not in the outline`,
    });
  }
  for (const edge of outline.value) scope.register(edge);
  const outlineWire = wireLoop(outline.value);
  if (!outlineWire.ok) return outlineWire;

  const pattern: FlatPattern = {
    outline: outlineWire.value,
    bendLines,
    holes: [],
    formCuts: [],
    formMarkers: [],
    formHinges: [],
    loftedDevelopments: [],
    developedArea,
  };
  const report: BendReport = {
    bends: bendReportRows,
    totalFlatSize: [width, height],
  };
  for (const { bend, flats: joined } of graph.edges) {
    if (treeBends.some(({ edge }) => edge.bend === bend)) continue;
    if (joined.every((flat) => placed.has(flat))) material += bendMaterial(bend, thickness);
  }
  for (const shape of patternShapes(pattern)) scope.release(shape);
  return ok({ pattern, report, warnings, material });
}

/**
 * A placed flat: its detected geometry plus a consistent 3D→2D affine map. A 3D
 * point P on the flat's plane maps to `o2 + (P−o3)·a · a2 + (P−o3)·b · b2`, where
 * (a, b) is the flat's in-plane 3D basis and (a2, b2) the 2D images of those axes.
 */
interface PlacedFlat {
  flat: DetectedFlat;
  a: Vec3;
  b: Vec3;
  o3: Vec3;
  o2: [number, number];
  a2: [number, number];
  b2: [number, number];
}

interface Rect2 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Map a 3D in-plane point through a placed flat's affine map. */
function mapPoint(p: PlacedFlat, point: Vec3): [number, number] {
  const da = vecDot(vecSub(point, p.o3), p.a);
  const db = vecDot(vecSub(point, p.o3), p.b);
  return [p.o2[0] + da * p.a2[0] + db * p.b2[0], p.o2[1] + da * p.a2[1] + db * p.b2[1]];
}

/** 3D in-plane basis of a flat: `along` parallel to `axis`, `out` perpendicular. */
function planeBasis(normal: Vec3, axis: Vec3): { along: Vec3; out: Vec3 } {
  const proj = vecSub(axis, vecScale(normal, vecDot(axis, normal)));
  const along = vecLength(proj) > GEOM_TOL ? vecNormalize(proj) : perpBasis(normal).e1;
  const out = vecNormalize(vecCross(normal, along));
  return { along, out };
}

/** AABB rectangle of a placed flat in 2D. */
function flatRect2(p: PlacedFlat): Rect2 {
  const along = (axis: 0 | 1): Range => {
    const direction = vecAdd(vecScale(p.a, p.a2[axis]), vecScale(p.b, p.b2[axis]));
    const { min, max } = outlineRange(p.flat, direction);
    const shift = p.o2[axis] - vecDot(p.o3, direction);
    return { min: min + shift, max: max + shift };
  };
  const [x, y] = [along(0), along(1)];
  return { x0: x.min, y0: y.min, x1: x.max, y1: y.max };
}

interface ChildPlacement {
  child: PlacedFlat;
  strip: Rect2;
  bendA: [number, number];
  bendB: [number, number];
  outDir2: [number, number];
  runLen: number;
}

/**
 * Place a child flat past its developed bend strip. The child develops `out` from the
 * bend line on the side away from the material of the parent. A cylinder touches each of its two flats
 * straight below its axis, so the axis projected into a flat's plane is the bend line
 * on that flat. The bend's own range along the axis sets the ends of the line. The
 * line on the child starts at the far edge of the strip, so the two flats keep their
 * true offset along the bend. All of it is computed in 3D, then mapped to 2D through
 * the parent's affine map, so the placement holds regardless of basis sign.
 */
function placeChildFlat(
  parent: PlacedFlat,
  childFlat: DetectedFlat,
  bend: DetectedBend,
  dev: number
): ChildPlacement {
  const { axisDir, axisOrigin } = bend.fit;
  const alongAxis = (distance: number) =>
    vecAdd(axisOrigin, vecScale(axisDir, distance - vecDot(axisOrigin, axisDir)));
  const start = alongAxis(bend.spans[0]?.min ?? 0);
  const end = alongAxis(bend.spans[bend.spans.length - 1]?.max ?? 0);

  const parentNormal = parent.flat.normal;
  const lineStart = projectToPlane(start, parentNormal, parent.o3);
  const axisInPlane = vecNormalize(
    vecSub(axisDir, vecScale(parentNormal, vecDot(axisDir, parentNormal)))
  );
  const across = vecNormalize(vecCross(parentNormal, axisInPlane));
  const outDir3 = vecScale(across, -materialSide(parent.flat, bend, across));

  const bendA = mapPoint(parent, lineStart);
  const bendB = mapPoint(parent, projectToPlane(end, parentNormal, parent.o3));
  const outward = mapPoint(parent, vecAdd(lineStart, outDir3));
  const outDir2 = unit2([outward[0] - bendA[0], outward[1] - bendA[1]]);
  const along2 = unit2([bendB[0] - bendA[0], bendB[1] - bendA[1]]);

  const stripFarA: [number, number] = [bendA[0] + outDir2[0] * dev, bendA[1] + outDir2[1] * dev];
  const stripFarB: [number, number] = [bendB[0] + outDir2[0] * dev, bendB[1] + outDir2[1] * dev];
  const { out } = planeBasis(childFlat.normal, axisDir);
  const child: PlacedFlat = {
    flat: childFlat,
    a: axisInPlane,
    b: vecScale(out, materialSide(childFlat, bend, out)),
    o3: projectToPlane(start, childFlat.normal, childFlat.center),
    o2: stripFarA,
    a2: along2,
    b2: outDir2,
  };
  const strip = rectFrom([bendA, bendB, stripFarA, stripFarB]);
  return { child, strip, bendA, bendB, outDir2, runLen: inPlaneRun(childFlat, out) };
}

/** Project a point onto a plane (point `o`, unit normal `n`). */
function projectToPlane(p: Vec3, n: Vec3, o: Vec3): Vec3 {
  return vecSub(p, vecScale(n, vecDot(vecSub(p, o), n)));
}

/** In-plane run extent of a flat along `out` (perpendicular to the bend axis). */
function inPlaneRun(flat: DetectedFlat, out: Vec3): number {
  const { min, max } = outlineRange(flat, out);
  return max - min;
}

/**
 * 1 when the material of `flat` next to the bend line is on the side of `across`, else -1.
 * The centroid is only the second choice: a bend on the edge of a large opening has it
 * on the wrong side.
 */
function materialSide(flat: DetectedFlat, { fit, spans }: DetectedBend, across: Vec3): 1 | -1 {
  const { axisDir, axisOrigin } = fit;
  const faces = flat.sides.flat().map((face) => ({ face, origin: faceCenter(face) }));
  const isSheet = (point: Vec3) =>
    faces.some(({ face, origin }) => liesOnFace(face, projectToPlane(point, flat.normal, origin)));
  let votes = 0;
  for (const { min, max } of spans) {
    for (const t of [0.1, 0.5, 0.9]) {
      const along = min + t * (max - min) - vecDot(axisOrigin, axisDir);
      const onAxis = vecAdd(axisOrigin, vecScale(axisDir, along));
      votes += Number(isSheet(vecAdd(onAxis, vecScale(across, EDGE_INSET))));
      votes -= Number(isSheet(vecAdd(onAxis, vecScale(across, -EDGE_INSET))));
    }
  }
  if (votes === 0) votes = vecDot(vecSub(flat.center, axisOrigin), across);
  return votes >= 0 ? 1 : -1;
}

function unit2(v: [number, number]): [number, number] {
  const len = Math.hypot(v[0], v[1]);
  return len < 1e-12 ? [1, 0] : [v[0] / len, v[1] / len];
}

function rectFrom(pts: [number, number][]): Rect2 {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

function aabb2(rects: Rect2[]): Rect2 {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x0);
    y0 = Math.min(y0, r.y0);
    x1 = Math.max(x1, r.x1);
    y1 = Math.max(y1, r.y1);
  }
  if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  return { x0, y0, x1, y1 };
}

/** A 2D segment as an edge, or `null` when it is too short or not finite to build one. */
function segment2(a: [number, number], b: [number, number]): ReturnType<typeof line> | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!Number.isFinite(len) || len < GEOM_TOL) return null;
  return line([a[0], a[1], 0], [b[0], b[1], 0]);
}

function buildRectOutline2(b: Rect2): Result<ReturnType<typeof line>[]> {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  if (![b.x0, b.y0, b.x1, b.y1].every(Number.isFinite) || w < GEOM_TOL || h < GEOM_TOL) {
    return err(validationError('DEGENERATE_LAYOUT', `the developed outline is degenerate (${w}×${h})`));
  }
  return ok([
    line([b.x0, b.y0, 0], [b.x1, b.y0, 0]),
    line([b.x1, b.y0, 0], [b.x1, b.y1, 0]),
    line([b.x1, b.y1, 0], [b.x0, b.y1, 0]),
    line([b.x0, b.y1, 0], [b.x0, b.y0, 0]),
  ]);
}

/** Range of a face's sampled points along `axis`. */
function axialRange(face: Face, axis: Vec3): Range {
  let min = Infinity;
  let max = -Infinity;
  for (const s of sampleFace(face, 6)) {
    const a = vecDot(s.point, axis);
    min = Math.min(min, a);
    max = Math.max(max, a);
  }
  return { min, max };
}

/**
 * Bend direction: 'up' if the cylinder axis sits on the +normal side of the
 * parent flat's mid-surface, 'down' otherwise.
 */
function bendDirection(bend: DetectedBend, parent: DetectedFlat): 'up' | 'down' {
  const toAxis = vecSub(bend.fit.axisOrigin, parent.center);
  return vecDot(toAxis, parent.normal) >= 0 ? 'up' : 'down';
}

function faceNormal(face: Face): Vec3 {
  return vecNormalize(normalAt(face, faceCenter(face)));
}
