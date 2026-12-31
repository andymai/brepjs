/**
 * 2D curve operations for the occt-wasm adapter.
 *
 * occt-wasm doesn't expose Geom2d via Embind, so these methods sit on top
 * of the pure-TS `geometry2d` module (`ow2d`). `pure2dOps` has the ones that
 * the adapters share.
 *
 * @module
 */

import type { KernelShape, KernelType } from '@/kernel/types.js';
import type { Curve2dHandle } from '@/kernel/kernel2dTypes.js';
import * as ow2d from '@/kernel/geometry2d.js';
import type { Bezier2d, BSpline2d, Curve2dObj, Ellipse2d } from '@/kernel/geometry2d.js';
import {
  asBSpline2d,
  bezierSegments2d,
  fitBSpline2d,
  subBSpline2d,
} from '@/kernel/bspline2dFit.js';
import { copyCurve2d, makeBSpline2d } from '@/kernel/pure2dOps.js';
import type { OcctKernelWasm, OcctWasmModule } from './occtWasmTypes.js';
import { handle, unwrap } from './helpers.js';
import { makeEllipseArc, makeEllipseEdge } from './constructionOps.js';
import { curveParameters, curvePointAtParam } from './curveOps.js';
import { uvFromPoint } from './surfaceOps.js';

export * from '@/kernel/pure2dOps.js';

// ─── Curve handle wrappers — identity casts at the kernel boundary ──────────

function c2d(h: Curve2dHandle): Curve2dObj {
  return h;
}

function c2dWrap(obj: Curve2dObj): Curve2dHandle {
  return obj;
}

// ─── Projection and approximation ──────────────────────────────────────

// brepjs-patterns-disable: max-function-lines
export function projectPointOnCurve2d(
  curve: Curve2dHandle,
  x: number,
  y: number
): { param: number; distance: number } | null {
  const c = c2d(curve);
  const bounds = ow2d.curveBounds(c);

  const projectOnBasis = (
    basis: Curve2dObj,
    bFirst: number,
    bLast: number
  ): { param: number; distance: number } | null => {
    if (basis.__bk2d === 'line') {
      const rawT = (x - basis.ox) * basis.dx + (y - basis.oy) * basis.dy;
      const t = Math.max(bFirst, Math.min(bLast, rawT));
      const [px, py] = ow2d.evaluateCurve2d(basis, t);
      return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
    }
    // For circles and general curves: dense sampling, then refine onto the curve.
    const N = 200;
    let bestT = bFirst;
    let bestDist = Infinity;
    for (let i = 0; i <= N; i++) {
      const t = bFirst + ((bLast - bFirst) * i) / N;
      const [px, py] = ow2d.evaluateCurve2d(basis, t);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestT = t;
      }
    }
    const t = ow2d.refineFootPoint(basis, x, y, bestT, bFirst, bLast);
    const [px, py] = ow2d.evaluateCurve2d(basis, t);
    return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
  };

  if (c.__bk2d === 'trimmed') {
    const tStart = c.tStart;
    const tEnd = c.tEnd;
    const basisResult = projectOnBasis(c.basis, tStart, tEnd);
    if (!basisResult) return null;
    const range = tEnd - tStart;
    const trimmedT = range > 1e-15 ? (basisResult.param - tStart) / range : 0;
    return { param: Math.max(0, Math.min(1, trimmedT)), distance: basisResult.distance };
  }

  return projectOnBasis(c, bounds.first, bounds.last);
}

export function distanceBetweenCurves2d(
  c1: Curve2dHandle,
  c2: Curve2dHandle,
  p1Start: number,
  p1End: number,
  p2Start: number,
  p2End: number
): number {
  return ow2d.distanceBetweenCurves2d(c2d(c1), c2d(c2), p1Start, p1End, p2Start, p2End);
}

/**
 * The exact B-spline of a Bezier or B-spline basis over its trim range, traversed
 * from `from` to `to`; null for an empty range.
 */
function trimmedPoleCurve(basis: Bezier2d | BSpline2d, from: number, to: number): BSpline2d | null {
  if (from === to) return null;
  const sub = subBSpline2d(asBSpline2d(basis), Math.min(from, to), Math.max(from, to));
  if (from < to) return sub;
  const reversed = ow2d.reverseCurve2d(sub);
  return reversed.__bk2d === 'bspline' ? reversed : null;
}

/**
 * Degree <= 3 B-spline within `tolerance` of the curve (Geom2dConvert_ApproxCurve
 * with MaxDegree 3, as brepjs calls it); exact where the curve already is one.
 */
export function approximateCurve2dAsBSpline(
  curve: Curve2dHandle,
  tolerance: number,
  maxSegments: number
): Curve2dHandle {
  const cu = ow2d.flattenTrimmed(c2d(curve));
  const basis = cu.__bk2d === 'trimmed' ? cu.basis : cu;
  const poleCurve = basis.__bk2d === 'bspline' || basis.__bk2d === 'bezier' ? basis : null;
  if (poleCurve && asBSpline2d(poleCurve).degree <= 3) {
    if (cu.__bk2d !== 'trimmed') return copyCurve2d(asBSpline2d(poleCurve));
    const exact = trimmedPoleCurve(poleCurve, cu.tStart, cu.tEnd);
    if (exact) return c2dWrap(exact);
  }
  if (cu.__bk2d === 'line') {
    return c2dWrap(
      asBSpline2d(
        ow2d.makeBezier2d([ow2d.evaluateCurve2d(cu, 0), ow2d.evaluateCurve2d(cu, cu.len)])
      )
    );
  }
  const bounds = ow2d.curveBounds(cu);
  return c2dWrap(
    fitBSpline2d((t) => ow2d.evaluateCurve2d(cu, t), bounds.first, bounds.last, tolerance, {
      maxSegments: Math.max(8, maxSegments),
      breaks: ow2d.curveKnotParams(cu),
    })
  );
}

export function decomposeBSpline2dToBeziers(curve: Curve2dHandle): Curve2dHandle[] {
  const cu = ow2d.flattenTrimmed(c2d(curve));
  const basis = cu.__bk2d === 'trimmed' ? cu.basis : cu;
  if (basis.__bk2d !== 'bspline') return [curve];
  const piece = cu.__bk2d === 'trimmed' ? trimmedPoleCurve(basis, cu.tStart, cu.tEnd) : basis;
  if (!piece) return [curve];
  return bezierSegments2d(piece).map((poles) => c2dWrap(ow2d.makeBezier2d(poles)));
}

// ─── Lifting 2D curves to 3D edges ──────────────────────────────────────────

type Vec3 = [number, number, number];

interface PlaneFrame {
  readonly point: (u: number, v: number) => Vec3;
  readonly dir: (u: number, v: number) => Vec3;
  readonly normal: Vec3;
}

function planeFrame(origin: Vec3, z: Vec3, x: Vec3): PlaneFrame {
  const [ox, oy, oz] = origin;
  const [zx, zy, zz] = z;
  const [xx, xy, xz] = x;
  const yx = zy * xz - zz * xy,
    yy = zz * xx - zx * xz,
    yz = zx * xy - zy * xx;
  return {
    point: (u, v) => [ox + u * xx + v * yx, oy + u * xy + v * yy, oz + u * xz + v * yz],
    dir: (u, v) => [u * xx + v * yx, u * xy + v * yy, u * xz + v * yz],
    normal: z,
  };
}

/** Lift an ellipse (or an arc of it over `range`) as an exact OCCT ellipse edge. */
function liftEllipse(
  k: OcctKernelWasm,
  frame: PlaneFrame,
  basis: Ellipse2d,
  range: [number, number] | null
): KernelShape {
  // OCCT arcs run counter-clockwise about their normal from start to end, so a
  // decreasing range becomes the opposite-sense ellipse over the negated range.
  let e = basis;
  let r = range;
  if (r && r[1] < r[0]) {
    e = { ...e, sense: !e.sense };
    r = [-r[0], -r[1]];
  }
  let major = e.majorRadius;
  let minor = e.minorRadius;
  let angle = e.xDirAngle;
  let shift = 0;
  if (major < minor) {
    // gp_Elips needs major >= minor: swap the axes and turn the frame a quarter.
    [major, minor] = [minor, major];
    angle += Math.PI / 2;
    shift = e.sense ? -Math.PI / 2 : Math.PI / 2;
  }
  const n = frame.normal;
  const normal: Vec3 = e.sense ? n : [-n[0], -n[1], -n[2]];
  const center = frame.point(e.cx, e.cy);
  const xDir = frame.dir(Math.cos(angle), Math.sin(angle));
  if (!r || r[1] - r[0] >= 2 * Math.PI - 1e-12) {
    return makeEllipseEdge(k, center, normal, major, minor, xDir);
  }
  return makeEllipseArc(k, center, normal, major, minor, r[0] + shift, r[1] + shift, xDir);
}

function splitBezier(
  poles: [number, number][],
  t: number
): [[number, number][], [number, number][]] {
  const work = poles.map(([x, y]) => [x, y] as [number, number]);
  const n = work.length;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  /* eslint-disable @typescript-eslint/no-non-null-assertion -- indices bounded by the pole count */
  left.push([...work[0]!]);
  right.push([...work[n - 1]!]);
  for (let r = 1; r < n; r++) {
    for (let i = 0; i < n - r; i++) {
      const a = work[i]!;
      const b = work[i + 1]!;
      work[i] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    left.push([...work[0]!]);
    right.push([...work[n - 1 - r]!]);
  }
  /* eslint-enable @typescript-eslint/no-non-null-assertion */
  return [left, right.reverse()];
}

/** Poles of the Bezier restricted to [from, to] (either order), traversed from -> to. */
function bezierSegmentPoles(
  poles: [number, number][],
  from: number,
  to: number
): [number, number][] {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  let seg = poles;
  if (hi < 1) seg = splitBezier(seg, hi)[0];
  if (lo > 0) seg = splitBezier(seg, hi > 0 ? lo / hi : 0)[1];
  return from <= to ? seg : [...seg].reverse();
}

function liftBezier(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  frame: PlaneFrame,
  poles: [number, number][]
): KernelShape {
  const vec = new Module.VectorDouble();
  try {
    for (const [u, v] of poles) for (const x of frame.point(u, v)) vec.push_back(x);
    return handle('edge', k.makeBezierEdge(vec));
  } finally {
    vec.delete();
  }
}

/** Lift a non-periodic B-spline exactly (an affine lift maps poles to poles). */
function liftBSpline(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  frame: PlaneFrame,
  c: BSpline2d
): KernelShape | null {
  if (!k.makeBSplineEdge || c.isPeriodic) return null;
  const poles = new Module.VectorDouble();
  const weights = new Module.VectorDouble();
  const knots = new Module.VectorDouble();
  const mults = new Module.VectorInt();
  try {
    for (const [u, v] of c.poles) for (const x of frame.point(u, v)) poles.push_back(x);
    for (const knot of c.knots) knots.push_back(knot);
    for (const m of c.multiplicities) mults.push_back(m);
    return handle('edge', k.makeBSplineEdge(poles, weights, knots, mults, c.degree, false));
  } finally {
    poles.delete();
    weights.delete();
    knots.delete();
    mults.delete();
  }
}

function liftFitted(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  frame: PlaneFrame,
  cu: Curve2dObj
): KernelShape {
  const bounds = ow2d.curveBounds(cu);
  const bbox = ow2d.createBBox2d();
  ow2d.addCurveToBBox(bbox, cu, 0);
  const extent = Math.hypot(bbox.xMax - bbox.xMin, bbox.yMax - bbox.yMin);
  const knots = ow2d.curveKnotParams(cu);
  const fit = fitBSpline2d(
    (t) => ow2d.evaluateCurve2d(cu, t),
    bounds.first,
    bounds.last,
    1e-9 * Math.max(1, extent),
    { breaks: knots }
  );
  const exact = liftBSpline(k, Module, frame, fit);
  if (exact) return exact;
  const nSamples = Math.max(24, fit.poles.length);
  const span = bounds.last - bounds.first;
  const params: number[] = [];
  for (let i = 0; i <= nSamples; i++) params.push(bounds.first + (span * i) / nSamples);
  // A knot on (or within rounding of) a sample would repeat a point, which
  // makes GeomAPI_Interpolate's system singular.
  for (const t of knots) {
    const nearest =
      bounds.first + (span * Math.round(((t - bounds.first) / span) * nSamples)) / nSamples;
    if (Math.abs(t - nearest) > 1e-9 * span) params.push(t);
  }
  params.sort((a, b) => a - b);
  const distinct = params.filter((t, i) => i === 0 || t - (params[i - 1] ?? t) > 1e-9 * span);
  const vec = new Module.VectorDouble();
  try {
    for (const t of distinct) {
      const [u, v] = ow2d.evaluateCurve2d(cu, t);
      for (const x of frame.point(u, v)) vec.push_back(x);
    }
    return handle('edge', k.interpolatePoints(vec, false));
  } finally {
    vec.delete();
  }
}

export function liftCurve2dToPlane(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  curve: Curve2dHandle,
  planeOrigin: [number, number, number],
  planeZ: [number, number, number],
  planeX: [number, number, number]
): KernelShape {
  const cu = ow2d.flattenTrimmed(c2d(curve));
  const frame = planeFrame(planeOrigin, planeZ, planeX);
  const trimmed = cu.__bk2d === 'trimmed' ? cu : null;
  const basis = trimmed ? trimmed.basis : cu;
  const range: [number, number] | null = trimmed ? [trimmed.tStart, trimmed.tEnd] : null;
  const bounds = ow2d.curveBounds(cu);

  switch (basis.__bk2d) {
    case 'line': {
      const p1 = frame.point(...ow2d.evaluateCurve2d(cu, bounds.first));
      const p2 = frame.point(...ow2d.evaluateCurve2d(cu, bounds.last));
      return handle('edge', k.makeLineEdge(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]));
    }
    case 'circle': {
      if (!range || Math.abs(range[1] - range[0]) >= 2 * Math.PI - 1e-12) {
        const [pcx, pcy, pcz] = frame.point(basis.cx, basis.cy);
        const [zx, zy, zz] = planeZ;
        return handle('edge', k.makeCircleEdge(pcx, pcy, pcz, zx, zy, zz, basis.radius));
      }
      // 3-point arc through three lifted points to ensure endpoint coordinates
      // are bit-identical with the line branches' lifts (so MakeWire merges
      // with default tolerance).
      const p1 = frame.point(...ow2d.evaluateCurve2d(cu, bounds.first));
      const pm = frame.point(...ow2d.evaluateCurve2d(cu, (bounds.first + bounds.last) / 2));
      const p2 = frame.point(...ow2d.evaluateCurve2d(cu, bounds.last));
      return handle(
        'edge',
        k.makeArcEdge(p1[0], p1[1], p1[2], pm[0], pm[1], pm[2], p2[0], p2[1], p2[2])
      );
    }
    case 'ellipse':
      return liftEllipse(k, frame, basis, range);
    case 'bezier':
      return liftBezier(
        k,
        Module,
        frame,
        range ? bezierSegmentPoles(basis.poles, range[0], range[1]) : basis.poles
      );
    case 'bspline': {
      const piece = range ? trimmedPoleCurve(basis, range[0], range[1]) : basis;
      return (piece && liftBSpline(k, Module, frame, piece)) || liftFitted(k, Module, frame, cu);
    }
    case 'trimmed':
      return liftFitted(k, Module, frame, cu);
  }
}

export function buildEdgeOnSurface(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  curve: Curve2dHandle,
  surface: KernelType
): KernelShape {
  const cu = c2d(curve);
  const bounds = ow2d.curveBounds(cu);
  // brepjs-patterns-disable: no-double-cast
  const faceId = unwrap(surface);
  const nSamples = 30;
  const vec = new Module.VectorDouble();
  for (let i = 0; i <= nSamples; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / nSamples;
    const [u, v] = ow2d.evaluateCurve2d(cu, t);
    const pt = k.pointOnSurface(faceId, u, v);
    try {
      vec.push_back(pt.get(0));
      vec.push_back(pt.get(1));
      vec.push_back(pt.get(2));
    } finally {
      pt.delete();
    }
  }
  try {
    return handle('edge', k.interpolatePoints(vec, false));
  } finally {
    vec.delete();
  }
}

export function extractSurfaceFromFace(face: KernelShape): KernelType {
  // occt-wasm uses faces as surface proxies — just pass through.
  // brepjs-patterns-disable: no-double-cast
  return face;
}

export function extractCurve2dFromEdge(
  k: OcctKernelWasm,
  edge: KernelShape,
  face: KernelShape
): Curve2dHandle {
  // occt-wasm exposes no native pcurve adaptor (BRepAdaptor_Curve2d), so
  // reconstruct the edge's 2D curve on the face: sample the 3D edge, project each
  // point onto the face surface via uvFromPoint (GeomAPI_ProjectPointOnSurf), and
  // interpolate a 2D B-spline through the samples, the same projection approach
  // brepkit uses. A curved pcurve is exact at the samples and within the cubic
  // interpolation error between them.
  // Point projection also snaps to the nearest UV branch, so a seam-crossing edge
  // on a periodic surface (cylinder/cone) can jump branches.
  const [first, last] = curveParameters(k, edge);
  const N = 60;
  const points: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = first + ((last - first) * i) / N;
    const uv = uvFromPoint(k, face, curvePointAtParam(k, edge, t));
    if (uv) points.push(uv);
  }
  if (points.length < 2) {
    throw new Error(
      'occt-wasm: extractCurve2dFromEdge could not project the edge onto the face surface'
    );
  }
  return makeBSpline2d(points);
}

export function buildCurves3d(k: OcctKernelWasm, wire: KernelShape): void {
  k.buildCurves3d(unwrap(wire));
}

export function fixWireOnFace(
  k: OcctKernelWasm,
  wire: KernelShape,
  face: KernelShape,
  tolerance: number
): KernelShape {
  return handle('wire', k.fixWireOnFace(unwrap(wire), unwrap(face), tolerance));
}
