import type { AnyShape, Edge, Face, Solid } from 'brepjs';
import type { BrepNs } from './brepjsRuntime.js';
import type { BodyInfo, BodyRelation, BoreInfo, VerifyManufacturability } from './report.js';

// Deterministic, render-free metrics that inform the design judge (see bench/blind-judge.md). Computed
// only on demand (CLI `--metrics`) so the author's hot `--check` loop is untouched. The headline signal
// is the per-body interference matrix: it tells the judge how many distinct bodies a part has and which
// touch, overlap, nest or sit apart — the assembly-relationship read that an exterior render is blind to. The
// kernel's contact primitive (`checkInterference`, which already does AABB pre-rejection) is reused; we
// drive the pair loop ourselves only to enforce a wall-clock budget (BRepExtrema distance is slow on
// high-face parts like gears, and the report must never hang).

interface Metrics {
  bodies?: BodyInfo[];
  bodyRelations?: BodyRelation[];
  manufacturability: VerifyManufacturability;
}

type Bounds = NonNullable<BodyInfo['bounds']>;

const RELATION_BUDGET_MS = 15_000;
// Above this body count the pair matrix is skipped wholesale (recorded as truncated) — BIM-scale
// assemblies would otherwise spend minutes in pairwise distance with little judge value.
const MAX_BODIES = 24;
// A body below this volume (mm³) is treated as a degenerate sliver — a conservative hard violation.
const VOL_EPS = 1e-9;
// A cylindrical face counts as a real bore/shaft (not a fillet strip) only above this angular extent
// (radians): a drilled bore sweeps ~2π, a corner/edge fillet only ~π/2. Empirically separates them.
const SUBSTANTIAL_USPAN = 2.5;
// Outward-material-normal · radial < -this ⇒ the wall faces the axis (an internal bore). A
// boss/shaft wall faces away (≈ +1), a bore wall faces in (≈ -1), so 0.5 is a safe split.
// occt-wasm's surfaceNormal is already orientation-aware, so no manual face-orientation flip.
const BORE_DOT = 0.5;
// Two faces lie on one cylinder when axis and radius agree within this fraction of the radius.
const SAME_CYLINDER_TOL = 1e-4;

type V3 = readonly [number, number, number];
const v3sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const v3dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const v3scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const v3unit = (a: V3): V3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

function diagonalOf(boundsList: readonly Bounds[]): number {
  if (boundsList.length === 0) return 1;
  const u = {
    xMin: Math.min(...boundsList.map((b) => b.xMin)),
    yMin: Math.min(...boundsList.map((b) => b.yMin)),
    zMin: Math.min(...boundsList.map((b) => b.zMin)),
    xMax: Math.max(...boundsList.map((b) => b.xMax)),
    yMax: Math.max(...boundsList.map((b) => b.yMax)),
    zMax: Math.max(...boundsList.map((b) => b.zMax)),
  };
  return Math.hypot(u.xMax - u.xMin, u.yMax - u.yMin, u.zMax - u.zMin) || 1;
}

function aabbDisjoint(a: Bounds, b: Bounds, eps: number): boolean {
  return (
    a.xMax + eps < b.xMin ||
    b.xMax + eps < a.xMin ||
    a.yMax + eps < b.yMin ||
    b.yMax + eps < a.yMin ||
    a.zMax + eps < b.zMin ||
    b.zMax + eps < a.zMin
  );
}

/** Per-body volume/bounds/validity. Used both for the report and to drive the relation matrix. */
function computeBodies(brep: BrepNs, solids: readonly Solid[]): BodyInfo[] {
  const { measureVolume, getBounds, validSolid, isOk } = brep;
  return solids.map((s, index) => {
    const v = measureVolume(s);
    const volume = isOk(v) ? v.value : 0;
    let bounds: Bounds | undefined;
    try {
      bounds = getBounds(s);
    } catch {
      // a degenerate body may have no bounds; leave it absent (it still counts as a body)
    }
    return { index, volume, ...(bounds ? { bounds } : {}), valid: isOk(validSolid(s)) };
  });
}

// Overlap below this fraction of the smaller body counts as contact, not interference: the
// boolean of two coplanar-touching solids leaves a numerical sliver, never real volume.
const TOUCH_FRACTION = 1e-6;
// Overlap above this fraction of the smaller body means it sits wholly inside the other.
const NESTED_FRACTION = 1 - 1e-4;

/**
 * Split a contact pair (clearance within eps) by the volume they share: `touching` when they meet
 * without shared volume, `interfering` when they overlap, `nested` when the smaller body lies inside
 * the other one. A failed boolean or volume measurement leaves the pair `interfering` with no
 * volume, the conservative read.
 */
function contactRelation(
  brep: BrepNs,
  a: Solid,
  b: Solid,
  smallerVolume: number
): Pick<BodyRelation, 'relation' | 'interferenceVolume'> {
  const { intersect, measureVolume, isOk } = brep;
  // Face or edge contact intersects to an empty compound of volume 0, so an Err is a kernel failure.
  const common = intersect(a, b);
  if (!isOk(common)) return { relation: 'interfering' };
  using shared = common.value;
  const v = measureVolume(shared);
  if (!isOk(v)) return { relation: 'interfering' };
  const volume = v.value;
  if (volume <= Math.max(VOL_EPS, TOUCH_FRACTION * smallerVolume)) return { relation: 'touching' };
  // vol(A ∩ B) = vol(A) puts A inside B up to a sliver; a coincident duplicate body reads as nested.
  const nested = smallerVolume > 0 && volume >= NESTED_FRACTION * smallerVolume;
  return { relation: nested ? 'nested' : 'interfering', interferenceVolume: volume };
}

/**
 * Pairwise body relationships. `separate` when the bodies are apart (AABB-disjoint, or measured
 * clearance above eps); a pair within eps is classified by `contactRelation` as `touching`,
 * `interfering` or `nested`. eps scales to the assembly diagonal so it is meaningful from
 * millimetre parts to metre-scale BIM.
 */
function computeBodyRelations(
  brep: BrepNs,
  solids: readonly Solid[],
  bodies: readonly BodyInfo[]
): { relations: BodyRelation[]; truncated: boolean } {
  const { checkInterference, isOk } = brep;
  const relations: BodyRelation[] = [];
  const eps = Math.max(
    1e-6,
    1e-4 * diagonalOf(bodies.flatMap((b) => (b.bounds ? [b.bounds] : [])))
  );
  const start = Date.now();
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      if (Date.now() - start > RELATION_BUDGET_MS) return { relations, truncated: true };
      const bi = bodies[i]?.bounds;
      const bj = bodies[j]?.bounds;
      if (bi && bj && aabbDisjoint(bi, bj, eps)) {
        relations.push({ a: i, b: j, relation: 'separate' });
        continue;
      }
      const si = solids[i];
      const sj = solids[j];
      if (!si || !sj) continue;
      const res = checkInterference(si, sj, eps);
      if (!isOk(res)) continue;
      const smaller = Math.min(bodies[i]?.volume ?? 0, bodies[j]?.volume ?? 0);
      relations.push({
        a: i,
        b: j,
        ...(res.value.hasInterference
          ? contactRelation(brep, si, sj, smaller)
          : { relation: 'separate' as const }),
        clearance: res.value.minDistance,
      });
    }
  }
  return { relations, truncated: false };
}

/** One cylindrical face, with the angle it covers. */
interface CylinderFace {
  readonly face: Face;
  readonly cylinder: BoreInfo;
  readonly uSpan: number;
}

function sameCylinder(a: BoreInfo, b: BoreInfo): boolean {
  const tol = SAME_CYLINDER_TOL * a.radius;
  if (Math.abs(a.radius - b.radius) > tol) return false;
  if (1 - Math.abs(v3dot(a.axisDir, b.axisDir)) > SAME_CYLINDER_TOL ** 2) return false;
  const offset = v3sub(b.axisOrigin, a.axisOrigin);
  return Math.hypot(...v3sub(offset, v3scale(a.axisDir, v3dot(offset, a.axisDir)))) <= tol;
}

function readCylinderFace(brep: BrepNs, face: Face): CylinderFace | null {
  const { faceGeomType, faceAxis, measureCurvatureAtMid, uvBounds, isOk } = brep;
  try {
    if (faceGeomType(face) !== 'CYLINDRE') return null;
    const axis = faceAxis(face);
    const curvature = measureCurvatureAtMid(face);
    if (!axis || !isOk(curvature)) return null;
    const { maxCurvature, minCurvature } = curvature.value;
    const k = Math.max(Math.abs(maxCurvature), Math.abs(minCurvature));
    if (k <= 0) return null;
    const { uMin, uMax } = uvBounds(face);
    const [ox, oy, oz] = axis.origin;
    const [dx, dy, dz] = v3unit(axis.direction);
    const cylinder: BoreInfo = { radius: 1 / k, axisOrigin: [ox, oy, oz], axisDir: [dx, dy, dz] };
    return { face, cylinder, uSpan: uMax - uMin };
  } catch {
    // a kernel hiccup on one face shouldn't drop the rest
    return null;
  }
}

/**
 * The faces of one cylinder wall: a profile drawn as several arcs extrudes to one face per arc, and
 * each pair of neighbours shares a straight edge. Aligned holes in separate walls share no edge, and
 * two parts of one fillet strip share an arc.
 */
function cylinderWalls(brep: BrepNs, faces: readonly CylinderFace[]): CylinderFace[][] {
  const { sharedEdges, getCurveType } = brep;
  const touch = (a: CylinderFace, b: CylinderFace): boolean => {
    if (!sameCylinder(a.cylinder, b.cylinder)) return false;
    let edges: readonly Edge[] = [];
    try {
      edges = sharedEdges(a.face, b.face);
      return edges.some((edge) => getCurveType(edge) === 'LINE');
    } catch {
      return false;
    } finally {
      for (const edge of edges) edge[Symbol.dispose]();
    }
  };
  let walls: CylinderFace[][] = [];
  for (const face of faces) {
    const joined = walls.filter((wall) => wall.some((other) => touch(other, face)));
    walls = [...walls.filter((wall) => !joined.includes(wall)), [...joined.flat(), face]];
  }
  return walls;
}

/** True when the outward material normal of the wall points toward its axis. */
function isInternal(brep: BrepNs, { face, cylinder }: CylinderFace): boolean {
  try {
    // Sample the radial at a uv-mid wall point, not the face centroid — for a full cylinder the
    // centroid sits ON the axis, where the radial is degenerate and its sign is numerically
    // random (the recall bug from #1551). normalAt is already orientation-aware on occt-wasm.
    const p = brep.pointOnSurface(face, 0.5, 0.5);
    const rel = v3sub(p, cylinder.axisOrigin);
    const radial = v3unit(v3sub(rel, v3scale(cylinder.axisDir, v3dot(rel, cylinder.axisDir))));
    return v3dot(v3unit(brep.normalAt(face, p)), radial) < -BORE_DOT;
  } catch {
    return false;
  }
}

/**
 * Cylindrical features: the smallest substantial cylinder radius (bore/shaft; fillet strips excluded
 * by angular extent) and the internal bores (concave, detected by an outward-normal-vs-radial test).
 * The bore axis lets a later phase aim a section cut or anchor a feature mark.
 */
function computeCylinderFeatures(
  brep: BrepNs,
  shape: AnyShape
): { minRadius?: number; bores: BoreInfo[] } {
  let faces: Face[];
  try {
    faces = brep.getFaces(shape);
  } catch {
    return { bores: [] };
  }
  const read = faces.flatMap((face) => readCylinderFace(brep, face) ?? []);
  // Skip fillet/round strips — only a near-full cylinder is a bore/shaft worth sizing.
  const walls = cylinderWalls(brep, read).filter(
    (wall) => wall.reduce((sum, { uSpan }) => sum + uSpan, 0) > SUBSTANTIAL_USPAN
  );
  const firsts = walls.flatMap(([first]) => first ?? []);
  const radii = firsts.map(({ cylinder }) => cylinder.radius);
  return {
    ...(radii.length > 0 ? { minRadius: Math.min(...radii) } : {}),
    bores: firsts.filter((face) => isInternal(brep, face)).map(({ cylinder }) => cylinder),
  };
}

/** Orchestrate the deterministic metrics for a verified shape. Never throws (caller wraps too). */
export function computeMetrics(brep: BrepNs, shape: AnyShape, solids: readonly Solid[]): Metrics {
  const bodies = computeBodies(brep, solids);
  const violations: string[] = [];
  bodies.forEach((b) => {
    if (b.volume <= VOL_EPS) violations.push(`body ${b.index} has ~zero volume (degenerate)`);
  });
  const manufacturability: VerifyManufacturability = { violations };

  // Cylindrical features (bores) — independent of body count.
  const feat = computeCylinderFeatures(brep, shape);
  if (feat.minRadius !== undefined) manufacturability.minRadius = feat.minRadius;
  if (feat.bores.length > 0) manufacturability.bores = feat.bores;

  if (bodies.length === 0) return { bodies, manufacturability };
  if (bodies.length === 1) return { manufacturability };
  if (bodies.length > MAX_BODIES) {
    manufacturability.relationsTruncated = true;
    return { bodies, manufacturability };
  }
  const { relations, truncated } = computeBodyRelations(brep, solids, bodies);
  if (truncated) manufacturability.relationsTruncated = true;
  return { bodies, bodyRelations: relations, manufacturability };
}
