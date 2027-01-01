/**
 * Native 2D curve algebra for the manifold kernel (no OCCT).
 *
 * brepjs's 2D model is parametric curves; Manifold is a mesh/region kernel with
 * no parametric curves. So the *construction* path (draw → sketch → extrude) is
 * served here with a tiny JS curve algebra: lines, conics (circle/arc/ellipse as
 * center + two conjugate axes U,V so any affine maps them uniformly), and
 * beziers. Curves sample to polylines; `liftCurve2dToPlane` maps the polyline
 * onto the 3D plane and emits a native manifold edge (a `profileEdge` op-node,
 * consumed by makeWire/makeFace). Exact/NURBS/introspection ops that have no
 * native form fall back to OCCT (see kernel2dOps).
 *
 * Accuracy: the query ops (projection, intersection, curve distance) are
 * sampling-based, with the step count derived from each curve's extent and the
 * caller's tolerance rather than fixed. That bounds the error to the tolerance
 * for ordinary geometry, but it cannot promise to catch a feature narrower than
 * its own step — a hairline tangency on a wiggly high-degree bezier can still be
 * missed. Resolving those exactly means root-finding on the distance polynomial,
 * which belongs to a real curve engine; callers needing that guarantee should
 * register an OCCT kernel, which these ops then delegate to.
 * @module
 */

import type { Curve2dHandle, Kernel2DCapability } from '@/kernel/kernel2dTypes.js';
import type { KernelShape, KernelType } from '@/kernel/types.js';
import type { ManifoldModule } from './helpers.js';
import { makeNode } from './opGraph.js';
import { wrap } from './meshHandle.js';

type Vec2 = [number, number];

interface LineC {
  k: 'line';
  p1: Vec2;
  p2: Vec2;
}
interface ConicC {
  // point(t) = C + U cos t + V sin t, t in [a0,a1]. circle/arc/ellipse uniformly.
  k: 'conic';
  c: Vec2;
  u: Vec2;
  v: Vec2;
  a0: number;
  a1: number;
}
interface BezierC {
  k: 'bezier';
  pts: Vec2[];
}
type NativeCurve = (LineC | ConicC | BezierC) & { __nativeC2d: true };

/** 2×3 affine: [[a,b,tx],[c,d,ty]]. */
interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

const CHORD_TOL = 0.004; // max polygon sagitta (mm) when discretizing conic arcs

/**
 * Closest parameter on a native curve to (x, y), in that curve's own
 * parametrization: signed distance for a line, angle for a conic, [0,1] for a
 * bezier. Exact where the geometry allows it, and a bounded golden-section
 * search where it does not (general ellipse, bezier) — both of which are
 * unimodal in distance over a single arc, so the search cannot land on a
 * spurious local minimum.
 */
function closestParamOn(c: LineC | ConicC | BezierC, x: number, y: number): number {
  if (c.k === 'line') {
    const dx = c.p2[0] - c.p1[0];
    const dy = c.p2[1] - c.p1[1];
    const len = Math.hypot(dx, dy);
    if (len === 0) return 0;
    const t = ((x - c.p1[0]) * dx + (y - c.p1[1]) * dy) / len;
    return Math.min(Math.max(t, 0), len);
  }
  if (c.k === 'conic') {
    const ru = Math.hypot(c.u[0], c.u[1]);
    const rv = Math.hypot(c.v[0], c.v[1]);
    // A circle (equal conjugate radii, orthogonal axes) closes in one step.
    if (Math.abs(ru - rv) < 1e-12 && Math.abs(c.u[0] * c.v[0] + c.u[1] * c.v[1]) < 1e-12) {
      const px = x - c.c[0];
      const py = y - c.c[1];
      const a = Math.atan2(
        (px * c.v[0] + py * c.v[1]) / (rv * rv || 1),
        (px * c.u[0] + py * c.u[1]) / (ru * ru || 1)
      );
      return clampToArc(a, c.a0, c.a1);
    }
    return bracketedMin(c.a0, c.a1, (t) => distSqAt(c, t, x, y), stepsFor(c, CHORD_TOL));
  }
  return bracketedMin(0, 1, (t) => distSqAt(c, t, x, y), stepsFor(c, CHORD_TOL));
}

/**
 * Global minimum of f over [lo, hi].
 *
 * Distance to an eccentric ellipse or a cubic-or-higher bezier is NOT unimodal
 * — a point inside a flat ellipse has one minimum per end, and a self-nearing
 * bezier can have several. So scan coarsely for the best sample, then refine
 * only inside the bracket around it, which is unimodal by construction.
 */
function bracketedMin(lo: number, hi: number, f: (t: number) => number, steps: number): number {
  const N = Math.max(8, steps);
  let bestI = 0;
  let best = Infinity;
  for (let i = 0; i <= N; i++) {
    const v = f(lo + ((hi - lo) * i) / N);
    if (v < best) {
      best = v;
      bestI = i;
    }
  }
  const a = lo + ((hi - lo) * Math.max(0, bestI - 1)) / N;
  const b = lo + ((hi - lo) * Math.min(N, bestI + 1)) / N;
  return goldenMin(a, b, f);
}

const FULL_TURN = 2 * Math.PI;

/** The angle in [0, 2π) that differs from `a` by whole turns. */
function withinTurn(a: number): number {
  return ((a % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/** Wrap an angle into [lo, hi] where possible, else clamp to the nearer end. */
function clampToArc(a: number, lo: number, hi: number): number {
  const t = lo + withinTurn(a - lo);
  if (t <= hi) return t;
  // Outside the arc: whichever endpoint the angle sits nearer to.
  return t - hi < lo + FULL_TURN - t ? hi : lo;
}

function distSqAt(c: LineC | ConicC | BezierC, t: number, x: number, y: number): number {
  const p = nativeAt(c, t);
  const dx = p[0] - x;
  const dy = p[1] - y;
  return dx * dx + dy * dy;
}

function nativeAt(c: LineC | ConicC | BezierC, t: number): Vec2 {
  if (c.k === 'line') {
    const dx = c.p2[0] - c.p1[0];
    const dy = c.p2[1] - c.p1[1];
    const len = Math.hypot(dx, dy) || 1;
    return [c.p1[0] + (dx * t) / len, c.p1[1] + (dy * t) / len];
  }
  if (c.k === 'bezier') return bezierAt(c.pts, t);
  return [
    c.c[0] + c.u[0] * Math.cos(t) + c.v[0] * Math.sin(t),
    c.c[1] + c.u[1] * Math.cos(t) + c.v[1] * Math.sin(t),
  ];
}

/** The derivative at a parameter. On a line this is a unit vector. */
function tangentAt(c: LineC | ConicC | BezierC, t: number): Vec2 {
  if (c.k === 'line') {
    const dx = c.p2[0] - c.p1[0];
    const dy = c.p2[1] - c.p1[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  }
  if (c.k === 'bezier') return bezierD1(c.pts, t);
  // d/dθ (C + U cosθ + V sinθ) = −U sinθ + V cosθ
  return [
    -c.u[0] * Math.sin(t) + c.v[0] * Math.cos(t),
    -c.u[1] * Math.sin(t) + c.v[1] * Math.cos(t),
  ];
}

/** Golden-section minimum of a unimodal f over [lo, hi]. */
function goldenMin(lo: number, hi: number, f: (t: number) => number): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c1 = b - phi * (b - a);
  let d1 = a + phi * (b - a);
  for (let i = 0; i < 80 && b - a > 1e-12; i++) {
    if (f(c1) < f(d1)) {
      b = d1;
      d1 = c1;
      c1 = b - phi * (b - a);
    } else {
      a = c1;
      c1 = d1;
      d1 = a + phi * (b - a);
    }
  }
  return (a + b) / 2;
}

/**
 * Curve-curve intersection over the shim's own polyline discretization.
 *
 * Manifold has no exact curve algebra, so candidate crossings come from
 * segment pairs, and `crossingFrom` refines them. The tolerance check rejects a
 * candidate where the curves only nearly touch.
 */
function intersectNative(
  a: NativeCurve,
  b: NativeCurve,
  tol: number
): { points: Vec2[]; params: number[]; segments: NativeCurve[] } {
  const pa = sample(a);
  const pb = sample(b);
  const points: Vec2[] = [];
  const params: number[] = [];
  for (let i = 0; i + 1 < pa.length; i++) {
    for (let j = 0; j + 1 < pb.length; j++) {
      const hit = segSeg(pa[i] as Vec2, pa[i + 1] as Vec2, pb[j] as Vec2, pb[j + 1] as Vec2);
      if (!hit) continue;
      const rangeA = rangeOfPart(a, i, pa.length - 1);
      const rangeB = rangeOfPart(b, j, pb.length - 1);
      const near: Vec2 = [closestParamOn(a, ...hit), closestParamOn(b, ...hit)];
      const tries: CrossingTry[] = [
        [near, rangeA, rangeB],
        // Near a tangency, the steps can stop at an end of a range.
        [[rangeA[0], rangeB[0]], rangeA, rangeB],
        [[rangeA[1], rangeB[1]], rangeA, rangeB],
        // Two curves can cross just outside the parts whose chords cross.
        [near, rangeOfPart(a, 0, 1), rangeOfPart(b, 0, 1)],
      ];
      const crossing = firstCrossing(a, b, tries, Math.max(tol, 1e-7));
      if (!crossing) continue;
      const { p, ta } = crossing;
      if (points.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= Math.max(tol, 1e-9))) continue;
      points.push(p);
      params.push(ta);
    }
  }
  const contacts = contactRuns(a, b, tol, points, params);
  return dropOverlapPoints(points, params, contacts, tol);
}

type Range = readonly [from: number, to: number];
type CrossingTry = readonly [start: Vec2, onA: Range, onB: Range];

function firstCrossing(
  a: NativeCurve,
  b: NativeCurve,
  tries: readonly CrossingTry[],
  largestGap: number
): ReturnType<typeof crossingFrom> | undefined {
  for (const [start, onA, onB] of tries) {
    const crossing = crossingFrom(start, [a, onA], [b, onB]);
    if (crossing.gap <= largestGap) return crossing;
  }
  return undefined;
}

/** The parameters of one of the equal parts that `sample` makes. */
function rangeOfPart(c: NativeCurve, index: number, parts: number): Range {
  const { first, last } = nativeBounds(c);
  const step = (last - first) / parts;
  return [first + index * step, first + (index + 1) * step];
}

/**
 * Newton steps to the point where both curves meet: each step goes to the
 * crossing of the two tangents. Projections from one curve to the other do not
 * reach a crossing at a small angle. The ranges keep two crossings near a
 * tangency apart.
 */
function crossingFrom(
  start: Vec2,
  [a, rangeA]: readonly [NativeCurve, Range],
  [b, rangeB]: readonly [NativeCurve, Range]
): { p: Vec2; ta: number; gap: number } {
  const clamp = ([from, to]: Range, t: number) => Math.min(Math.max(t, from), to);
  let ta = clamp(rangeA, start[0]);
  let tb = clamp(rangeB, start[1]);
  let pa = nativeAt(a, ta);
  let pb = nativeAt(b, tb);
  for (let k = 0; k < 24; k++) {
    const between = sub2(pb, pa);
    const da = tangentAt(a, ta);
    const db = tangentAt(b, tb);
    const across = cross2(da, db);
    if (Math.abs(across) <= 1e-12 * Math.hypot(...da) * Math.hypot(...db)) break;
    ta = clamp(rangeA, ta + cross2(between, db) / across);
    tb = clamp(rangeB, tb + cross2(between, da) / across);
    const [fromA, fromB] = [pa, pb];
    pa = nativeAt(a, ta);
    pb = nativeAt(b, tb);
    // One curve can stop at an end of its range while the other one still moves.
    if (Math.hypot(...sub2(pa, fromA), ...sub2(pb, fromB)) < 1e-14) break;
  }
  return {
    p: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2],
    ta,
    gap: Math.hypot(...sub2(pa, pb)),
  };
}

/**
 * Spans of `a` that lie on `b` within tolerance.
 *
 * Coincident spans and tangential touches never register as segment crossings —
 * collinear chords are parallel, and a tangency grazes without passing through.
 * Walking a's parameter range finds both: a run with length is a common
 * segment, an isolated dip is a tangential point (appended to `points`).
 */
function contactRuns(
  a: NativeCurve,
  b: NativeCurve,
  tol: number,
  points: Vec2[],
  params: number[]
): NativeCurve[] {
  const { first, last } = nativeBounds(a);
  // Deliberately at the shim's discretization resolution, not the caller's
  // tolerance. Raising it does find more genuine coincidences, but the 2D
  // boolean downstream cannot absorb them: at tolerance-derived density the
  // shared-segment cases in boolean2dRegression (issue #712) collapse to
  // degenerate output (`expected -Infinity to be greater than 0`). Detecting
  // more contacts than the consumer can handle is a net loss, so this stays put
  // until that path is hardened.
  const M = 192;
  const on: boolean[] = [];
  for (let i = 0; i <= M; i++) {
    const t = first + ((last - first) * i) / M;
    const p = nativeAt(a, t);
    const tb = closestParamOn(b, p[0], p[1]);
    on.push(Math.sqrt(distSqAt(b, tb, p[0], p[1])) <= Math.max(tol, 1e-9));
  }
  const segments: NativeCurve[] = [];
  let runStart = -1;
  for (let i = 0; i <= M + 1; i++) {
    const inside = i <= M && on[i] === true;
    if (inside && runStart < 0) runStart = i;
    if (inside || runStart < 0) continue;
    const t0 = first + ((last - first) * runStart) / M;
    const t1 = first + ((last - first) * (i - 1)) / M;
    // Length ALONG the run, not end to end: a closed curve coincident over its
    // whole length returns to its start, so an endpoint chord is zero and a
    // fully shared circle would be reported as a single point.
    let physical = 0;
    for (let k = runStart; k < i - 1; k++) {
      const q0 = nativeAt(a, first + ((last - first) * k) / M);
      const q1 = nativeAt(a, first + ((last - first) * (k + 1)) / M);
      physical += Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
    }
    if (physical > Math.max(tol, CHORD_TOL)) {
      segments.push(trimNative(a, t0, t1));
    } else {
      const p = nativeAt(a, t0);
      if (!points.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= Math.max(tol, 1e-9))) {
        points.push(p);
        params.push(t0);
      }
    }
    runStart = -1;
  }
  return segments;
}

/**
 * A coincident span makes the crossing search fire at every sampled chord pair
 * along it — 79 "intersections" for two identical circles. Those points are the
 * overlap, not isolated crossings, so drop any that land on a reported segment.
 */
function dropOverlapPoints(
  points: Vec2[],
  params: number[],
  segments: NativeCurve[],
  tol: number
): { points: Vec2[]; params: number[]; segments: NativeCurve[] } {
  if (segments.length === 0) return { points, params, segments };
  const keep: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i] as Vec2;
    const onSeg = segments.some((seg) => {
      const t = closestParamOn(seg, p[0], p[1]);
      return Math.sqrt(distSqAt(seg, t, p[0], p[1])) <= Math.max(tol, CHORD_TOL);
    });
    if (!onSeg) keep.push(i);
  }
  return {
    points: keep.map((i) => points[i] as Vec2),
    params: keep.map((i) => params[i] as number),
    segments,
  };
}

function sub2(a: Vec2, b: Vec2): Vec2 {
  return [a[0] - b[0], a[1] - b[1]];
}

function cross2(a: Vec2, b: Vec2): number {
  return a[0] * b[1] - a[1] * b[0];
}

/** Intersection point of two segments, or null when they do not cross. */
function segSeg(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): Vec2 | null {
  const d1x = p2[0] - p1[0];
  const d1y = p2[1] - p1[1];
  const d2x = p4[0] - p3[0];
  const d2y = p4[1] - p3[1];
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-15) return null;
  const t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / den;
  const u = ((p3[0] - p1[0]) * d1y - (p3[1] - p1[1]) * d1x) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return [p1[0] + d1x * t, p1[1] + d1y * t];
}

/**
 * How many parameter steps resolve `c` to within `tol`.
 *
 * A fixed step count is wrong at both ends: wasteful on a short line and blind
 * to a feature narrower than one interval on a long or wiggly curve. Deriving
 * it from the curve's own extent — control-polygon length for a bezier, arc
 * length for a conic — ties the resolution to the geometry and the caller's
 * tolerance, the same way conicSegments already does for discretization.
 *
 * This bounds the miss, it does not remove it: any sampling scheme can still
 * step over a feature narrower than its own interval. Exactly resolving that
 * needs polynomial root-finding on the distance function, which is a different
 * and much larger piece of machinery than this shim carries.
 */
function stepsFor(c: LineC | ConicC | BezierC, tol: number): number {
  const t = Math.max(tol, 1e-9);
  if (c.k === 'line') return 2;
  let extent: number;
  if (c.k === 'conic') {
    const r = Math.max(Math.hypot(c.u[0], c.u[1]), Math.hypot(c.v[0], c.v[1]));
    extent = Math.abs(c.a1 - c.a0) * r;
  } else {
    extent = 0;
    for (let i = 0; i + 1 < c.pts.length; i++) {
      const a = c.pts[i] as Vec2;
      const b = c.pts[i + 1] as Vec2;
      extent += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  }
  // Two steps per tolerance-width feature, so a contact of width `tol` spans an
  // interval rather than falling between two samples.
  return Math.min(20000, Math.max(64, Math.ceil((2 * extent) / t)));
}

/** Parameter range of a native curve, matching getCurve2dBounds. */
function nativeBounds(c: LineC | ConicC | BezierC): { first: number; last: number } {
  if (c.k === 'conic') return { first: c.a0, last: c.a1 };
  if (c.k === 'line') {
    return { first: 0, last: Math.hypot(c.p2[0] - c.p1[0], c.p2[1] - c.p1[1]) };
  }
  return { first: 0, last: 1 };
}

/** Restrict a native curve to [from, to] in its own parametrization. */
function trimNative(c: NativeCurve, from: number, to: number): NativeCurve {
  if (c.k === 'conic') return conic(c.c, c.u, c.v, from, to);
  if (c.k === 'line') {
    const p1 = nativeAt(c, from);
    const p2 = nativeAt(c, to);
    return { ...c, p1, p2 };
  }
  // de Casteljau twice: drop [0,from], then rescale and drop the tail.
  const right = deCasteljauRight(c.pts, from);
  const span = 1 - from;
  const t2 = span <= 1e-15 ? 1 : (to - from) / span;
  return { ...c, pts: deCasteljauLeft(right, t2) };
}

function deCasteljauLeft(pts: Vec2[], t: number): Vec2[] {
  const out: Vec2[] = [];
  let cur = pts.map((p): Vec2 => [p[0], p[1]]);
  out.push(cur[0] as Vec2);
  while (cur.length > 1) {
    const next: Vec2[] = [];
    for (let i = 0; i + 1 < cur.length; i++) {
      const a = cur[i] as Vec2;
      const b = cur[i + 1] as Vec2;
      next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    cur = next;
    out.push(cur[0] as Vec2);
  }
  return out;
}

function deCasteljauRight(pts: Vec2[], t: number): Vec2[] {
  const out: Vec2[] = [];
  let cur = pts.map((p): Vec2 => [p[0], p[1]]);
  out.push(cur[cur.length - 1] as Vec2);
  while (cur.length > 1) {
    const next: Vec2[] = [];
    for (let i = 0; i + 1 < cur.length; i++) {
      const a = cur[i] as Vec2;
      const b = cur[i + 1] as Vec2;
      next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    cur = next;
    out.push(cur[cur.length - 1] as Vec2);
  }
  return out.reverse();
}

function isNative(x: unknown): x is NativeCurve {
  return !!x && typeof x === 'object' && (x as { __nativeC2d?: boolean }).__nativeC2d === true;
}
function line(p1: Vec2, p2: Vec2): NativeCurve {
  return { __nativeC2d: true, k: 'line', p1, p2 };
}
/**
 * A conic whose parameter always grows along the curve, as on the other
 * kernels: C(-t) with -V has the same points as C(t) with V.
 */
function conic(c: Vec2, u: Vec2, v: Vec2, a0: number, a1: number): NativeCurve {
  if (a1 >= a0) return { __nativeC2d: true, k: 'conic', c, u, v, a0, a1 };
  return { __nativeC2d: true, k: 'conic', c, u, v: [-v[0], -v[1]], a0: -a0, a1: -a1 };
}

function applyPt(m: Affine, [x, y]: Vec2): Vec2 {
  return [m.a * x + m.b * y + m.tx, m.c * x + m.d * y + m.ty];
}
function applyVec(m: Affine, [x, y]: Vec2): Vec2 {
  return [m.a * x + m.b * y, m.c * x + m.d * y];
}
function compose(p: Affine, q: Affine): Affine {
  // p∘q
  return {
    a: p.a * q.a + p.b * q.c,
    b: p.a * q.b + p.b * q.d,
    c: p.c * q.a + p.d * q.c,
    d: p.c * q.b + p.d * q.d,
    tx: p.a * q.tx + p.b * q.ty + p.tx,
    ty: p.c * q.tx + p.d * q.ty + p.ty,
  };
}

function transform(curve: NativeCurve, m: Affine): NativeCurve {
  if (curve.k === 'line') return line(applyPt(m, curve.p1), applyPt(m, curve.p2));
  if (curve.k === 'bezier')
    return { __nativeC2d: true, k: 'bezier', pts: curve.pts.map((p) => applyPt(m, p)) };
  return conic(applyPt(m, curve.c), applyVec(m, curve.u), applyVec(m, curve.v), curve.a0, curve.a1);
}

function bezierAt(pts: Vec2[], t: number): Vec2 {
  const tmp = pts.map((p) => [p[0], p[1]] as Vec2);
  for (let k = 1; k < tmp.length; k++)
    for (let i = 0; i < tmp.length - k; i++) {
      const a = tmp[i] ?? [0, 0];
      const b = tmp[i + 1] ?? [0, 0];
      tmp[i] = [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t];
    }
  return tmp[0] ?? [0, 0];
}

function conicPoint(c: ConicC, t: number): Vec2 {
  const ct = Math.cos(t);
  const st = Math.sin(t);
  return [c.c[0] + c.u[0] * ct + c.v[0] * st, c.c[1] + c.u[1] * ct + c.v[1] * st];
}

/** The ends of the conic, and each point where its tangent is parallel to an axis. */
function conicExtremes(c: ConicC): Vec2[] {
  const pts = [conicPoint(c, c.a0), conicPoint(c, c.a1)];
  for (const i of [0, 1] as const) {
    const first = c.a0 + withinTurn(Math.atan2(c.v[i], c.u[i]) - c.a0);
    // One more extreme lies half a turn before or after this one.
    for (const t of [first - Math.PI, first, first + Math.PI])
      if (t >= c.a0 && t <= c.a1) pts.push(conicPoint(c, t));
  }
  return pts;
}

/** True when the conjugate radii are equal and at right angles, so the conic is a circle. */
function isCircular(c: ConicC): boolean {
  const ru = Math.hypot(c.u[0], c.u[1]);
  const rv = Math.hypot(c.v[0], c.v[1]);
  const uv = c.u[0] * c.v[0] + c.u[1] * c.v[1];
  return Math.abs(ru - rv) <= 1e-9 * ru && Math.abs(uv) <= 1e-9 * ru * rv;
}

function runsCounterClockwise(c: ConicC): boolean {
  return c.u[0] * c.v[1] - c.u[1] * c.v[0] >= 0;
}

/**
 * Principal axes of a conic. An affine map can leave U and V as conjugate radii
 * that are not at right angles; turning the parameter by φ, with
 * tan 2φ = 2 U·V / (|U|² − |V|²), gives the perpendicular pair of the same
 * ellipse, with the major axis first.
 */
function principalAxes(c: ConicC): { major: Vec2; minor: Vec2 } {
  const uu = c.u[0] * c.u[0] + c.u[1] * c.u[1];
  const vv = c.v[0] * c.v[0] + c.v[1] * c.v[1];
  const uv = c.u[0] * c.v[0] + c.u[1] * c.v[1];
  const phi = Math.atan2(2 * uv, uu - vv) / 2;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  return {
    major: [c.u[0] * cos + c.v[0] * sin, c.u[1] * cos + c.v[1] * sin],
    minor: [c.v[0] * cos - c.u[0] * sin, c.v[1] * cos - c.u[1] * sin],
  };
}

/** The poles of the first derivative of a Bezier curve: n·(P_{i+1}−P_i). */
function bezierSlopes(pts: Vec2[]): Vec2[] {
  const n = pts.length - 1;
  return pts.slice(1).map((b, i) => {
    const a = pts[i] ?? b;
    return [n * (b[0] - a[0]), n * (b[1] - a[1])];
  });
}

function bezierD1(pts: Vec2[], t: number): Vec2 {
  return pts.length < 2 ? [0, 0] : bezierAt(bezierSlopes(pts), t);
}

/**
 * The parameters where a Bezier curve turns back on one axis. Between two turns of its derivative,
 * the derivative is zero at most once.
 */
function bezierTurns(poles: Vec2[], axis: 0 | 1): number[] {
  if (poles.length < 2) return [];
  const slopes = bezierSlopes(poles);
  const slope = (t: number) => bezierAt(slopes, t)[axis];
  const turns: number[] = [];
  let start = 0;
  for (const end of [...bezierTurns(slopes, axis), 1]) {
    let [lo, hi] = [start, end];
    start = end;
    if (slope(lo) * slope(hi) > 0) continue;
    while (hi - lo > 1e-9) {
      const middle = (lo + hi) / 2;
      if (slope(lo) * slope(middle) > 0) lo = middle;
      else hi = middle;
    }
    turns.push(lo);
  }
  return turns;
}

/** The ends of a Bezier curve, and the points where it turns back in X or in Y. */
function bezierExtremes(poles: Vec2[]): Vec2[] {
  const at = [0, 1, ...bezierTurns(poles, 0), ...bezierTurns(poles, 1)];
  return at.map((t) => bezierAt(poles, t));
}

/**
 * Segment count for a conic arc, driven by chord-height tolerance rather than a
 * fixed count: the polygon's sagitta is `ρ(1 − cos(Δθ/2))`, so to keep it under
 * CHORD_TOL the per-segment angle must satisfy `Δθ ≤ 2·acos(1 − tol/ρ)`. This
 * gives tiny gridfinity corner arcs few segments (fast) while large circles get
 * enough to match OCCT's exact volume (parity). `ρ` is the larger conjugate
 * radius (ellipse worst case).
 */
function conicSegments(curve: ConicC): number {
  const span = Math.abs(curve.a1 - curve.a0);
  const ru = Math.hypot(curve.u[0], curve.u[1]);
  const rv = Math.hypot(curve.v[0], curve.v[1]);
  const rho = Math.max(ru, rv);
  if (rho <= CHORD_TOL) return Math.max(2, Math.ceil((span / (2 * Math.PI)) * 8));
  const maxAngle = 2 * Math.acos(Math.max(-1, 1 - CHORD_TOL / rho));
  return Math.max(2, Math.ceil(span / maxAngle));
}

function sample(curve: NativeCurve): Vec2[] {
  if (curve.k === 'line') return [curve.p1, curve.p2];
  if (curve.k === 'bezier') {
    const out: Vec2[] = [];
    for (let i = 0; i <= 24; i++) out.push(bezierAt(curve.pts, i / 24));
    return out;
  }
  const span = curve.a1 - curve.a0;
  const n = conicSegments(curve);
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = curve.a0 + (span * i) / n;
    const ct = Math.cos(t);
    const st = Math.sin(t);
    pts.push([
      curve.c[0] + curve.u[0] * ct + curve.v[0] * st,
      curve.c[1] + curve.u[1] * ct + curve.v[1] * st,
    ]);
  }
  return pts;
}

/** Circle/arc through param helpers. */
function circleThrough3(p1: Vec2, pm: Vec2, p2: Vec2): NativeCurve {
  const ax = p1[0];
  const ay = p1[1];
  const bx = pm[0];
  const by = pm[1];
  const cx2 = p2[0];
  const cy2 = p2[1];
  const d = 2 * (ax * (by - cy2) + bx * (cy2 - ay) + cx2 * (ay - by));
  if (Math.abs(d) < 1e-12) return line(p1, p2);
  const ux =
    ((ax * ax + ay * ay) * (by - cy2) +
      (bx * bx + by * by) * (cy2 - ay) +
      (cx2 * cx2 + cy2 * cy2) * (ay - by)) /
    d;
  const uy =
    ((ax * ax + ay * ay) * (cx2 - bx) +
      (bx * bx + by * by) * (ax - cx2) +
      (cx2 * cx2 + cy2 * cy2) * (bx - ax)) /
    d;
  const center: Vec2 = [ux, uy];
  const r = Math.hypot(ax - ux, ay - uy);
  const ang = (p: Vec2): number => Math.atan2(p[1] - uy, p[0] - ux);
  const a0 = ang(p1);
  const am = ang(pm);
  let a1 = ang(p2);
  // Choose sweep direction so the arc passes through pm.
  const norm = (x: number): number => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const dm = norm(am - a0);
  const d1 = norm(a1 - a0);
  if (dm <= d1) {
    a1 = a0 + d1; // CCW
  } else {
    a1 = a0 - norm(a0 - a1); // CW
  }
  return conic(center, [r, 0], [0, r], a0, a1);
}

function makeNativeKernel2DOps(
  _module: ManifoldModule,
  occt: () => Partial<Kernel2DCapability> | undefined
): Partial<Kernel2DCapability> {
  // Inert placeholder for the lifted edge handle (consumed via op-node params).
  const PLACEHOLDER: unknown = { delete: () => {}, isEmpty: () => false };

  function delegate(method: keyof Kernel2DCapability, ...args: unknown[]): unknown {
    const o = occt();
    const fn = o?.[method] as ((...a: unknown[]) => unknown) | undefined;
    if (!fn) throw new Error(`manifold 2D: ${method} needs an OCCT kernel (none registered)`);
    // `.call(o, …)` so the adapter's `this` binding survives — OCCT-WASM adapter
    // methods read `this.k`/`this.Module`.
    return fn.call(o, ...args);
  }

  const asC = (h: Curve2dHandle): NativeCurve => h;

  function occtOr(method: string): Kernel2DCapability {
    const o = occt();
    if (!o) throw new Error(`manifold 2D: ${method} needs an OCCT kernel (none registered)`);
    return o as Kernel2DCapability;
  }

  /**
   * Reconstruct a native curve descriptor as an *exact* OCCT 2D curve so it can
   * flow into OCCT-only paths (2D booleans, intersection, NURBS). Curve type is
   * preserved — line→line, circle→circle, arc→3-point arc, ellipse→ellipse —
   * which keeps OCCT's shared-edge detection working in blueprint booleans.
   * Skewed/odd cases fall back to a dense B-spline. OCCT handles pass through.
   */
  function toOcct(h: Curve2dHandle): Curve2dHandle {
    if (!isNative(h)) return h;
    const o = occtOr('toOcct');
    const c = asC(h);
    if (c.k === 'line') return o.makeLine2d(c.p1[0], c.p1[1], c.p2[0], c.p2[1]);
    if (c.k === 'bezier') return o.makeBezier2d(c.pts);
    const ru = Math.hypot(c.u[0], c.u[1]);
    const rv = Math.hypot(c.v[0], c.v[1]);
    const span = c.a1 - c.a0;
    const full = Math.abs(span - FULL_TURN) < 1e-9;
    const direct = runsCounterClockwise(c);
    // Three points cannot tell an arc over one turn from the rest of it.
    if (isCircular(c) && (full || span < FULL_TURN)) {
      if (full) return o.makeCircle2d(c.c[0], c.c[1], ru, direct);
      const p0 = conicPoint(c, c.a0);
      const pm = conicPoint(c, c.a0 + span / 2);
      const p1 = conicPoint(c, c.a1);
      return o.makeArc2dThreePoints(p0[0], p0[1], pm[0], pm[1], p1[0], p1[1]);
    }
    const dotUV = c.u[0] * c.v[0] + c.u[1] * c.v[1];
    if (Math.abs(dotUV) < 1e-9 * Math.max(1, ru * rv)) {
      const xdx = c.u[0] / ru;
      const xdy = c.u[1] / ru;
      // A whole ellipse of the other kernel always starts on U.
      const startsOnU = 1 - Math.cos(c.a0) < 1e-12;
      if (full && startsOnU) return o.makeEllipse2d(c.c[0], c.c[1], ru, rv, xdx, xdy, direct);
      // OCCT measures the angles counter-clockwise from U, also for a mirrored basis.
      const turn = direct ? 1 : -1;
      const [from, to] = [turn * c.a0, turn * c.a1];
      return o.makeEllipseArc2d(c.c[0], c.c[1], ru, rv, from, to, xdx, xdy, direct);
    }
    return o.makeBSpline2d(sample(c).map((p) => [p[0], p[1]]));
  }

  function trim(h: Curve2dHandle, start: number, end: number): NativeCurve {
    const c = asC(h);
    if (c.k === 'conic') return conic(c.c, c.u, c.v, start, end);
    if (c.k === 'line') {
      // start/end are distances along the line (distance parametrization).
      const dx = c.p2[0] - c.p1[0];
      const dy = c.p2[1] - c.p1[1];
      const len = Math.hypot(dx, dy) || 1;
      return line(
        [c.p1[0] + (dx * start) / len, c.p1[1] + (dy * start) / len],
        [c.p1[0] + (dx * end) / len, c.p1[1] + (dy * end) / len]
      );
    }
    return structuredClone(c);
  }

  const impl: Partial<Kernel2DCapability> = {
    createPoint2d: (x, y) => ({ x, y }) as KernelType,
    createDirection2d: (x, y) => ({ x, y }) as KernelType,
    createVector2d: (x, y) => ({ x, y }) as KernelType,
    createAxis2d: (px, py, dx, dy) => ({ px, py, dx, dy }) as KernelType,
    wrapCurve2dHandle: (h) => h,
    createCurve2dAdaptor: (h) => h,

    makeLine2d: (x1, y1, x2, y2) => line([x1, y1], [x2, y2]),
    makeCircle2d: (cx, cy, r, sense = true) =>
      conic([cx, cy], [r, 0], sense ? [0, r] : [0, -r], 0, 2 * Math.PI),
    makeArc2dThreePoints: (x1, y1, xm, ym, x2, y2) => circleThrough3([x1, y1], [xm, ym], [x2, y2]),
    makeArc2dTangent: (sx, sy, tx, ty, ex, ey) => {
      // Arc from start tangent to (tx,ty), ending at end. Center is on the
      // perpendicular to the tangent at start, equidistant from start & end.
      const tlen = Math.hypot(tx, ty) || 1;
      const nx = -ty / tlen;
      const ny = tx / tlen; // normal at start
      const chord: Vec2 = [ex - sx, ey - sy];
      // Center C = S + n·t lies on the start normal and is equidistant from S
      // and E. Solving |C−S| = |C−E| gives t = |chord|² / (2·(n·chord)).
      const ndotc = nx * chord[0] + ny * chord[1];
      if (Math.abs(ndotc) < 1e-12) return line([sx, sy], [ex, ey]);
      const t = (chord[0] * chord[0] + chord[1] * chord[1]) / (2 * ndotc);
      const cx = sx + nx * t;
      const cy = sy + ny * t;
      const r = Math.hypot(sx - cx, sy - cy);
      const a0 = Math.atan2(sy - cy, sx - cx);
      let a1 = Math.atan2(ey - cy, ex - cx);
      // pick the sweep matching the tangent direction
      const norm = (x: number): number => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      // tangent at start for CCW is perpendicular (+90°); choose direction by dot
      const tangCCW: Vec2 = [-(sy - cy), sx - cx];
      if (tangCCW[0] * tx + tangCCW[1] * ty >= 0) a1 = a0 + norm(a1 - a0);
      else a1 = a0 - norm(a0 - a1);
      return conic([cx, cy], [r, 0], [0, r], a0, a1);
    },
    makeEllipse2d: (cx, cy, maj, min, xdx = 1, xdy = 0, sense = true) => {
      const xl = Math.hypot(xdx, xdy) || 1;
      const ux = (xdx / xl) * maj;
      const uy = (xdy / xl) * maj;
      const vx = (-xdy / xl) * min * (sense ? 1 : -1);
      const vy = (xdx / xl) * min * (sense ? 1 : -1);
      return conic([cx, cy], [ux, uy], [vx, vy], 0, 2 * Math.PI);
    },
    makeEllipseArc2d: (cx, cy, maj, min, a0, a1, xdx = 1, xdy = 0, sense = true) => {
      const xl = Math.hypot(xdx, xdy) || 1;
      const u: Vec2 = [(xdx / xl) * maj, (xdy / xl) * maj];
      const v: Vec2 = [(-xdy / xl) * min, (xdx / xl) * min];
      const swept = sense ? a1 - a0 : a0 - a1;
      // Same rule and limit as `trimEllipse` of the other kernels.
      let span = Math.max(0, swept);
      if (swept <= -1e-9) {
        const wrapped = withinTurn(swept);
        span = wrapped < 1e-9 ? FULL_TURN : wrapped;
      }
      return conic([cx, cy], u, v, a0, sense ? a0 + span : a0 - span);
    },
    makeBezier2d: (points) => ({
      __nativeC2d: true,
      k: 'bezier',
      pts: points.map((p) => [p[0], p[1]]),
    }),

    evaluateCurve2d: (h, param) => {
      const c = asC(h);
      if (c.k === 'line') {
        // Lines are parametrized by signed distance (OCCT convention) so
        // parameter()/splitAt() round-tripping through OCCT stays consistent.
        const dx = c.p2[0] - c.p1[0];
        const dy = c.p2[1] - c.p1[1];
        const len = Math.hypot(dx, dy) || 1;
        return [c.p1[0] + (dx * param) / len, c.p1[1] + (dy * param) / len];
      }
      if (c.k === 'bezier') return bezierAt(c.pts, param);
      return [
        c.c[0] + c.u[0] * Math.cos(param) + c.v[0] * Math.sin(param),
        c.c[1] + c.u[1] * Math.cos(param) + c.v[1] * Math.sin(param),
      ];
    },
    evaluateCurve2dD1: (h, param) => ({
      point: nativeAt(asC(h), param),
      tangent: tangentAt(asC(h), param),
    }),
    getCurve2dBounds: (h) => {
      const c = asC(h);
      if (c.k === 'conic') return { first: c.a0, last: c.a1 };
      if (c.k === 'line')
        return { first: 0, last: Math.hypot(c.p2[0] - c.p1[0], c.p2[1] - c.p1[1]) };
      return { first: 0, last: 1 };
    },
    getCurve2dType: (h) => {
      const c = asC(h);
      if (c.k === 'line') return 'LINE';
      if (c.k === 'bezier') return 'BEZIER_CURVE';
      return isCircular(c) ? 'CIRCLE' : 'ELLIPSE';
    },
    reverseCurve2d: (h) => {
      const c = asC(h);
      if (c.k === 'line') {
        const t = c.p1;
        c.p1 = c.p2;
        c.p2 = t;
      } else if (c.k === 'bezier') {
        c.pts.reverse();
      } else {
        const { a0, a1 } = c;
        c.v = [-c.v[0], -c.v[1]];
        c.a0 = -a1;
        c.a1 = -a0;
      }
    },
    copyCurve2d: (h) => structuredClone(asC(h)),
    trimCurve2d: trim,

    // --- general transforms (affine on descriptors) ---
    createIdentityGTrsf2d: () => ({ a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }) as KernelType,
    createTranslationGTrsf2d: (dx, dy) =>
      ({ a: 1, b: 0, c: 0, d: 1, tx: dx, ty: dy }) as KernelType,
    createRotationGTrsf2d: (angle, cx, cy) => {
      const co = Math.cos(angle);
      const si = Math.sin(angle);
      return {
        a: co,
        b: -si,
        c: si,
        d: co,
        tx: cx - (co * cx - si * cy),
        ty: cy - (si * cx + co * cy),
      } as KernelType;
    },
    createScaleGTrsf2d: (f, cx, cy) =>
      ({ a: f, b: 0, c: 0, d: f, tx: cx - f * cx, ty: cy - f * cy }) as KernelType,
    createMirrorGTrsf2d: (cx, cy, mode, ox = 0, oy = 0, dx = 1, dy = 0) => {
      if (mode === 'point')
        return { a: -1, b: 0, c: 0, d: -1, tx: 2 * cx, ty: 2 * cy } as KernelType;
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const a = ux * ux - uy * uy;
      const b = 2 * ux * uy;
      // reflection across line through (ox,oy) dir (ux,uy)
      return {
        a,
        b,
        c: b,
        d: -a,
        tx: ox - (a * ox + b * oy),
        ty: oy - (b * ox - a * oy),
      } as KernelType;
    },
    createAffinityGTrsf2d: (ox, oy, dx, dy, ratio) => {
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      // scale by `ratio` along the direction perpendicular to (ux,uy): keep axis, scale normal
      const nx = -uy;
      const ny = ux;
      // M = I along axis, ratio along normal: M = u u^T + ratio * n n^T
      const a = ux * ux + ratio * nx * nx;
      const b = ux * uy + ratio * nx * ny;
      const c = uy * ux + ratio * ny * nx;
      const d = uy * uy + ratio * ny * ny;
      return { a, b, c, d, tx: ox - (a * ox + b * oy), ty: oy - (c * ox + d * oy) } as KernelType;
    },
    setGTrsf2dTranslationPart: (g, dx, dy) => {
      const m = g as unknown as Affine;
      m.tx = dx;
      m.ty = dy;
    },
    multiplyGTrsf2d: (base, other) => {
      const r = compose(base, other);
      Object.assign(base as unknown as Affine, r);
    },
    transformCurve2dGeneral: (h, g) => transform(asC(h), g),
    translateCurve2d: (h, dx, dy) => transform(asC(h), { a: 1, b: 0, c: 0, d: 1, tx: dx, ty: dy }),
    rotateCurve2d: (h, angle, cx, cy) => {
      const co = Math.cos(angle);
      const si = Math.sin(angle);
      return transform(asC(h), {
        a: co,
        b: -si,
        c: si,
        d: co,
        tx: cx - (co * cx - si * cy),
        ty: cy - (si * cx + co * cy),
      });
    },
    scaleCurve2d: (h, f, cx, cy) =>
      transform(asC(h), {
        a: f,
        b: 0,
        c: 0,
        d: f,
        tx: cx - f * cx,
        ty: cy - f * cy,
      }),
    mirrorCurve2dAtPoint: (h, cx, cy) =>
      transform(asC(h), {
        a: -1,
        b: 0,
        c: 0,
        d: -1,
        tx: 2 * cx,
        ty: 2 * cy,
      }),
    mirrorCurve2dAcrossAxis: (h, ox, oy, dx, dy) => {
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const a = ux * ux - uy * uy;
      const b = 2 * ux * uy;
      return transform(asC(h), {
        a,
        b,
        c: b,
        d: -a,
        tx: ox - (a * ox + b * oy),
        ty: oy - (b * ox - a * oy),
      });
    },
    affinityTransform2d: (h, ox, oy, dx, dy, ratio) => {
      const l = Math.hypot(dx, dy) || 1;
      const ux = dx / l;
      const uy = dy / l;
      const nx = -uy;
      const ny = ux;
      const a = ux * ux + ratio * nx * nx;
      const b = ux * uy + ratio * nx * ny;
      const c = uy * ux + ratio * ny * nx;
      const d = uy * uy + ratio * ny * ny;
      return transform(asC(h), {
        a,
        b,
        c,
        d,
        tx: ox - (a * ox + b * oy),
        ty: oy - (c * ox + d * oy),
      });
    },

    // --- bounding box (mutable JS box) ---
    createBoundingBox2d: () => ({ min: [Infinity, Infinity], max: [-Infinity, -Infinity] }),
    addCurveToBBox2d: (bb, h) => {
      const box = bb as unknown as { min: Vec2; max: Vec2 };
      let pts: Vec2[];
      if (isNative(h)) {
        const c = asC(h);
        if (c.k === 'conic') pts = conicExtremes(c);
        else pts = c.k === 'bezier' ? bezierExtremes(c.pts) : sample(c);
      } else {
        // A curve of the OCCT kernel, for example after a boolean.
        const o = occtOr('addCurveToBBox2d');
        const own = o.createBoundingBox2d();
        o.addCurveToBBox2d(own, h, 0);
        const { xMin, yMin, xMax, yMax } = o.getBBox2dBounds(own);
        pts = [
          [xMin, yMin],
          [xMax, yMax],
        ];
      }
      for (const [x, y] of pts) {
        if (x < box.min[0]) box.min[0] = x;
        if (y < box.min[1]) box.min[1] = y;
        if (x > box.max[0]) box.max[0] = x;
        if (y > box.max[1]) box.max[1] = y;
      }
    },
    getBBox2dBounds: (bb) => {
      const box = bb as unknown as { min: Vec2; max: Vec2 };
      return { xMin: box.min[0], yMin: box.min[1], xMax: box.max[0], yMax: box.max[1] };
    },
    mergeBBox2d: (t, o) => {
      const a = t as unknown as { min: Vec2; max: Vec2 };
      const b = o as unknown as { min: Vec2; max: Vec2 };
      a.min[0] = Math.min(a.min[0], b.min[0]);
      a.min[1] = Math.min(a.min[1], b.min[1]);
      a.max[0] = Math.max(a.max[0], b.max[0]);
      a.max[1] = Math.max(a.max[1], b.max[1]);
    },
    isBBox2dOut: (a, b) => {
      const x = a as unknown as { min: Vec2; max: Vec2 };
      const y = b as unknown as { min: Vec2; max: Vec2 };
      return (
        x.max[0] < y.min[0] || x.min[0] > y.max[0] || x.max[1] < y.min[1] || x.min[1] > y.max[1]
      );
    },
    isBBox2dOutPoint: (bb, x, y) => {
      const box = bb as unknown as { min: Vec2; max: Vec2 };
      return x < box.min[0] || x > box.max[0] || y < box.min[1] || y > box.max[1];
    },

    getCurve2dCircleData: (h) => {
      const c = asC(h);
      if (c.k !== 'conic' || !isCircular(c)) return null;
      return {
        cx: c.c[0],
        cy: c.c[1],
        radius: Math.hypot(c.u[0], c.u[1]),
        isDirect: runsCounterClockwise(c),
      };
    },
    getCurve2dEllipseData: (h) => {
      const c = asC(h);
      if (c.k !== 'conic' || isCircular(c)) return null;
      const { major, minor } = principalAxes(c);
      return {
        majorRadius: Math.hypot(major[0], major[1]),
        minorRadius: Math.hypot(minor[0], minor[1]),
        xAxisAngle: Math.atan2(major[1], major[0]),
        isDirect: runsCounterClockwise(c),
      };
    },

    // --- 2D→3D lift: sample onto the plane, emit a native manifold edge ---
    liftCurve2dToPlane: (h, origin, zDir, xDir): KernelShape => {
      const zx = zDir[0];
      const zy = zDir[1];
      const zz = zDir[2];
      const xx = xDir[0];
      const xy = xDir[1];
      const xz = xDir[2];
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx; // yDir = z × x
      const pts3d = sample(asC(h)).map(([u, v]) => [
        origin[0] + xx * u + yx * v,
        origin[1] + xy * u + yy * v,
        origin[2] + xz * u + yz * v,
      ]);
      return wrap(PLACEHOLDER, makeNode('profileEdge', { pts: pts3d }, [])) as KernelShape;
    },

    // --- OCCT-delegated (no native form): NURBS, exact intersection, surface
    // ops, serialization. Native curve args are reconstructed exactly into OCCT
    // first (toOcct) so the genuinely-OCCT engine receives real B-rep curves.
    makeBSpline2d: (points, options) => occtOr('makeBSpline2d').makeBSpline2d(points, options),
    offsetCurve2d: (c, offset) => occtOr('offsetCurve2d').offsetCurve2d(toOcct(c), offset),
    intersectCurves2d: (c1, c2, tol) => {
      if (!isNative(c1) || !isNative(c2)) {
        return occtOr('intersectCurves2d').intersectCurves2d(toOcct(c1), toOcct(c2), tol);
      }
      const { points, segments } = intersectNative(asC(c1), asC(c2), tol);
      return {
        points: points.map((p): [number, number] => [p[0], p[1]]),
        segments: segments,
      };
    },
    projectPointOnCurve2d: (c, x, y) => {
      if (!isNative(c))
        return occtOr('projectPointOnCurve2d').projectPointOnCurve2d(toOcct(c), x, y);
      const n = asC(c);
      const param = closestParamOn(n, x, y);
      return { param, distance: Math.sqrt(distSqAt(n, param, x, y)) };
    },
    distanceBetweenCurves2d: (c1, c2, s1, e1, s2, e2) => {
      if (!isNative(c1) || !isNative(c2)) {
        const o = occtOr('distanceBetweenCurves2d');
        // The other kernel gives a trimmed curve a range of its own.
        const part = (c: Curve2dHandle, start: number, end: number) => {
          if (!isNative(c) || asC(c).k === 'bezier') return { c: toOcct(c), start, end };
          const trimmed = toOcct(trim(c, start, end));
          const { first, last } = o.getCurve2dBounds(trimmed);
          return { c: trimmed, start: first, end: last };
        };
        const a = part(c1, s1, e1);
        const b = part(c2, s2, e2);
        return o.distanceBetweenCurves2d(a.c, b.c, a.start, a.end, b.start, b.end);
      }
      // Sample one curve and project each sample onto the other: the minimum
      // over a dense sampling is within the sampling step of the true minimum,
      // which is the same accuracy class as the shim's chord tolerance.
      const a = asC(c1);
      const b = asC(c2);
      const N = 256;
      let best = Infinity;
      for (let i = 0; i <= N; i++) {
        const t = s1 + ((e1 - s1) * i) / N;
        const p = nativeAt(a, t);
        const q = closestParamOn(b, p[0], p[1]);
        const qc = Math.min(Math.max(q, Math.min(s2, e2)), Math.max(s2, e2));
        best = Math.min(best, Math.sqrt(distSqAt(b, qc, p[0], p[1])));
      }
      return best;
    },
    approximateCurve2dAsBSpline: (c, tol, cont, maxSeg) =>
      occtOr('approximateCurve2dAsBSpline').approximateCurve2dAsBSpline(
        toOcct(c),
        tol,
        cont,
        maxSeg
      ),
    decomposeBSpline2dToBeziers: (c) =>
      occtOr('decomposeBSpline2dToBeziers').decomposeBSpline2dToBeziers(toOcct(c)),
    // The native descriptor is already a closed value form, so round-tripping
    // it needs no OCCT. Tagged so deserialize can tell it from OCCT payloads.
    serializeCurve2d: (c) =>
      isNative(c)
        ? JSON.stringify({ __nativeC2d: 1, c: asC(c) })
        : occtOr('serializeCurve2d').serializeCurve2d(toOcct(c)),
    deserializeCurve2d: (data) => {
      if (data.startsWith('{"__nativeC2d"')) {
        const { c } = JSON.parse(data) as { c: LineC | ConicC | BezierC };
        // Data of an older version can hold a parameter range that decreases.
        return c.k === 'conic' ? conic(c.c, c.u, c.v, c.a0, c.a1) : { __nativeC2d: true, ...c };
      }
      return occtOr('deserializeCurve2d').deserializeCurve2d(data);
    },
    splitCurve2d: (c, params) => {
      if (!isNative(c)) return occtOr('splitCurve2d').splitCurve2d(toOcct(c), params);
      const n = asC(c);
      const { first, last } = nativeBounds(n);
      const cuts = [
        first,
        ...params.filter((t) => t > first && t < last).sort((a, b) => a - b),
        last,
      ];
      const out: Curve2dHandle[] = [];
      for (let i = 0; i + 1 < cuts.length; i++) {
        out.push(trimNative(n, cuts[i] ?? 0, cuts[i + 1] ?? 0));
      }
      return out;
    },
    getCurve2dBezierPoles: (h) => {
      const c = isNative(h) ? asC(h) : null;
      if (c?.k === 'bezier') return c.pts.map(([x, y]) => [x, y]);
      return occtOr('getCurve2dBezierPoles').getCurve2dBezierPoles(toOcct(h));
    },
    getCurve2dBezierDegree: (c) =>
      occtOr('getCurve2dBezierDegree').getCurve2dBezierDegree(toOcct(c)),
    getCurve2dBSplineData: (c) => occtOr('getCurve2dBSplineData').getCurve2dBSplineData(toOcct(c)),
    buildEdgeOnSurface: (c, surface) =>
      occtOr('buildEdgeOnSurface').buildEdgeOnSurface(toOcct(c), surface),
    extractSurfaceFromFace: (face) => occtOr('extractSurfaceFromFace').extractSurfaceFromFace(face),
    extractCurve2dFromEdge: (edge, face) =>
      occtOr('extractCurve2dFromEdge').extractCurve2dFromEdge(edge, face),
    buildCurves3d: (wire) => {
      occtOr('buildCurves3d').buildCurves3d(wire);
    },
    fixWireOnFace: (wire, face, tol) => occtOr('fixWireOnFace').fixWireOnFace(wire, face, tol),
    fillSurface: (wires, opts) => occtOr('fillSurface').fillSurface(wires, opts),
  };

  // Per-handle dispatch: each native curve-consuming op runs natively only for
  // native handles; an OCCT handle (e.g. a post-boolean blueprint curve)
  // delegates to OCCT. The fast construction path stays native; mixed pipelines
  // stay correct.
  const GUARDED: (keyof Kernel2DCapability)[] = [
    'evaluateCurve2d',
    'evaluateCurve2dD1',
    'getCurve2dBounds',
    'getCurve2dType',
    'reverseCurve2d',
    'copyCurve2d',
    'trimCurve2d',
    'transformCurve2dGeneral',
    'translateCurve2d',
    'rotateCurve2d',
    'scaleCurve2d',
    'mirrorCurve2dAtPoint',
    'mirrorCurve2dAcrossAxis',
    'affinityTransform2d',
    'getCurve2dCircleData',
    'getCurve2dEllipseData',
    'liftCurve2dToPlane',
  ];
  for (const m of GUARDED) {
    const nativeFn = impl[m] as ((...a: unknown[]) => unknown) | undefined;
    if (!nativeFn) continue;
    impl[m] = ((h: Curve2dHandle, ...rest: unknown[]) =>
      isNative(h) ? nativeFn(h, ...rest) : delegate(m, h, ...rest)) as never;
  }

  return impl;
}

export { makeNativeKernel2DOps, isNative };
