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
