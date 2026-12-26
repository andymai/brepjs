import {
  type Result,
  type Vec3,
  type Solid,
  type Face,
  ok,
  err,
  validationError,
  getFaces,
  getEdges,
  getSurfaceType,
  pointOnSurface,
  normalAt,
  faceCenter,
  sharedEdges,
  measureArea,
  measureDistance,
  measureLength,
  outerWire,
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
import { BuildScope, patternShapes } from './internal.js';

/** Default neutral-axis K-factor for a purely geometric unfold (mid-surface). */
const DEFAULT_FOREIGN_K = 0.5;
/** Relative tolerance for the cylinder-fit residual (fraction of the radius). */
const FIT_RESIDUAL_TOL = 1e-2;
/** Absolute tolerance for matching parallel planes / coincident geometry. */
const GEOM_TOL = 1e-4;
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

  const angleSpan = angularExtent(pts2, circle.cx, circle.cy);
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

/** Angular extent (radians) spanned by 2D points about a centre. */
function angularExtent(pts: [number, number][], cx: number, cy: number): number {
  const angles = pts.map(([x, y]) => Math.atan2(y - cy, x - cx)).sort((a, b) => a - b);
  if (angles.length < 2) return 0;
  // Largest gap between consecutive sorted angles (wrapping); the span is 2π minus it.
  let maxGap = (angles[0] ?? 0) + 2 * Math.PI - (angles[angles.length - 1] ?? 0);
  for (let i = 1; i < angles.length; i += 1) {
    maxGap = Math.max(maxGap, (angles[i] ?? 0) - (angles[i - 1] ?? 0));
  }
  return 2 * Math.PI - maxGap;
}

// ---------------------------------------------------------------------------
// Foreign-solid unfold
// ---------------------------------------------------------------------------

/**
 * A detected flat panel: a pair of large parallel planar faces a thickness apart, or
 * several coplanar pairs that meet edge to edge.
 */
interface DetectedFlat {
  id: string;
  /** The two parallel planar faces (outer + inner) of each piece of the panel. */
  pieces: [Face, Face][];
  /** Mid-surface plane normal (unit). */
  normal: Vec3;
  /** Centroid of the mid-surface. */
  center: Vec3;
  /** Mid-surface area (mean of the two face areas). */
  area: number;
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
}

/**
 * Unfold an ARBITRARY imported sheet-metal solid with no feature tree, by
 * detecting its geometry numerically. The supported class is roughly-uniform-
 * thickness solids whose panels are planar and whose bends are cylindrical:
 *
 * 1. Classify faces by surface type — planar faces are panel faces, cylindrical
 *    faces are bend faces. Any other surface type is reported `UNSUPPORTED_FACE`.
 * 2. Pair the two large parallel planar faces of each flat panel (a thickness
 *    apart); pair the inner/outer cylindrical faces of each bend and fit its
 *    axis + inner radius + swept angle via {@link fitCylinder}.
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

  const planar = planarFaces.map(describePlanar);
  const thicknessResult = detectThickness(planar);
  if (!thicknessResult.ok) return thicknessResult;
  const thickness = thicknessResult.value;

  const flats = joinPieces(pairFlats(planar, thickness, warnings));
  if (flats.length === 0) {
    return err(
      validationError('NO_FLATS', 'no planar panel pairs detected; not a recognizable sheet-metal solid')
    );
  }

  const bends = pairBends(cylFaces, thickness, warnings);

  const graph = buildBendGraph(flats, bends, warnings);
  const layout = layoutForeign(flats, graph, thickness, kFactor, warnings);
  if (!layout.ok) return layout;

  return ok({ pattern: layout.value.pattern, report: layout.value.report, warnings });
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
  const n = 4;
  const candidates: Vec3[] = [center];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      candidates.push(pointOnSurface(face, (i + 0.5) / n, (j + 0.5) / n));
    }
  }
  const normal = faceNormal(face);
  const onFace = candidates.filter((p) => liesOnFace(face, p));
  const interior = onFace.length > 0 ? onFace : pointsInsideOuterEdges(face, normal);
  return { face, normal, center, interior };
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

/** True if `point` (already on the face's surface) lies within the face's trimmed boundary. */
function liesOnFace(face: Face, point: Vec3): boolean {
  using probe = vertex(point);
  const d = measureDistance(probe, face);
  return d.ok && d.value < GEOM_TOL;
}

/** Normal-direction gap between two planar faces, or `null` unless they are antiparallel. */
function antiparallelGap(a: PlanarFace, b: PlanarFace): number | null {
  if (vecDot(a.normal, b.normal) > -0.99) return null;
  return Math.abs(vecDot(vecSub(b.center, a.center), a.normal));
}

/**
 * Antiparallel faces are the two sides of one panel only if they face each other:
 * an interior point of one projects inside the other. The normal-direction gap
 * alone also matches faces that merely sit on parallel planes, e.g. a flange's end
 * cap and the adjacent flange's inner face across a corner. Their gap is the bend's
 * inner radius, which passes for the sheet thickness as T approaches or exceeds R.
 */
function facesOppose(a: PlanarFace, b: PlanarFace): boolean {
  return (
    b.interior.some((p) => liesOnFace(a.face, projectToPlane(p, a.normal, a.center))) ||
    a.interior.some((p) => liesOnFace(b.face, projectToPlane(p, b.normal, b.center)))
  );
}

/**
 * Detect the sheet thickness as the smallest gap between two antiparallel planar
 * faces that oppose each other (the two faces of one flat panel).
 */
function detectThickness(planar: PlanarFace[]): Result<number> {
  const pairs: { gap: number; a: PlanarFace; b: PlanarFace }[] = [];
  for (let i = 0; i < planar.length; i += 1) {
    for (let j = i + 1; j < planar.length; j += 1) {
      const a = planar[i];
      const b = planar[j];
      if (a === undefined || b === undefined) continue;
      const gap = antiparallelGap(a, b);
      if (gap !== null && gap > GEOM_TOL) pairs.push({ gap, a, b });
    }
  }
  pairs.sort((p, q) => p.gap - q.gap);
  const thinnest = pairs.find((p) => facesOppose(p.a, p.b));
  if (thinnest === undefined) {
    return err(validationError('NO_THICKNESS', 'could not detect a sheet thickness (no opposed planar pair)'));
  }
  return ok(thinnest.gap);
}

/** Unused face opposing `a` whose gap is nearest the sheet thickness, within tolerance. */
function bestOpposedPartner(
  planar: PlanarFace[],
  i: number,
  thickness: number,
  used: Set<number>
): number | null {
  const a = planar[i];
  if (a === undefined) return null;
  const candidates: { j: number; e: number }[] = [];
  for (let j = 0; j < planar.length; j += 1) {
    const b = planar[j];
    if (j === i || used.has(j) || b === undefined) continue;
    const gap = antiparallelGap(a, b);
    if (gap === null) continue;
    const e = Math.abs(gap - thickness);
    if (e <= thickness * 0.5 + GEOM_TOL) candidates.push({ j, e });
  }
  candidates.sort((p, q) => p.e - q.e);
  const match = candidates.find((c) => {
    const b = planar[c.j];
    return b !== undefined && facesOppose(a, b);
  });
  return match === undefined ? null : match.j;
}

/**
 * Pair planar faces into flat panels: each panel is two antiparallel faces a
 * `thickness` apart that oppose each other. Greedy nearest-match by gap.
 */
function pairFlats(
  planar: PlanarFace[],
  thickness: number,
  warnings: SheetMetalWarning[]
): DetectedFlat[] {
  const used = new Set<number>();
  const flats: DetectedFlat[] = [];
  for (let i = 0; i < planar.length; i += 1) {
    if (used.has(i)) continue;
    const pa = planar[i];
    if (pa === undefined) continue;
    const fa = pa.face;
    const best = bestOpposedPartner(planar, i, thickness, used);
    if (best === null) {
      // No usable antiparallel partner at the sheet thickness. A bend-edge cap or
      // rim band is plate-thin in one in-plane direction (≈ thickness) — expected,
      // skip quietly. A face that is wide in BOTH in-plane directions is a real
      // panel; dropping it means non-uniform thickness or unrecognised topology, so
      // flag it. (Area alone can't tell them apart — a long rim is large by area.)
      const size = isRim(fa, thickness) ? null : panelSize(fa, thickness);
      if (size !== null) {
        warnings.push({
          code: 'DETECTION_INCOMPLETE',
          message: `a panel-sized planar face (${size.long.toFixed(1)}×${size.short.toFixed(1)}) has no opposite face at the sheet thickness ${thickness.toFixed(3)}; omitted (possible non-uniform thickness)`,
        });
      }
      continue;
    }
    const pb = planar[best];
    if (pb === undefined) continue;
    const fb = pb.face;
    used.add(i);
    used.add(best);
    const areaA = measureArea(fa);
    const areaB = measureArea(fb);
    let area: number;
    if (areaA.ok && areaB.ok) area = (areaA.value + areaB.value) / 2;
    else if (areaA.ok) area = areaA.value;
    else if (areaB.ok) area = areaB.value;
    else {
      // Neither face area is measurable: fall back to the panel's bounding-box
      // footprint so developedArea isn't silently zero, and flag the estimate.
      const b = getBounds(fa);
      const dx = b.xMax - b.xMin;
      const dy = b.yMax - b.yMin;
      const dz = b.zMax - b.zMin;
      area = Math.max(dx * dy, dy * dz, dx * dz);
      warnings.push({
        code: 'DETECTION_INCOMPLETE',
        message: `flat-${flats.length}: face area unmeasurable; using a bounding-box estimate (${area.toFixed(2)})`,
      });
    }
    flats.push({
      id: `flat-${flats.length}`,
      pieces: [[fa, fb]],
      normal: pa.normal,
      center: vecScale(vecAdd(pa.center, pb.center), 0.5),
      area,
    });
  }
  if (flats.length === 0 && planar.length > 0) {
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message: 'no parallel planar face pairs matched the detected thickness; the part may have non-uniform thickness',
    });
  }
  return flats;
}

/**
 * Join the flats that are pieces of one panel. A boolean can leave the seam between two
 * coplanar bodies in the solid, and then no bend connects the faces on its two sides.
 */
function joinPieces(flats: DetectedFlat[]): DetectedFlat[] {
  const rest = new Set(flats);
  const joined: DetectedFlat[] = [];
  for (const first of rest) {
    rest.delete(first);
    const group = [first];
    for (const piece of group) {
      for (const other of rest) {
        if (!isSamePanel(piece, other)) continue;
        rest.delete(other);
        group.push(other);
      }
    }
    if (group.length === 1) {
      joined.push(first);
      continue;
    }
    const area = group.reduce((sum, flat) => sum + flat.area, 0);
    const center = group.reduce<Vec3>(
      (sum, flat) => vecAdd(sum, vecScale(flat.center, flat.area / area)),
      [0, 0, 0]
    );
    joined.push({ ...first, pieces: group.flatMap((flat) => flat.pieces), center, area });
  }
  return joined;
}

/** Two parallel faces that share an edge lie in one plane. */
function isSamePanel(a: DetectedFlat, b: DetectedFlat): boolean {
  if (vecLength(vecCross(a.normal, b.normal)) > GEOM_TOL) return false;
  return a.pieces.flat().some((fa) => b.pieces.flat().some((fb) => facesShareEdge(fa, fb)));
}

/** Points on one side of a flat, over all its pieces. */
function sampleFlat(flat: DetectedFlat): Sample[] {
  return flat.pieces.flatMap(([side]) => sampleFace(side, 4));
}

interface InPlaneSize {
  long: number;
  short: number;
}

/** Size of a panel-sized planar face, openings ignored, or `null` for a narrow face. */
function panelSize(face: Face, thickness: number): InPlaneSize | null {
  const outline = outlineSize(face) ?? inPlaneSize(face);
  return outline.short > thickness * 4 ? outline : null;
}

/**
 * The rim at the open end of a closed profile has an outline as wide as the part, but
 * its material is only a thickness wide.
 */
function isRim(face: Face, thickness: number): boolean {
  return inPlaneSize(face).short <= thickness * 2;
}

/** In-plane size of the area that a planar face's outer wire encloses. */
function outlineSize(face: Face): InPlaneSize | null {
  using wire = outerWire(face);
  if (!isPlanarWire(wire)) return null;
  const enclosed = planarFace(wire);
  if (!enclosed.ok) return null;
  using filled = enclosed.value;
  return inPlaneSize(filled);
}

/**
 * In-plane size of a planar face: the sides of the rectangle with the same area
 * and perimeter. Unlike a world-axis bounding box it ignores orientation, and a
 * strip of width w along any path (a merged side face tracing the whole bent
 * profile) measures w wide.
 */
function inPlaneSize(face: Face): InPlaneSize {
  const area = measureArea(face);
  let perimeter = 0;
  let measured = area.ok;
  for (const edge of getEdges(face)) {
    const len = measureLength(edge);
    if (len.ok) perimeter += len.value;
    else measured = false;
  }
  if (!measured || !area.ok) {
    const b = getBounds(face);
    const ext = [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin].sort((p, q) => q - p);
    return { long: ext[0] ?? 0, short: ext[1] ?? 0 };
  }
  const half = perimeter / 2;
  const disc = half * half - 4 * area.value;
  const short = disc > 0 ? (half - Math.sqrt(disc)) / 2 : half / 2;
  return { long: half - short, short };
}

interface FittedFace {
  face: Face;
  fit: FittedCylinder;
}

/**
 * The inner and outer faces of one bend share an axis line, differ in radius by
 * the sheet thickness, and cover the same stretch of the axis. A shared axis line
 * alone also matches separate features that happen to line up, such as matching
 * corner rounds or holes on two parallel walls.
 */
function isBendMate(a: FittedFace, b: FittedFace, thickness: number): boolean {
  const axis = a.fit.axisDir;
  if (Math.abs(vecDot(axis, b.fit.axisDir)) < 0.99) return false;
  if (distanceToAxis(b.fit.axisOrigin, a.fit.axisOrigin, axis) > GEOM_TOL * 10) return false;
  const radiusGap = Math.abs(a.fit.radius - b.fit.radius);
  if (Math.abs(radiusGap - thickness) > thickness * 0.5 + GEOM_TOL) return false;
  const ra = axialRange(a.face, axis);
  const rb = axialRange(b.face, axis);
  return Math.min(ra.max, rb.max) - Math.max(ra.min, rb.min) > GEOM_TOL;
}

/**
 * Pair cylindrical faces into bends: each bend has an inner + outer coaxial face
 * (same axis, radii a thickness apart) or, failing a pair, a single fitted face.
 */
function pairBends(cyl: Face[], thickness: number, warnings: SheetMetalWarning[]): DetectedBend[] {
  const fitted: FittedFace[] = [];
  for (const face of cyl) {
    const fit = fitCylinder(face);
    if (fit === null) {
      warnings.push({
        code: 'UNSUPPORTED_FACE',
        message: 'a cylindrical face did not fit a cylinder within tolerance; the bend is ignored',
      });
      continue;
    }
    fitted.push({ face, fit });
  }

  const used = new Set<number>();
  const bends: DetectedBend[] = [];
  for (let i = 0; i < fitted.length; i += 1) {
    if (used.has(i)) continue;
    const a = fitted[i];
    if (a === undefined) continue;
    let mate = -1;
    for (let j = i + 1; j < fitted.length; j += 1) {
      if (used.has(j)) continue;
      const b = fitted[j];
      if (b === undefined || !isBendMate(a, b, thickness)) continue;
      mate = j;
      break;
    }
    const faces: Face[] = [a.face];
    let innerRadius = a.fit.radius;
    let fit = a.fit;
    if (mate >= 0) {
      const b = fitted[mate] as FittedFace;
      faces.push(b.face);
      innerRadius = Math.min(a.fit.radius, b.fit.radius);
      fit = a.fit.radius <= b.fit.radius ? a.fit : b.fit;
      used.add(mate);
    }
    used.add(i);
    bends.push({
      id: `bend-${bends.length}`,
      faces,
      fit,
      innerRadius,
      angleDeg: (fit.angleSpan * 180) / Math.PI,
    });
  }
  return bends;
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
 * warned. Spanning-tree / seam handling happens in {@link layoutForeign}.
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
      const [only] = touching;
      const flat = only !== undefined ? flats[only] : undefined;
      if (flat !== undefined && goesThroughFlat(bend, flat)) continue;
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
    edges.push({ bend, flats: [touching[0] as number, touching[1] as number] });
  }
  return { edges };
}

/**
 * True for a cylinder that goes through the sheet: a round hole, the end of an
 * obround slot or a rounded corner of the outline. A bend axis lies in the plane
 * of its flats; this axis is along the flat normal, and the cylinder meets both
 * faces of the panel. A boss or a blind recess meets one face only, so it keeps
 * its warning.
 */
function goesThroughFlat(bend: DetectedBend, flat: DetectedFlat): boolean {
  if (Math.abs(vecDot(bend.fit.axisDir, flat.normal)) <= 0.99) return false;
  return flat.pieces.some((sides) =>
    sides.every((side) => bend.faces.some((bf) => facesShareEdge(bf, side)))
  );
}

/** True if any of the bend's faces shares an edge with either face of the flat. */
function bendTouchesFlat(bend: DetectedBend, flat: DetectedFlat): boolean {
  for (const bf of bend.faces) {
    for (const ff of flat.pieces.flat()) {
      if (facesShareEdge(bf, ff)) return true;
    }
  }
  return false;
}

/** True if two faces share an edge. `sharedEdges` returns handles that the caller owns. */
function facesShareEdge(a: Face, b: Face): boolean {
  const edges = sharedEdges(a, b);
  for (const edge of edges) edge.delete();
  return edges.length > 0;
}

interface ForeignLayout {
  pattern: FlatPattern;
  report: BendReport;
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
    if (area > largest + GEOM_TOL) {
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
    if (visited.has(i)) continue;
    const size = flat.pieces.map(([side]) => panelSize(side, thickness)).find((s) => s !== null);
    if (size === undefined) continue;
    warnings.push({
      code: 'DETECTION_INCOMPLETE',
      message: `no bend joins ${flat.id} (${size.long.toFixed(1)}×${size.short.toFixed(1)}) to ${flats[rootIndex]?.id}; it is left out of the layout and the developed area`,
    });
  }

  // Each bend's strip width = the bend cylinder's axial extent (its span).
  const bendSpan = new Map<DetectedBend, number>();
  for (const e of graph.edges) bendSpan.set(e.bend, bendAxialExtent(e.bend));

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
    const axis = bend.fit.axisDir;
    const span = bendSpan.get(bend) ?? bendAxialExtent(bend);

    const placement = placeChildFlat(parentPlace, child, bend, axis, span, dev.value);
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
    developedArea += child.area + dev.value * span;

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
    totalFlatSize: [bbox.x1 - bbox.x0, bbox.y1 - bbox.y0],
  };
  for (const shape of patternShapes(pattern)) scope.release(shape);
  return ok({ pattern, report });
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

/** AABB rectangle of a placed flat in 2D (mapping its mid-surface sample corners). */
function flatRect2(p: PlacedFlat): Rect2 {
  const samples = sampleFlat(p.flat);
  const pts2 = samples.map((s) => mapPoint(p, s.point));
  return rectFrom(pts2);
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
 * Place a child flat past its developed bend strip. The shared bend line is the
 * bend axis projected into the parent's plane; the child develops `out` from it on
 * the side away from the parent. Both the bend line and the develop-out direction
 * are computed in 3D then mapped to 2D through the parent's affine map, so the 2D
 * placement stays consistent with the real geometry regardless of basis sign.
 */
function placeChildFlat(
  parent: PlacedFlat,
  childFlat: DetectedFlat,
  bend: DetectedBend,
  axis: Vec3,
  span: number,
  dev: number
): ChildPlacement {
  // In-plane bend axis direction (the strip-width direction).
  const axisInPlane = vecNormalize(
    vecSub(axis, vecScale(parent.flat.normal, vecDot(axis, parent.flat.normal)))
  );
  // The shared bend line is where the bend meets the parent: the bend axis line
  // projected onto the parent plane, positioned over the parent/child along-axis
  // overlap (the fit's axial origin is arbitrary, so the line is placed by the
  // parent's footprint, not the fit point). Its mid-point along the axis is the
  // centre of the parent footprint along the axis; it spans `span` (the bend's
  // axial extent).
  const axisLineMid = projectToPlane(bend.fit.axisOrigin, parent.flat.normal, parent.o3);
  const lineMid = parentFootprintCentreAlong(parent, axisInPlane, axisLineMid);
  const toBend = vecSub(axisLineMid, parent.flat.center);
  let outDir3 = vecSub(toBend, vecScale(axisInPlane, vecDot(toBend, axisInPlane)));
  if (vecLength(outDir3) < GEOM_TOL) outDir3 = vecNormalize(vecCross(parent.flat.normal, axisInPlane));
  else outDir3 = vecNormalize(outDir3);

  const bend3A = vecSub(lineMid, vecScale(axisInPlane, span / 2));
  const bend3B = vecAdd(lineMid, vecScale(axisInPlane, span / 2));
  const bendA = mapPoint(parent, bend3A);
  const bendB = mapPoint(parent, bend3B);

  // 2D develop-out direction = image of `outDir3`; 2D along = image of axisInPlane.
  const outBase2 = mapPoint(parent, vecAdd(lineMid, outDir3));
  const lineMid2 = mapPoint(parent, lineMid);
  const outDir2 = unit2([outBase2[0] - lineMid2[0], outBase2[1] - lineMid2[1]]);
  const along2 = unit2([bendB[0] - bendA[0], bendB[1] - bendA[1]]);

  const stripFarA: [number, number] = [bendA[0] + outDir2[0] * dev, bendA[1] + outDir2[1] * dev];
  const childBasis = planeBasis(childFlat.normal, axis);
  const runLen = inPlaneRun(childFlat, childBasis.out);

  // The child's 2D frame: origin maps the child corner that develops onto
  // `stripFarA` — the corner at minimum bend-axis position (the bend-line start)
  // and minimum run (nearest the bend). `a2`=along2, `b2`=outDir2. Its 3D basis
  // `a`=axisInPlane (shared bend axis, oriented to match `along2`), `b`=child run
  // direction pointing away from the bend.
  const childRunDir = runDirectionAway(childFlat, childBasis.out, bend.fit.axisOrigin);
  const child: PlacedFlat = {
    flat: childFlat,
    a: axisInPlane,
    b: childRunDir,
    o3: childNearCorner(childFlat, axisInPlane, childRunDir),
    o2: stripFarA,
    a2: along2,
    b2: outDir2,
  };
  const stripFarB: [number, number] = [bendB[0] + outDir2[0] * dev, bendB[1] + outDir2[1] * dev];
  const strip = rectFrom([bendA, bendB, stripFarA, stripFarB]);
  return { child, strip, bendA, bendB, outDir2, runLen };
}

/** Project a point onto a plane (point `o`, unit normal `n`). */
function projectToPlane(p: Vec3, n: Vec3, o: Vec3): Vec3 {
  return vecSub(p, vecScale(n, vecDot(vecSub(p, o), n)));
}

/**
 * A point on the parent plane at the centre of the parent's footprint along the
 * bend axis, keeping the bend's out-position (so the bend line sits on the parent's
 * edge but is centred over the parent's along-extent). This pins the bend line to
 * the parent footprint rather than the fit's arbitrary axial origin.
 */
function parentFootprintCentreAlong(parent: PlacedFlat, axisInPlane: Vec3, axisRef: Vec3): Vec3 {
  const samples = sampleFlat(parent.flat);
  let min = Infinity;
  let max = -Infinity;
  for (const s of samples) {
    const v = vecDot(s.point, axisInPlane);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const mid = (min + max) / 2;
  const refAlong = vecDot(axisRef, axisInPlane);
  return vecAdd(axisRef, vecScale(axisInPlane, mid - refAlong));
}

/** In-plane run extent of a flat along `out` (perpendicular to the bend axis). */
function inPlaneRun(flat: DetectedFlat, out: Vec3): number {
  const samples = sampleFlat(flat);
  let min = Infinity;
  let max = -Infinity;
  for (const s of samples) {
    const v = vecDot(s.point, out);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return Number.isFinite(max - min) ? max - min : 0;
}

/** Run direction of a child flat pointing away from the bend axis. */
function runDirectionAway(flat: DetectedFlat, out: Vec3, axisOrigin: Vec3): Vec3 {
  const toCenter = vecSub(flat.center, axisOrigin);
  return vecDot(toCenter, out) >= 0 ? out : vecScale(out, -1);
}

/**
 * The child corner that develops onto the strip-far near point: minimum along the
 * (oriented) bend axis and minimum along the run (nearest the bend). Searched over
 * the in-plane bounds so `(P−o3)·a ∈ [0, span]` and `(P−o3)·b ∈ [0, runLen]`.
 */
function childNearCorner(flat: DetectedFlat, axis: Vec3, run: Vec3): Vec3 {
  const samples = sampleFlat(flat);
  let minAxis = Infinity;
  let minRun = Infinity;
  for (const s of samples) {
    minAxis = Math.min(minAxis, vecDot(s.point, axis));
    minRun = Math.min(minRun, vecDot(s.point, run));
  }
  // Reconstruct the corner in the plane: shift a reference sample to the
  // (minAxis, minRun) coordinates so `(P−corner)·axis ∈ [0, span]` and
  // `(P−corner)·run ∈ [0, runLen]` over the flat.
  const ref = samples[0]?.point ?? flat.center;
  const da = minAxis - vecDot(ref, axis);
  const db = minRun - vecDot(ref, run);
  return vecAdd(vecAdd(ref, vecScale(axis, da)), vecScale(run, db));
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
function axialRange(face: Face, axis: Vec3): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const s of sampleFace(face, 6)) {
    const a = vecDot(s.point, axis);
    min = Math.min(min, a);
    max = Math.max(max, a);
  }
  return { min, max };
}

/** Axial extent of a bend (its cylindrical face span along the fitted axis). */
function bendAxialExtent(bend: DetectedBend): number {
  const face = bend.faces[0];
  if (face === undefined) return 0;
  const { min, max } = axialRange(face, bend.fit.axisDir);
  return Number.isFinite(max - min) ? max - min : 0;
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
