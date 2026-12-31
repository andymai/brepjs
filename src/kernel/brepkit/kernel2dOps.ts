/**
 * 2D curve and bounding-box operations for the brepkit adapter.
 *
 * Pure TypeScript — no WASM boundary crossing for most operations.
 * Methods that require the brepkit kernel take `bk: BrepkitKernel` as their
 * first parameter; the rest work entirely with bk2d module functions and
 * opaque handle casts.
 *
 * @module
 */

import type { BrepkitKernel } from './brepkitWasmTypes.js';
import type { KernelShape, KernelType } from '@/kernel/types.js';
import type { Curve2dHandle, Kernel2DCapability } from '@/kernel/kernel2dTypes.js';
import type { Curve2dObj } from '../geometry2d.js';
import * as bk2d from '../geometry2d.js';
import * as pure2d from '../pure2dOps.js';
import { isBrepkitHandle, unwrap, edgeHandle, faceHandle, edgeParamRange } from './helpers.js';
import { makeLineEdge, interpolatePoints, makeNonPlanarFace } from './constructionOps.js';
import { iterShapes } from './topologyOps.js';
import { vec3At, wasmIndex } from '@/utils/vec3.js';

export * from '../pure2dOps.js';

// ═══════════════════════════════════════════════════════════════════════
// 2D curve manipulation
// ═══════════════════════════════════════════════════════════════════════

export function offsetCurve2d(curve: Curve2dHandle, offset: number): Curve2dHandle {
  // Approximate: sample the curve, offset each point by the normal, rebuild
  const c: Curve2dObj = curve;
  const bounds = bk2d.curveBounds(c);
  const N = 30;
  const poles: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / N;
    const [px, py] = bk2d.evaluateCurve2d(c, t);
    const [tx, ty] = bk2d.tangentCurve2d(c, t);
    const tLen = Math.sqrt(tx * tx + ty * ty);
    if (tLen > 1e-12) {
      // A positive offset goes to the right of the curve, as in OCCT.
      poles.push([px + (ty / tLen) * offset, py - (tx / tLen) * offset]);
    } else {
      poles.push([px, py]);
    }
  }
  return pure2d.makeBSpline2d(poles);
}

// ═══════════════════════════════════════════════════════════════════════
// 2D intersection & distance
// ═══════════════════════════════════════════════════════════════════════

export function projectPointOnCurve2d(
  curve: Curve2dHandle,
  x: number,
  y: number
): { param: number; distance: number } | null {
  const c: Curve2dObj = curve;
  const bounds = bk2d.curveBounds(c);

  // Analytic projection for untrimmed lines
  if (c.__bk2d === 'line') {
    const dx = x - c.ox;
    const dy = y - c.oy;
    const t = Math.max(bounds.first, Math.min(bounds.last, dx * c.dx + dy * c.dy));
    const [px, py] = bk2d.evaluateCurve2d(c, t);
    return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
  }

  // Analytic projection for untrimmed circles
  if (c.__bk2d === 'circle') {
    const angle = Math.atan2(y - c.cy, x - c.cx);
    let t = c.sense ? angle : -angle;
    while (t < 0) t += 2 * Math.PI;
    while (t > 2 * Math.PI) t -= 2 * Math.PI;
    const [px, py] = bk2d.evaluateCurve2d(c, t);
    return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
  }

  // General: brute-force + Newton refinement (handles trimmed, ellipse, bezier, bspline)
  if (!isFinite(bounds.first) || !isFinite(bounds.last)) return null;
  let bestT = bounds.first;
  let bestDist = Infinity;
  const N = 200;
  const dt = (bounds.last - bounds.first) / N;
  for (let i = 0; i <= N; i++) {
    const t = bounds.first + i * dt;
    const [px, py] = bk2d.evaluateCurve2d(c, t);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  // Newton refinement: minimize f(t) = |C(t) - P|^2
  // f'(t) = 2 * dot(C(t) - P, C'(t))
  for (let iter = 0; iter < 10; iter++) {
    const [px, py] = bk2d.evaluateCurve2d(c, bestT);
    const [tx, ty] = bk2d.tangentCurve2d(c, bestT);
    const dot = (px - x) * tx + (py - y) * ty;
    const denom = tx * tx + ty * ty;
    if (denom < 1e-20) break;
    const step = dot / denom;
    const newT = Math.max(bounds.first, Math.min(bounds.last, bestT - step));
    if (Math.abs(newT - bestT) < 1e-14) break;
    bestT = newT;
  }
  const [fx, fy] = bk2d.evaluateCurve2d(c, bestT);
  return { param: bestT, distance: Math.sqrt((fx - x) ** 2 + (fy - y) ** 2) };
}

export function distanceBetweenCurves2d(
  c1: Curve2dHandle,
  c2: Curve2dHandle,
  p1s: number,
  p1e: number,
  p2s: number,
  p2e: number
): number {
  const curve1: Curve2dObj = c1;
  const curve2: Curve2dObj = c2;

  // Phase 1: 50x50 grid scan
  let bestT1 = p1s;
  let bestT2 = p2s;
  let minDistSq = Infinity;
  const N = 50;
  for (let i = 0; i <= N; i++) {
    const t1 = p1s + ((p1e - p1s) * i) / N;
    const [x1, y1] = bk2d.evaluateCurve2d(curve1, t1);
    for (let j = 0; j <= N; j++) {
      const t2 = p2s + ((p2e - p2s) * j) / N;
      const [x2, y2] = bk2d.evaluateCurve2d(curve2, t2);
      const d = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      if (d < minDistSq) {
        minDistSq = d;
        bestT1 = t1;
        bestT2 = t2;
      }
    }
  }

  // Phase 2: Alternating projection refinement
  let t1 = bestT1;
  let t2 = bestT2;
  for (let iter = 0; iter < 20; iter++) {
    // Fix t2, project C2(t2) onto C1 to refine t1
    const [x2, y2] = bk2d.evaluateCurve2d(curve2, t2);
    const proj1 = projectPointOnCurve2d(c1, x2, y2);
    if (proj1) {
      const newT1 = Math.max(p1s, Math.min(p1e, proj1.param));
      const converged1 = Math.abs(newT1 - t1) < 1e-12;
      t1 = newT1;
      if (converged1) break;
    }

    // Fix t1, project C1(t1) onto C2 to refine t2
    const [x1, y1] = bk2d.evaluateCurve2d(curve1, t1);
    const proj2 = projectPointOnCurve2d(c2, x1, y1);
    if (proj2) {
      const newT2 = Math.max(p2s, Math.min(p2e, proj2.param));
      const converged2 = Math.abs(newT2 - t2) < 1e-12;
      t2 = newT2;
      if (converged2) break;
    }
  }

  const [fx1, fy1] = bk2d.evaluateCurve2d(curve1, t1);
  const [fx2, fy2] = bk2d.evaluateCurve2d(curve2, t2);
  return Math.sqrt((fx2 - fx1) ** 2 + (fy2 - fy1) ** 2);
}

// ═══════════════════════════════════════════════════════════════════════
// 2D curve approximation & decomposition
// ═══════════════════════════════════════════════════════════════════════

export function approximateCurve2dAsBSpline(
  curve: Curve2dHandle,
  tol: number,
  cont: 'C0' | 'C1' | 'C2' | 'C3',
  maxSeg: number
): Curve2dHandle {
  // Sample the curve densely and build a B-spline approximation
  const c: Curve2dObj = curve;
  const bounds = bk2d.curveBounds(c);

  // Map continuity to minimum degree
  const contDegMap: Record<string, number> = { C0: 1, C1: 2, C2: 3, C3: 4 };
  const degree = Math.max(3, contDegMap[cont] ?? 4);

  // Start with 100 samples, adaptively increase if error exceeds tolerance
  let N = Math.max(100, maxSeg * 10);
  let poles: [number, number][] = [];
  let maxErr = Infinity;

  for (let attempt = 0; attempt < 3 && maxErr > tol; attempt++) {
    poles = [];
    for (let i = 0; i <= N; i++) {
      const t = bounds.first + ((bounds.last - bounds.first) * i) / N;
      poles.push(bk2d.evaluateCurve2d(c, t));
    }

    // Check approximation error at midpoints between samples
    maxErr = 0;
    for (let i = 0; i < N; i++) {
      const tMid = bounds.first + ((bounds.last - bounds.first) * (i + 0.5)) / N;
      const [ex, ey] = bk2d.evaluateCurve2d(c, tMid);
      // Linear interp between adjacent samples
      const p0 = wasmIndex(poles, i);
      const p1 = wasmIndex(poles, i + 1);
      const mx = (p0[0] + p1[0]) / 2;
      const my = (p0[1] + p1[1]) / 2;
      const err = Math.sqrt((ex - mx) ** 2 + (ey - my) ** 2);
      if (err > maxErr) maxErr = err;
    }

    if (maxErr > tol) N = Math.min(N * 2, 500);
  }

  return pure2d.makeBSpline2d(poles, { degMax: degree });
}

export function decomposeBSpline2dToBeziers(curve: Curve2dHandle): Curve2dHandle[] {
  const c = bk2d.unwrapCurve(curve);
  if (c.__bk2d === 'bezier') return [curve];
  if (c.__bk2d !== 'bspline') {
    // For other types, approximate as B-spline first, then decompose
    const approx = approximateCurve2dAsBSpline(curve, 1e-6, 'C2', 10);
    return decomposeBSpline2dToBeziers(approx);
  }
  // Convert B-spline to cubic Bezier(s) via Hermite interpolation.
  // For multi-span B-splines, split at internal knots.
  // Use the original (possibly trimmed) curve bounds, not the basis bounds,
  // so only Bezier segments within the trim range are emitted.
  const trimBounds = bk2d.curveBounds(curve);
  const first = trimBounds.first;
  const last = trimBounds.last;
  // Collect unique internal knots
  const internalKnots: number[] = [];
  for (const k of c.knots) {
    if (k > first + 1e-12 && k < last - 1e-12) internalKnots.push(k);
  }
  const breakpoints = [first, ...internalKnots, last];
  const result: Curve2dHandle[] = [];
  for (let i = 0; i < breakpoints.length - 1; i++) {
    const t0 = wasmIndex(breakpoints, i);
    const t1 = wasmIndex(breakpoints, i + 1);
    const span = t1 - t0;
    if (span < 1e-15) continue;
    const p0 = bk2d.evaluateCurve2d(c, t0);
    const p3 = bk2d.evaluateCurve2d(c, t1);
    const tan0 = bk2d.tangentCurve2d(c, t0);
    const tan3 = bk2d.tangentCurve2d(c, t1);
    const s = span / 3;
    const bezier: Curve2dObj = {
      __bk2d: 'bezier',
      poles: [
        p0,
        [p0[0] + tan0[0] * s, p0[1] + tan0[1] * s],
        [p3[0] - tan3[0] * s, p3[1] - tan3[1] * s],
        p3,
      ],
    };
    result.push(bezier as Curve2dHandle);
  }
  return result.length > 0 ? result : [curve];
}

// ═══════════════════════════════════════════════════════════════════════
// 2D -> 3D projection (requires brepkit kernel)
// ═══════════════════════════════════════════════════════════════════════

export function liftCurve2dToPlane(
  bk: BrepkitKernel,
  curve: Curve2dHandle,
  origin: [number, number, number],
  planeZ: [number, number, number],
  planeX: [number, number, number]
): KernelShape {
  const c: Curve2dObj = curve;
  // Build Y axis from Z cross X
  const y: [number, number, number] = [
    planeZ[1] * planeX[2] - planeZ[2] * planeX[1],
    planeZ[2] * planeX[0] - planeZ[0] * planeX[2],
    planeZ[0] * planeX[1] - planeZ[1] * planeX[0],
  ];

  // Helper to lift a 2D point onto the plane
  const lift = (u: number, v: number): [number, number, number] => [
    origin[0] + u * planeX[0] + v * y[0],
    origin[1] + u * planeX[1] + v * y[1],
    origin[2] + u * planeX[2] + v * y[2],
  ];

  // Lines: exact 3D line edge (no NURBS interpolation needed)
  if (c.__bk2d === 'line') {
    const p1 = lift(c.ox, c.oy);
    const p2 = lift(c.ox + c.dx * c.len, c.oy + c.dy * c.len);
    return makeLineEdge(bk, p1, p2);
  }

  // Circles/arcs and ellipse arcs: use exact analytic 3D edges via
  // makeCircleArc3d / makeEllipseArc3d when the basis is a circle or ellipse.
  // These produce EdgeCurve::Circle / EdgeCurve::Ellipse edges that extrude
  // into exact CylindricalSurface / elliptical swept faces (not NURBS),
  // matching the reference kernel's topology.
  if (c.__bk2d === 'circle' || c.__bk2d === 'trimmed') {
    // Unwrap trimmed to find the analytic basis.
    // bk2d curve objects have dynamic structure — suppress type-safety here.
    /* eslint-disable @typescript-eslint/no-explicit-any -- bk2d curve internals */
    let basis: any = c;
    while (basis.__bk2d === 'trimmed') basis = basis.basis;

    // Only use exact circle edges if the basis is actually a circle
    if (basis.__bk2d === 'circle') {
      const circ = basis;
      const center3d = lift(circ.cx, circ.cy);
      // Axis direction: CCW circle -> planeZ, CW -> -planeZ
      const axis: [number, number, number] = circ.sense
        ? planeZ
        : [-planeZ[0], -planeZ[1], -planeZ[2]];

      // One edge whatever the span, as the reference kernel builds it: brepkit
      // sweeps an arc counterclockwise about `axis` from its start to its end,
      // which names any span uniquely, and a full circle (start = end) becomes
      // a closed edge.
      const bounds = bk2d.curveBounds(c);
      const [su, sv] = bk2d.evaluateCurve2d(c, bounds.first);
      const [eu, ev] = bk2d.evaluateCurve2d(c, bounds.last);
      return edgeHandle(bk.makeCircleArc3d(...lift(su, sv), ...lift(eu, ev), ...center3d, ...axis));
    }

    // Exact ellipse arcs: EdgeCurve::Ellipse edges via makeEllipseArc3d.
    // brepkit extrudes these over the trimmed arc into an exact elliptical
    // swept surface, so no dense-NURBS approximation is needed.
    if (basis.__bk2d === 'ellipse') {
      const ell = basis;
      const center3d = lift(ell.cx, ell.cy);
      // Major-axis reference direction, lifted as a pure direction (no origin).
      const cosA = Math.cos(ell.xDirAngle);
      const sinA = Math.sin(ell.xDirAngle);
      const refDir: [number, number, number] = [
        cosA * planeX[0] + sinA * y[0],
        cosA * planeX[1] + sinA * y[1],
        cosA * planeX[2] + sinA * y[2],
      ];

      const bounds = bk2d.curveBounds(c);
      const span = bounds.last - bounds.first;

      // brepkit reconstructs the arc by sweeping CCW around `axis` from start
      // to end (domain_with_endpoints), so the axis must encode the actual
      // sweep direction — which trimming can reverse relative to the basis
      // `sense`. An ellipse is star-shaped about its center, so the polar
      // angle around the center is monotonic in the parameter; one small
      // forward step from the start gives the direction unambiguously.
      const eps = span * 1e-4;
      const [p0u, p0v] = bk2d.evaluateCurve2d(c, bounds.first);
      const [p1u, p1v] = bk2d.evaluateCurve2d(c, bounds.first + eps);
      const cross = (p0u - ell.cx) * (p1v - ell.cy) - (p0v - ell.cy) * (p1u - ell.cx);
      // cross > 0 => start->next is CCW around +planeZ.
      const axis: [number, number, number] =
        cross >= 0 ? planeZ : [-planeZ[0], -planeZ[1], -planeZ[2]];

      const end = bk2d.evaluateCurve2d(c, bounds.last);
      return edgeHandle(
        bk.makeEllipseArc3d(
          ...lift(p0u, p0v),
          ...lift(...end),
          ...center3d,
          ...axis,
          ...refDir,
          ell.majorRadius,
          ell.minorRadius
        )
      );
    }

    /* eslint-enable @typescript-eslint/no-explicit-any */

    // Other analytic basis: fall through to generic sampling below
  }

  // For Bezier/BSpline: the lift is affine, so the lifted poles are the 3D
  // curve's own control points. Interpolating through them instead bends the
  // curve out of its control hull: a scoop ramp's quarter-ellipse Bezier,
  // tangent to its wall, crossed 0.32 into the wall it should only touch.
  const clamped =
    c.__bk2d === 'bspline' &&
    !c.isPeriodic &&
    c.multiplicities[0] === c.degree + 1 &&
    c.multiplicities[c.multiplicities.length - 1] === c.degree + 1;
  if (c.__bk2d === 'bezier' || clamped) {
    const points3d = c.poles.map(([u, v]) => lift(u, v));
    if (points3d.length === 2)
      return makeLineEdge(bk, wasmIndex(points3d, 0), wasmIndex(points3d, 1));
    const degree = c.__bk2d === 'bspline' ? c.degree : points3d.length - 1;
    const knots =
      c.__bk2d === 'bspline'
        ? c.knots.flatMap((k, i) => Array<number>(c.multiplicities[i] ?? 1).fill(k))
        : [...Array<number>(degree + 1).fill(0), ...Array<number>(degree + 1).fill(1)];
    const [start, end] = [wasmIndex(points3d, 0), wasmIndex(points3d, points3d.length - 1)];
    const id = bk.makeNurbsEdge(
      start[0],
      start[1],
      start[2],
      end[0],
      end[1],
      end[2],
      degree,
      knots,
      points3d.flatMap(([px, py, pz]) => [px, py, pz]),
      Array<number>(points3d.length).fill(1)
    );
    return edgeHandle(id);
  }

  // For unknown curve types: sample densely and interpolate
  const bounds = bk2d.curveBounds(c);
  const nSamples = 100;
  const points: [number, number, number][] = [];
  for (let i = 0; i <= nSamples; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / nSamples;
    const [u, v] = bk2d.evaluateCurve2d(c, t);
    points.push(lift(u, v));
  }
  return interpolatePoints(bk, points);
}

export function buildEdgeOnSurface(
  bk: BrepkitKernel,
  curve: Curve2dHandle,
  surface: KernelType
): KernelShape {
  // Sample the 2D curve, evaluate surface at those UV points, create 3D edge
  if (!isBrepkitHandle(surface))
    throw new Error('brepkit: buildEdgeOnSurface requires a face handle as surface');
  const fid = unwrap(surface, 'face');
  const c: Curve2dObj = curve;
  const bounds = bk2d.curveBounds(c);

  // For NURBS curves on planar surfaces, we can lift control points directly.
  // For general surfaces, use dense sampling (100 points for accuracy).
  const surfType = bk.getSurfaceType(fid);
  const N = surfType === 'plane' ? 50 : 100;
  const points: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / N;
    const [u, v] = bk2d.evaluateCurve2d(c, t);
    points.push(vec3At(bk.evaluateSurface(fid, u, v)));
  }
  return interpolatePoints(bk, points);
}

export function extractSurfaceFromFace(face: KernelShape): KernelType {
  return face; /* brepkit face IS its surface */
}

type UVSample = { t: number; uv: [number, number] };

/**
 * Adaptively refine a UV sample list by inserting midpoints whenever the
 * sampled UV midpoint deviates from the linear interpolation of its
 * neighbors by more than `threshold`. Stops at `maxSamples` or when no
 * pair exceeds the threshold; cap of 3 refinement passes overall.
 */
function refineUVSamples(
  uvSamples: UVSample[],
  evaluateUV: (t: number) => [number, number],
  maxSamples: number,
  threshold: number
): void {
  let refinements = 0;
  while (uvSamples.length < maxSamples) {
    const insertions: Array<{ index: number; t: number; uv: [number, number] }> = [];
    for (let i = 0; i < uvSamples.length - 1; i++) {
      const a = wasmIndex(uvSamples, i);
      const b = wasmIndex(uvSamples, i + 1);
      const tMid = (a.t + b.t) / 2;
      const uvMid = evaluateUV(tMid);
      const interpU = (a.uv[0] + b.uv[0]) / 2;
      const interpV = (a.uv[1] + b.uv[1]) / 2;
      const deviation = Math.sqrt((uvMid[0] - interpU) ** 2 + (uvMid[1] - interpV) ** 2);
      if (deviation > threshold) {
        insertions.push({ index: i + 1, t: tMid, uv: uvMid });
      }
    }
    if (insertions.length === 0) break;
    let budget = maxSamples - uvSamples.length;
    for (let j = insertions.length - 1; j >= 0 && budget > 0; j--) {
      const ins = wasmIndex(insertions, j);
      uvSamples.splice(ins.index, 0, { t: ins.t, uv: ins.uv });
      budget--;
    }
    refinements++;
    if (refinements > 3) break;
  }
}

export function extractCurve2dFromEdge(
  bk: BrepkitKernel,
  edge: KernelShape,
  face: KernelShape
): Curve2dHandle {
  const eid = unwrap(edge, 'edge');
  const fid = unwrap(face, 'face');

  const [tMin, tMax] = edgeParamRange(bk, eid);

  // Sample the 3D edge curve and project onto the face's UV space.
  // Uses uvFromPoint for proper projection on any surface type (not just planar).
  // Adaptive sampling: start coarse, refine where UV curvature is high.
  const BASE_N = 20;
  const MAX_N = 80;
  const REFINE_THRESHOLD = 0.05; // max UV chord deviation for refinement

  // Initial coarse sample
  const tValues: number[] = [];
  for (let i = 0; i <= BASE_N; i++) {
    tValues.push(tMin + ((tMax - tMin) * i) / BASE_N);
  }

  // Evaluate 3D points -> UV
  const evaluateUV = (t: number): [number, number] => {
    const pt = bk.evaluateEdgeCurve(eid, t);
    const uv = bk.projectPointOnSurface(fid, wasmIndex(pt, 0), wasmIndex(pt, 1), wasmIndex(pt, 2));
    return [wasmIndex(uv, 0), wasmIndex(uv, 1)];
  };

  const uvSamples: UVSample[] = tValues.map((t) => ({ t, uv: evaluateUV(t) }));

  refineUVSamples(uvSamples, evaluateUV, MAX_N, REFINE_THRESHOLD);

  const uvPoints: [number, number][] = uvSamples.map((s) => s.uv);

  if (uvPoints.length >= 2) {
    return pure2d.makeBSpline2d(uvPoints);
  }

  // Fallback: use edge vertices projected to UV
  const verts = bk.getEdgeVertices(eid);
  if (verts.length >= 6) {
    const uv1 = bk.projectPointOnSurface(
      fid,
      wasmIndex(verts, 0),
      wasmIndex(verts, 1),
      wasmIndex(verts, 2)
    );
    const uv2 = bk.projectPointOnSurface(
      fid,
      wasmIndex(verts, 3),
      wasmIndex(verts, 4),
      wasmIndex(verts, 5)
    );
    return bk2d.makeLine2d(
      wasmIndex(uv1, 0),
      wasmIndex(uv1, 1),
      wasmIndex(uv2, 0),
      wasmIndex(uv2, 1)
    );
  }
  throw new Error(`brepkit: extractCurve2dFromEdge: degenerate edge (${verts.length} coords)`);
}

export function buildCurves3d(_wire: KernelShape): void {
  /* No-op: brepkit doesn't separate 2D/3D curve storage */
}

export function fixWireOnFace(
  wire: KernelShape,
  _face: KernelShape,
  _tolerance: number
): KernelShape {
  return wire;
}

export function fillSurface(
  bk: BrepkitKernel,
  wires: KernelShape[],
  _options?: Record<string, unknown>
): KernelShape {
  if (wires.length >= 1) {
    // Try Coons patch for 4-sided boundaries
    const wireEdges = iterShapes(bk, wires[0], 'edge');
    if (wireEdges.length === 4) {
      // Collect boundary curves as polylines (sample each edge)
      const allCoords: number[] = [];
      const curveLengths: number[] = [];
      for (const edge of wireEdges) {
        const edgeId = unwrap(edge, 'edge');
        const [tMin, tMax] = edgeParamRange(bk, edgeId);
        const N = 10;
        const pts: number[] = [];
        for (let i = 0; i <= N; i++) {
          const t = tMin + ((tMax - tMin) * i) / N;
          const p = bk.evaluateEdgeCurve(edgeId, t);
          pts.push(wasmIndex(p, 0), wasmIndex(p, 1), wasmIndex(p, 2));
        }
        allCoords.push(...pts);
        curveLengths.push(N + 1);
      }
      try {
        const faceId: number = bk.fillCoonsPatch(allCoords, curveLengths);
        return faceHandle(faceId);
      } catch (e: unknown) {
        console.warn('brepkit: Coons patch failed, falling back:', e);
      }
    }
  }
  const outerWire = wires[0];
  if (!outerWire) throw new Error('fillSurface: no wires provided');
  return makeNonPlanarFace(bk, outerWire);
}

/** Co-located factory: returns the Kernel2D slice of the adapter bound to `bk`. */
// brepjs-patterns-disable: max-function-lines
export function makeKernel2dOps(bk: BrepkitKernel) {
  return {
    ...pure2d,
    projectPointOnCurve2d,
    distanceBetweenCurves2d,
    approximateCurve2dAsBSpline,
    decomposeBSpline2dToBeziers,
    offsetCurve2d,
    liftCurve2dToPlane: (curve, origin, planeZ, planeX) =>
      liftCurve2dToPlane(bk, curve, origin, planeZ, planeX),
    buildEdgeOnSurface: (curve, surface) => buildEdgeOnSurface(bk, curve, surface),
    extractSurfaceFromFace: (face) => extractSurfaceFromFace(face),
    extractCurve2dFromEdge: (edge, face) => extractCurve2dFromEdge(bk, edge, face),
    buildCurves3d: (wire) => {
      buildCurves3d(wire);
    },
    fixWireOnFace: (wire, face, tolerance) => fixWireOnFace(wire, face, tolerance),
    fillSurface: (wires, options) => fillSurface(bk, wires, options),
  } satisfies Kernel2DCapability;
}
