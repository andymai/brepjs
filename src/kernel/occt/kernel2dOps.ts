/**
 * 2D geometry operations for OCCT.
 *
 * Pure-2D methods come from the shared pure2dOps and geometry2d modules (no WASM crossing).
 * Bridge methods (2D->3D) construct 3D edges directly using OCCT's 3D APIs,
 * avoiding GeomLib.To3d and toNativeCurve2d entirely.
 *
 * Used by DefaultAdapter to implement Kernel2DCapability.
 */

import type { KernelInstance, KernelShape, KernelType } from '@/kernel/types.js';
import type { Curve2dHandle, Kernel2DCapability } from '@/kernel/kernel2dTypes.js';
import type { Curve2dObj } from '../geometry2d.js';
import * as g2d from '../geometry2d.js';
import * as pure2d from '../pure2dOps.js';
import { makeBezierEdge } from './extendedConstructorOps.js';
import { withOwned } from './owned.js';
import { iterShapes } from './topologyOps.js';
import { downcast } from './geometryQueryOps.js';
import { transform } from './transformOps.js';
import { wasmIndex } from '@/utils/vec3.js';

export * from '../pure2dOps.js';

// ═══════════════════════════════════════════════════════════════════════
// 2D intersection & distance
// ═══════════════════════════════════════════════════════════════════════

export function projectPointOnCurve2d(
  curve: Curve2dHandle,
  x: number,
  y: number
): { param: number; distance: number } | null {
  const c: Curve2dObj = curve;
  const bounds = g2d.curveBounds(c);

  // Analytic projection for untrimmed lines
  if (c.__bk2d === 'line') {
    const ddx = x - c.ox;
    const ddy = y - c.oy;
    const t = Math.max(bounds.first, Math.min(bounds.last, ddx * c.dx + ddy * c.dy));
    const [px, py] = g2d.evaluateCurve2d(c, t);
    return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
  }

  // Analytic projection for untrimmed circles
  if (c.__bk2d === 'circle') {
    const angle = Math.atan2(y - c.cy, x - c.cx);
    let t = c.sense ? angle : -angle;
    while (t < 0) t += 2 * Math.PI;
    while (t > 2 * Math.PI) t -= 2 * Math.PI;
    const [px, py] = g2d.evaluateCurve2d(c, t);
    return { param: t, distance: Math.sqrt((px - x) ** 2 + (py - y) ** 2) };
  }

  // General: brute-force + Newton refinement
  if (!isFinite(bounds.first) || !isFinite(bounds.last)) return null;
  let bestT = bounds.first;
  let bestDist = Infinity;
  const N = 200;
  const dt = (bounds.last - bounds.first) / N;
  for (let i = 0; i <= N; i++) {
    const t = bounds.first + i * dt;
    const [px, py] = g2d.evaluateCurve2d(c, t);
    const dd = (px - x) ** 2 + (py - y) ** 2;
    if (dd < bestDist) {
      bestDist = dd;
      bestT = t;
    }
  }
  for (let iter = 0; iter < 10; iter++) {
    const [px, py] = g2d.evaluateCurve2d(c, bestT);
    const [tvx, tvy] = g2d.tangentCurve2d(c, bestT);
    const dot = (px - x) * tvx + (py - y) * tvy;
    const ddenom = tvx * tvx + tvy * tvy;
    if (ddenom < 1e-20) break;
    const step = dot / ddenom;
    const newT = Math.max(bounds.first, Math.min(bounds.last, bestT - step));
    if (Math.abs(newT - bestT) < 1e-14) break;
    bestT = newT;
  }
  const [fx, fy] = g2d.evaluateCurve2d(c, bestT);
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
    const [x1, y1] = g2d.evaluateCurve2d(curve1, t1);
    for (let j = 0; j <= N; j++) {
      const t2 = p2s + ((p2e - p2s) * j) / N;
      const [x2, y2] = g2d.evaluateCurve2d(curve2, t2);
      const dd = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      if (dd < minDistSq) {
        minDistSq = dd;
        bestT1 = t1;
        bestT2 = t2;
      }
    }
  }

  // Phase 2: Alternating projection refinement
  let t1 = bestT1;
  let t2 = bestT2;
  for (let iter = 0; iter < 20; iter++) {
    const [x2, y2] = g2d.evaluateCurve2d(curve2, t2);
    const proj1 = projectPointOnCurve2d(c1, x2, y2);
    if (proj1) {
      const newT1 = Math.max(p1s, Math.min(p1e, proj1.param));
      const converged1 = Math.abs(newT1 - t1) < 1e-12;
      t1 = newT1;
      if (converged1) break;
    }

    const [x1, y1] = g2d.evaluateCurve2d(curve1, t1);
    const proj2 = projectPointOnCurve2d(c2, x1, y1);
    if (proj2) {
      const newT2 = Math.max(p2s, Math.min(p2e, proj2.param));
      const converged2 = Math.abs(newT2 - t2) < 1e-12;
      t2 = newT2;
      if (converged2) break;
    }
  }

  const [fx1, fy1] = g2d.evaluateCurve2d(curve1, t1);
  const [fx2, fy2] = g2d.evaluateCurve2d(curve2, t2);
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
  const c: Curve2dObj = curve;
  const bounds = g2d.curveBounds(c);

  const contDegMap: Record<string, number> = { C0: 1, C1: 2, C2: 3, C3: 4 };
  const degree = Math.max(3, contDegMap[cont] ?? 4);

  let curN = Math.max(100, maxSeg * 10);
  let poles: [number, number][] = [];
  let maxErr = Infinity;

  for (let attempt = 0; attempt < 3 && maxErr > tol; attempt++) {
    poles = [];
    for (let i = 0; i <= curN; i++) {
      const t = bounds.first + ((bounds.last - bounds.first) * i) / curN;
      poles.push(g2d.evaluateCurve2d(c, t));
    }

    maxErr = 0;
    for (let i = 0; i < curN; i++) {
      const tMid = bounds.first + ((bounds.last - bounds.first) * (i + 0.5)) / curN;
      const [ex, ey] = g2d.evaluateCurve2d(c, tMid);
      const p0 = wasmIndex(poles, i);
      const p1 = wasmIndex(poles, i + 1);
      const mx = (p0[0] + p1[0]) / 2;
      const my = (p0[1] + p1[1]) / 2;
      const err = Math.sqrt((ex - mx) ** 2 + (ey - my) ** 2);
      if (err > maxErr) maxErr = err;
    }

    if (maxErr > tol) curN = Math.min(curN * 2, 500);
  }

  return pure2d.makeBSpline2d(poles, { degMax: degree });
}

export function decomposeBSpline2dToBeziers(curve: Curve2dHandle): Curve2dHandle[] {
  const c = g2d.unwrapCurve(curve);
  if (c.__bk2d === 'bezier') return [curve];
  if (c.__bk2d !== 'bspline') {
    const approx = approximateCurve2dAsBSpline(curve, 1e-6, 'C2', 10);
    return decomposeBSpline2dToBeziers(approx);
  }
  const trimBounds = g2d.curveBounds(curve);
  const first = trimBounds.first;
  const last = trimBounds.last;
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
    const p0 = g2d.evaluateCurve2d(c, t0);
    const p3 = g2d.evaluateCurve2d(c, t1);
    const tan0 = g2d.tangentCurve2d(c, t0);
    const tan3 = g2d.tangentCurve2d(c, t1);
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
// 3D edge helpers for bridge methods (private)
// ═══════════════════════════════════════════════════════════════════════

/** Create a straight 3D edge between two points. */
function makeLineEdge3d(
  oc: KernelInstance,
  p1: [number, number, number],
  p2: [number, number, number]
): KernelShape {
  const gp1 = new oc.gp_Pnt_3(p1[0], p1[1], p1[2]);
  const gp2 = new oc.gp_Pnt_3(p2[0], p2[1], p2[2]);
  const builder = new oc.BRepBuilderAPI_MakeEdge_3(gp1, gp2);
  const edge = builder.Edge();
  builder.delete();
  gp1.delete();
  gp2.delete();
  return edge;
}

/** Create a circular arc edge through 3 points. */
function makeCircleArcEdge3d(
  oc: KernelInstance,
  startPt: [number, number, number],
  midPt: [number, number, number],
  endPt: [number, number, number]
): KernelShape {
  const gpStart = new oc.gp_Pnt_3(startPt[0], startPt[1], startPt[2]);
  const gpMid = new oc.gp_Pnt_3(midPt[0], midPt[1], midPt[2]);
  const gpEnd = new oc.gp_Pnt_3(endPt[0], endPt[1], endPt[2]);
  const arcMaker = new oc.GC_MakeArcOfCircle_4(gpStart, gpMid, gpEnd);
  const arcGeom = arcMaker.Value().get();
  const curveHandle = new oc.Handle_Geom_Curve_2(arcGeom);
  const edgeBuilder = new oc.BRepBuilderAPI_MakeEdge_24(curveHandle);
  const edge = edgeBuilder.Edge();
  edgeBuilder.delete();
  curveHandle.delete();
  gpStart.delete();
  gpMid.delete();
  gpEnd.delete();
  return edge;
}

/** Interpolate a 3D BSpline through the given points and return an edge. */
function makeBSplineEdge3d(
  oc: KernelInstance,
  curve: g2d.BSpline2d,
  poles: [number, number, number][]
): KernelShape {
  const { knots, multiplicities, degree, isPeriodic } = curve;
  return withOwned((own) => {
    const poleArray = own(new oc.TColgp_Array1OfPnt_2(1, poles.length));
    poles.forEach(([x, y, z], i) => {
      poleArray.SetValue_1(i + 1, own(new oc.gp_Pnt_3(x, y, z)));
    });
    const knotArray = own(new oc.TColStd_Array1OfReal_2(1, knots.length));
    knots.forEach((knot, i) => knotArray.SetValue_1(i + 1, knot));
    const multArray = own(new oc.TColStd_Array1OfInteger_2(1, multiplicities.length));
    multiplicities.forEach((mult, i) => multArray.SetValue_1(i + 1, mult));

    const spline = new oc.Geom_BSplineCurve_1(poleArray, knotArray, multArray, degree, isPeriodic);
    const handle = own(new oc.Handle_Geom_Curve_2(spline));
    return own(new oc.BRepBuilderAPI_MakeEdge_24(handle)).Edge();
  });
}

function interpolatePoints3d(oc: KernelInstance, points: [number, number, number][]): KernelShape {
  const pnts = new oc.TColgp_Array1OfPnt_2(1, points.length);
  const reusePnt = new oc.gp_Pnt_1();
  for (let i = 0; i < points.length; i++) {
    const p = wasmIndex(points, i);
    reusePnt.SetCoord_2(p[0], p[1], p[2]);
    pnts.SetValue_1(i + 1, reusePnt);
  }
  reusePnt.delete();

  const interp = new oc.GeomAPI_PointsToBSpline_2(pnts, 3, 8, oc.GeomAbs_Shape.GeomAbs_C2, 1e-6);
  pnts.delete();

  if (!interp.IsDone()) {
    interp.delete();
    throw new Error('Interpolation failed — GeomAPI_PointsToBSpline did not converge');
  }

  const curve3d = interp.Curve();
  const geomHandle = new oc.Handle_Geom_Curve_2(curve3d.get());
  const builder = new oc.BRepBuilderAPI_MakeEdge_24(geomHandle);
  const edge = builder.Edge();
  builder.delete();
  interp.delete();
  return edge;
}

// ═══════════════════════════════════════════════════════════════════════
// 2D -> 3D projection (bridge methods — require OCCT kernel)
// ═══════════════════════════════════════════════════════════════════════

export function liftCurve2dToPlane(
  oc: KernelInstance,
  curve: Curve2dHandle,
  planeOrigin: [number, number, number],
  planeZ: [number, number, number],
  planeX: [number, number, number]
): KernelShape {
  const c: Curve2dObj = curve;
  // Y axis = Z cross X
  const y: [number, number, number] = [
    planeZ[1] * planeX[2] - planeZ[2] * planeX[1],
    planeZ[2] * planeX[0] - planeZ[0] * planeX[2],
    planeZ[0] * planeX[1] - planeZ[1] * planeX[0],
  ];

  const lift = (u: number, v: number): [number, number, number] => [
    planeOrigin[0] + u * planeX[0] + v * y[0],
    planeOrigin[1] + u * planeX[1] + v * y[1],
    planeOrigin[2] + u * planeX[2] + v * y[2],
  ];

  // Lines: exact 3D line edge
  if (c.__bk2d === 'line') {
    return makeLineEdge3d(oc, lift(c.ox, c.oy), lift(c.ox + c.dx * c.len, c.oy + c.dy * c.len));
  }

  // Circles/arcs: use exact Circle3D edges when the basis is a circle
  if (c.__bk2d === 'circle' || c.__bk2d === 'trimmed') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- geometry2d internal
    let basis: any = c;
    while (basis.__bk2d === 'trimmed') basis = basis.basis;

    if (basis.__bk2d === 'circle') {
      const circ = basis;
      const center3d = lift(circ.cx, circ.cy);
      const axisDir: [number, number, number] = circ.sense
        ? planeZ
        : [-planeZ[0], -planeZ[1], -planeZ[2]];

      const flat = g2d.flattenTrimmed(c);

      // Full circle: create single OCCT circle edge
      if (flat.__bk2d !== 'trimmed' || Math.abs(flat.tEnd - flat.tStart) >= 2 * Math.PI - 1e-12) {
        const start = lift(...g2d.evaluateCurve2d(c, g2d.curveBounds(c).first));
        return withOwned((own) => {
          const gpCenter = own(new oc.gp_Pnt_3(...center3d));
          const gpDir = own(new oc.gp_Dir_5(...axisDir));
          const gpStartDir = own(
            new oc.gp_Dir_5(start[0] - center3d[0], start[1] - center3d[1], start[2] - center3d[2])
          );
          const gpAx2 = own(new oc.gp_Ax2_2(gpCenter, gpDir, gpStartDir));
          const gpCirc = own(new oc.gp_Circ_2(gpAx2, circ.radius));
          return own(new oc.BRepBuilderAPI_MakeEdge_8(gpCirc)).Edge();
        });
      }

      // Arc (trimmed circle): create arc edge via 3-point construction
      const bounds = g2d.curveBounds(c);
      const [su, sv] = g2d.evaluateCurve2d(c, bounds.first);
      const [mu, mv] = g2d.evaluateCurve2d(c, (bounds.first + bounds.last) / 2);
      const [eu, ev] = g2d.evaluateCurve2d(c, bounds.last);
      return makeCircleArcEdge3d(oc, lift(su, sv), lift(mu, mv), lift(eu, ev));
    }
    // Non-circle trimmed: fall through to generic sampling
  }

  // Bezier/BSpline: the lift is affine, so the lifted poles are the control
  // points of the 3D curve
  if (c.__bk2d === 'bezier' || c.__bk2d === 'bspline') {
    const pts3d = c.poles.map(([u, v]) => lift(u, v));
    if (pts3d.length === 2) return makeLineEdge3d(oc, wasmIndex(pts3d, 0), wasmIndex(pts3d, 1));
    return c.__bk2d === 'bezier' ? makeBezierEdge(oc, pts3d) : makeBSplineEdge3d(oc, c, pts3d);
  }

  // General: sample + lift + interpolate
  const bounds = g2d.curveBounds(c);
  const nSamples = 60;
  const pts3d: [number, number, number][] = [];
  for (let i = 0; i <= nSamples; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / nSamples;
    const [u, v] = g2d.evaluateCurve2d(c, t);
    pts3d.push(lift(u, v));
  }
  return interpolatePoints3d(oc, pts3d);
}

export function buildEdgeOnSurface(
  oc: KernelInstance,
  curve: Curve2dHandle,
  surface: KernelType
): KernelShape {
  const c: Curve2dObj = curve;
  const bounds = g2d.curveBounds(c);
  const N = 60;
  const pts3d: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = bounds.first + ((bounds.last - bounds.first) * i) / N;
    const [u, v] = g2d.evaluateCurve2d(c, t);
    // Evaluate OCCT surface at (u,v) — surface is a Handle_Geom_Surface
    const gpPnt = surface.get().Value(u, v);
    pts3d.push([gpPnt.X(), gpPnt.Y(), gpPnt.Z()]);
    gpPnt.delete();
  }
  return interpolatePoints3d(oc, pts3d);
}

export function extractSurfaceFromFace(oc: KernelInstance, face: KernelShape): KernelType {
  return oc.BRep_Tool.Surface_2(face);
}

export function extractCurve2dFromEdge(
  oc: KernelInstance,
  edge: KernelShape,
  face: KernelShape
): Curve2dHandle {
  const adaptor = new oc.BRepAdaptor_Curve2d_2(edge, face);
  const first = Number(adaptor.FirstParameter());
  const last = Number(adaptor.LastParameter());
  const N = 30;
  const points: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = first + ((last - first) * i) / N;
    const pt = adaptor.Value(t);
    points.push([pt.X(), pt.Y()]);
    pt.delete();
  }
  adaptor.delete();
  return pure2d.makeBSpline2d(points);
}

export function buildCurves3d(oc: KernelInstance, wire: KernelShape): void {
  oc.BRepLib.BuildCurves3d_2(wire);
}

export function fixWireOnFace(
  oc: KernelInstance,
  wire: KernelShape,
  face: KernelShape,
  tolerance: number
): KernelShape {
  // ShapeFix writes the new curves into the edges, which other shapes can share.
  return withOwned((own) => {
    const copy = own(transform(oc, wire, own(new oc.gp_Trsf_1())));
    const fixer = own(new oc.ShapeFix_Wire_2(own(downcast(oc, copy, 'wire')), face, tolerance));
    fixer.FixEdgeCurves();
    return fixer.Wire();
  });
}

// ═══════════════════════════════════════════════════════════════════════
// Surface filling (requires OCCT kernel)
// ═══════════════════════════════════════════════════════════════════════

export function fillSurface(
  oc: KernelInstance,
  wires: KernelShape[],
  options: {
    order?: number;
    nbPtsOnCur?: number;
    nbIter?: number;
    tol3d?: number;
    tol2d?: number;
    maxDeg?: number;
    maxSeg?: number;
  } = {}
): KernelShape {
  const {
    order = 3,
    nbPtsOnCur = 15,
    nbIter = 2,
    tol3d = 1e-5,
    tol2d = 1e-4,
    maxDeg = 8,
    maxSeg = 9,
  } = options;

  const builder = new oc.BRepOffsetAPI_MakeFilling(
    order,
    nbPtsOnCur,
    nbIter,
    false,
    tol3d,
    tol2d,
    1e-2,
    0.1,
    maxDeg,
    maxSeg
  );

  for (let wi = 0; wi < wires.length; wi++) {
    const edges = iterShapes(oc, wires[wi], 'edge');
    for (const edge of edges) {
      builder.Add_1(edge, oc.GeomAbs_Shape.GeomAbs_C0, wi === 0);
    }
  }

  const progress = new oc.Message_ProgressRange_1();
  builder.Build(progress);
  const shape = builder.Shape();
  builder.delete();
  progress.delete();
  return shape;
}

/** Co-located factory: returns the Kernel2D slice of the adapter bound to `oc`. */
// brepjs-patterns-disable: max-function-lines
export function makeKernel2dOps(oc: KernelInstance) {
  return {
    ...pure2d,
    projectPointOnCurve2d,
    distanceBetweenCurves2d,
    approximateCurve2dAsBSpline,
    decomposeBSpline2dToBeziers,
    liftCurve2dToPlane: (curve, planeOrigin, planeZ, planeX) =>
      liftCurve2dToPlane(oc, curve, planeOrigin, planeZ, planeX),
    buildEdgeOnSurface: (curve, surface) => buildEdgeOnSurface(oc, curve, surface),
    extractSurfaceFromFace: (face) => extractSurfaceFromFace(oc, face),
    extractCurve2dFromEdge: (edge, face) => extractCurve2dFromEdge(oc, edge, face),
    buildCurves3d: (wire) => {
      buildCurves3d(oc, wire);
    },
    fixWireOnFace: (wire, face, tolerance) => fixWireOnFace(oc, wire, face, tolerance),
    fillSurface: (wires, options) => fillSurface(oc, wires, options),
  } satisfies Kernel2DCapability;
}
