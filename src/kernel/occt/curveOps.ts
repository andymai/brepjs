/**
 * Curve construction operations for OCCT.
 *
 * Provides BSpline interpolation and approximation from point sets.
 */

import type { KernelInstance, KernelShape, KernelType } from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import { closedSpline } from '@/kernel/closedSpline.js';
import { makeBSplineEdge3d } from './kernel2dOps.js';

export interface InterpolateOptions {
  periodic?: boolean;
  tolerance?: number;
}

export interface ApproximateOptions {
  tolerance?: number;
  degMin?: number;
  degMax?: number;
  smoothing?: [number, number, number] | null;
}

/**
 * Interpolate a BSpline curve through the given points.
 *
 * Uses GeomAPI_PointsToBSpline with tight tolerance as a high-fidelity
 * approximation, since GeomAPI_Interpolate requires TColgp_HArray1OfPnt
 * which may not be available in all WASM builds. A periodic curve is built from
 * the poles of {@link closedSpline}, without the last one, which is the first one again.
 */
export function interpolatePoints(
  oc: KernelInstance,
  points: [number, number, number][],
  options: InterpolateOptions = {}
): KernelShape {
  const { tolerance = 1e-8 } = options;
  if (options.periodic) {
    const { degree, knots, poles } = closedSpline(points);
    const periodic = { degree, knots, multiplicities: knots.map(() => degree), isPeriodic: true };
    return makeBSplineEdge3d(oc, periodic, poles.slice(0, -1));
  }

  // Use high-precision approximation to effectively interpolate
  const pnts = new oc.TColgp_Array1OfPnt_2(1, points.length);
  const reusePnt = new oc.gp_Pnt_1();
  let idx = 1;
  for (const pt of points) {
    reusePnt.SetCoord_2(pt[0], pt[1], pt[2]);
    pnts.SetValue_1(idx++, reusePnt);
  }
  reusePnt.delete();

  const splineBuilder = new oc.GeomAPI_PointsToBSpline_2(
    pnts,
    3,
    8,
    oc.GeomAbs_Shape.GeomAbs_C2,
    tolerance
  );
  pnts.delete();

  if (!splineBuilder.IsDone()) {
    splineBuilder.delete();
    throw new Error('Interpolation failed — GeomAPI_PointsToBSpline did not converge');
  }

  const curve: KernelType = splineBuilder.Curve();
  const geomHandle = new oc.Handle_Geom_Curve_2(curve.get());
  const builder = new oc.BRepBuilderAPI_MakeEdge_24(geomHandle);
  const edge = builder.Edge();

  builder.delete();
  splineBuilder.delete();
  return edge;
}

/**
 * Approximate a BSpline curve through the given points.
 * Uses GeomAPI_PointsToBSpline.
 */
export function approximatePoints(
  oc: KernelInstance,
  points: [number, number, number][],
  options: ApproximateOptions = {}
): KernelShape {
  const { tolerance = 1e-3, degMin = 1, degMax = 6, smoothing = null } = options;

  const pnts = new oc.TColgp_Array1OfPnt_2(1, points.length);
  const reusePnt = new oc.gp_Pnt_1();
  let idx = 1;
  for (const pt of points) {
    reusePnt.SetCoord_2(pt[0], pt[1], pt[2]);
    pnts.SetValue_1(idx++, reusePnt);
  }
  reusePnt.delete();

  let splineBuilder: KernelType;
  if (smoothing) {
    splineBuilder = new oc.GeomAPI_PointsToBSpline_5(
      pnts,
      smoothing[0],
      smoothing[1],
      smoothing[2],
      degMax,
      oc.GeomAbs_Shape.GeomAbs_C2,
      tolerance
    );
  } else {
    splineBuilder = new oc.GeomAPI_PointsToBSpline_2(
      pnts,
      degMin,
      degMax,
      oc.GeomAbs_Shape.GeomAbs_C2,
      tolerance
    );
  }

  pnts.delete();

  if (!splineBuilder.IsDone()) {
    splineBuilder.delete();
    throw new Error('Approximation failed — GeomAPI_PointsToBSpline did not converge');
  }

  const curve = splineBuilder.Curve();
  const geomHandle = new oc.Handle_Geom_Curve_2(curve.get());
  const builder = new oc.BRepBuilderAPI_MakeEdge_24(geomHandle);
  const edge = builder.Edge();

  builder.delete();
  splineBuilder.delete();
  return edge;
}

/** Co-located factory: returns the curve-construction slice of {@link KernelAdapter} bound to `oc`. */
export function makeCurveOps(oc: KernelInstance) {
  return {
    interpolatePoints: (points, options) => interpolatePoints(oc, points, options ?? {}),
    approximatePoints: (points, options) => approximatePoints(oc, points, options ?? {}),
  } satisfies Pick<KernelAdapter, 'interpolatePoints' | 'approximatePoints'>;
}
