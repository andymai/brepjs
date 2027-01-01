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

/** An edge on the 3D BSpline with the knots and the degree of `curve`, and with the given poles. */
export function makeBSplineEdge3d(
  oc: KernelInstance,
  curve: Pick<g2d.BSpline2d, 'knots' | 'multiplicities' | 'degree' | 'isPeriodic'>,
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
