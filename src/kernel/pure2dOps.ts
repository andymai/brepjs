/**
 * 2D operations that need no kernel. A curve handle is a plain `Curve2dObj`
 * of `geometry2d`, so the B-rep adapters share this code.
 *
 * @module
 */

import type { KernelType } from './types.js';
import type { Curve2dHandle, BBox2dHandle } from './kernel2dTypes.js';
import type { Affine2d, Curve2dObj } from './geometry2d.js';
import * as g2d from './geometry2d.js';
import { asBSpline2d, bezierSegments2d, fitBSpline2d } from './bspline2dFit.js';

export {
  makeLine2d,
  makeCircle2d,
  makeArc2dThreePoints,
  makeArc2dTangent,
  makeEllipse2d,
  makeBezier2d,
  evaluateCurve2d,
  curveBounds as getCurve2dBounds,
  offsetCurve2d,
  translateCurve2d,
  rotateCurve2d,
  scaleCurve2d,
  mirrorAtPoint as mirrorCurve2dAtPoint,
  mirrorAcrossAxis as mirrorCurve2dAcrossAxis,
  affineCurve2d as transformCurve2dGeneral,
  intersectCurves2dFn as intersectCurves2d,
  distanceBetweenCurves2d,
  createBBox2d as createBoundingBox2d,
  addCurveToBBox as addCurveToBBox2d,
  serializeCurve2d,
  deserializeCurve2d,
} from './geometry2d.js';
export { splineThroughPoints2d as makeBSpline2d } from './bspline2dFit.js';

// ─── Points, directions and axes ────────────────────────────────────────────

export function createPoint2d(x: number, y: number): KernelType {
  return { x, y };
}

export { createPoint2d as createVector2d };

export function createDirection2d(x: number, y: number): KernelType {
  const length = Math.hypot(x, y);
  if (length < 1e-15) throw new Error('createDirection2d called with zero-length vector');
  return { x: x / length, y: y / length };
}

export function createAxis2d(px: number, py: number, dx: number, dy: number): KernelType {
  return { px, py, dx, dy, delete() {} };
}

export function wrapCurve2dHandle(handle: KernelType): Curve2dHandle {
  return handle;
}

export { wrapCurve2dHandle as createCurve2dAdaptor };

// ─── Curves ─────────────────────────────────────────────────────────────────

export function makeEllipseArc2d(
  cx: number,
  cy: number,
  majorRadius: number,
  minorRadius: number,
  startAngle: number,
  endAngle: number,
  xDirX?: number,
  xDirY?: number,
  sense?: boolean
): Curve2dHandle {
  const ellipse = g2d.makeEllipse2d(cx, cy, majorRadius, minorRadius, xDirX, xDirY, sense);
  return g2d.trimEllipse(ellipse, startAngle, endAngle);
}

export function evaluateCurve2dD1(
  curve: Curve2dHandle,
  param: number
): { point: [number, number]; tangent: [number, number] } {
  return { point: g2d.evaluateCurve2d(curve, param), tangent: g2d.tangentCurve2d(curve, param) };
}

export function getCurve2dType(curve: Curve2dHandle): string {
  return g2d.curveTypeName(g2d.unwrapCurve(curve));
}

export function copyCurve2d(curve: Curve2dHandle): Curve2dHandle {
  return g2d.deserializeCurve2d(g2d.serializeCurve2d(curve));
}

export function trimCurve2d(curve: Curve2dHandle, start: number, end: number): Curve2dHandle {
  // The basis is a copy, as in Geom2d_TrimmedCurve, so an in-place reverse of `curve`
  // does not move this trim.
  return { __bk2d: 'trimmed', basis: copyCurve2d(curve), tStart: start, tEnd: end };
}

export function reverseCurve2d(curve: Curve2dHandle): void {
  // In place, as Geom2d_Curve::Reverse: the handle object takes the reversed fields.
  Object.assign(curve, g2d.reverseCurve2d(curve));
}

export function splitCurve2d(curve: Curve2dHandle, params: number[]): Curve2dHandle[] {
  const { first, last } = g2d.curveBounds(curve);
  const ends = [...[...params].sort((a, b) => a - b), last];
  let start = first;
  return ends.map((end) => {
    const piece = trimCurve2d(curve, start, end);
    start = end;
    return piece;
  });
}

// ─── General transforms: `Affine2d` objects ─────────────────────────────────

function affine(m: Affine2d): KernelType {
  return { ...m, delete() {} };
}

export function createTranslationGTrsf2d(dx: number, dy: number): KernelType {
  return affine({ a: 1, b: 0, c: 0, d: 1, tx: dx, ty: dy });
}

export function createIdentityGTrsf2d(): KernelType {
  return createTranslationGTrsf2d(0, 0);
}

/** The linear map [[a, b], [c, d]] that keeps the point (x, y) in its position. */
function affineAbout(x: number, y: number, a: number, b: number, c: number, d: number): KernelType {
  return affine({ a, b, c, d, tx: x - a * x - b * y, ty: y - c * x - d * y });
}

/**
 * Multiplies the distance to the axis through (originX, originY) by `ratio`, as
 * gp_GTrsf2d::SetAffinity does.
 */
export function createAffinityGTrsf2d(
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  ratio: number
): KernelType {
  const length = Math.hypot(dirX, dirY);
  if (length < 1e-15) return createIdentityGTrsf2d();
  const px = -dirY / length;
  const py = dirX / length;
  const k = ratio - 1;
  const b = k * px * py;
  return affineAbout(originX, originY, 1 + k * px * px, b, b, 1 + k * py * py);
}

export function affinityTransform2d(
  curve: Curve2dHandle,
  axisOriginX: number,
  axisOriginY: number,
  axisDirX: number,
  axisDirY: number,
  ratio: number
): Curve2dHandle {
  return g2d.affineCurve2d(
    curve,
    createAffinityGTrsf2d(axisOriginX, axisOriginY, axisDirX, axisDirY, ratio)
  );
}

export function createScaleGTrsf2d(factor: number, cx: number, cy: number): KernelType {
  return affineAbout(cx, cy, factor, 0, 0, factor);
}

export function createMirrorGTrsf2d(
  cx: number,
  cy: number,
  mode: 'point' | 'axis',
  originX = 0,
  originY = 0,
  dirX = 0,
  dirY = 0
): KernelType {
  if (mode === 'point') return createScaleGTrsf2d(-1, cx, cy);
  return createAffinityGTrsf2d(originX, originY, dirX, dirY, -1);
}

export function createRotationGTrsf2d(angle: number, cx: number, cy: number): KernelType {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return affineAbout(cx, cy, cos, -sin, sin, cos);
}

export function setGTrsf2dTranslationPart(gtrsf: KernelType, dx: number, dy: number): void {
  gtrsf.tx = dx;
  gtrsf.ty = dy;
}

/** base = base * other */
export function multiplyGTrsf2d(base: KernelType, other: KernelType): void {
  const m: Affine2d = base;
  const o: Affine2d = other;
  const product: Affine2d = {
    a: m.a * o.a + m.b * o.c,
    b: m.a * o.b + m.b * o.d,
    c: m.c * o.a + m.d * o.c,
    d: m.c * o.b + m.d * o.d,
    tx: m.a * o.tx + m.b * o.ty + m.tx,
    ty: m.c * o.tx + m.d * o.ty + m.ty,
  };
  Object.assign(base, product);
}

// ─── Projection and approximation ────────────────────────────────────────

export function projectPointOnCurve2d(
  curve: Curve2dHandle,
  x: number,
  y: number
): { param: number; distance: number } {
  const c: Curve2dObj = curve;
  const { first, last } = g2d.curveBounds(c);
  const [basis, from, to] = c.__bk2d === 'trimmed' ? [c.basis, c.tStart, c.tEnd] : [c, first, last];

  let t: number;
  if (basis.__bk2d === 'line') {
    const foot = (x - basis.ox) * basis.dx + (y - basis.oy) * basis.dy;
    t = Math.max(Math.min(from, to), Math.min(Math.max(from, to), foot));
  } else {
    const samples = 200;
    let nearest = from;
    let nearestDistance = Infinity;
    for (let i = 0; i <= samples; i++) {
      const sample = from + ((to - from) * i) / samples;
      const [px, py] = g2d.evaluateCurve2d(basis, sample);
      const distance = Math.hypot(px - x, py - y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = sample;
      }
    }
    t = g2d.refineFootPoint(basis, x, y, nearest, from, to);
  }

  const [px, py] = g2d.evaluateCurve2d(basis, t);
  const distance = Math.hypot(px - x, py - y);
  if (c.__bk2d !== 'trimmed') return { param: t, distance };
  return { param: from === to ? 0 : (t - from) / (to - from), distance };
}

/**
 * Degree <= 3 B-spline within `tolerance` of the curve (Geom2dConvert_ApproxCurve
 * with MaxDegree 3, as brepjs calls it); exact where the curve already is one.
 */
export function approximateCurve2dAsBSpline(
  curve: Curve2dHandle,
  tolerance: number,
  _continuity: 'C0' | 'C1' | 'C2' | 'C3',
  maxSegments: number
): Curve2dHandle {
  const cu = g2d.flattenTrimmed(curve);
  const basis = cu.__bk2d === 'trimmed' ? cu.basis : cu;
  const poleCurve = basis.__bk2d === 'bspline' || basis.__bk2d === 'bezier' ? basis : null;
  if (poleCurve && asBSpline2d(poleCurve).degree <= 3) {
    if (cu.__bk2d !== 'trimmed') return copyCurve2d(asBSpline2d(poleCurve));
    const exact = g2d.trimmedPoleCurve(poleCurve, cu.tStart, cu.tEnd);
    if (exact) return exact;
  }
  if (cu.__bk2d === 'line') {
    return asBSpline2d(
      g2d.makeBezier2d([g2d.evaluateCurve2d(cu, 0), g2d.evaluateCurve2d(cu, cu.len)])
    );
  }
  return fitCurve2d(cu, tolerance, maxSegments);
}

function fitCurve2d(curve: Curve2dObj, tolerance: number, maxSegments: number): Curve2dHandle {
  const { first, last } = g2d.curveBounds(curve);
  return fitBSpline2d((t) => g2d.evaluateCurve2d(curve, t), first, last, tolerance, {
    maxSegments: Math.max(8, maxSegments),
    breaks: g2d.curveKnotParams(curve),
  });
}

export function decomposeBSpline2dToBeziers(curve: Curve2dHandle): Curve2dHandle[] {
  const cu = g2d.flattenTrimmed(curve);
  const basis = cu.__bk2d === 'trimmed' ? cu.basis : cu;
  if (basis.__bk2d !== 'bspline') return [curve];
  const piece = cu.__bk2d === 'trimmed' ? g2d.trimmedPoleCurve(basis, cu.tStart, cu.tEnd) : basis;
  // The exact slice needs a piece in the range of its curve, so a different piece is fitted first.
  if (!piece) return decomposeBSpline2dToBeziers(fitCurve2d(cu, 1e-6, 200));
  return bezierSegments2d(piece).map((poles) => g2d.makeBezier2d(poles));
}

// ─── Bounding boxes ─────────────────────────────────────────────────────────

export function getBBox2dBounds(bbox: BBox2dHandle): {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
} {
  return { xMin: bbox.xMin, yMin: bbox.yMin, xMax: bbox.xMax, yMax: bbox.yMax };
}

export function mergeBBox2d(target: BBox2dHandle, other: BBox2dHandle): void {
  target.xMin = Math.min(target.xMin, other.xMin);
  target.yMin = Math.min(target.yMin, other.yMin);
  target.xMax = Math.max(target.xMax, other.xMax);
  target.yMax = Math.max(target.yMax, other.yMax);
}

export function isBBox2dOut(a: BBox2dHandle, b: BBox2dHandle): boolean {
  return a.xMax < b.xMin || b.xMax < a.xMin || a.yMax < b.yMin || b.yMax < a.yMin;
}

export function isBBox2dOutPoint(bbox: BBox2dHandle, x: number, y: number): boolean {
  return x < bbox.xMin || x > bbox.xMax || y < bbox.yMin || y > bbox.yMax;
}

// ─── Data of a curve ────────────────────────────────────────────────────────

export function getCurve2dCircleData(
  curve: Curve2dHandle
): { cx: number; cy: number; radius: number; isDirect: boolean } | null {
  const c = g2d.unwrapCurve(curve);
  if (c.__bk2d !== 'circle') return null;
  return { cx: c.cx, cy: c.cy, radius: c.radius, isDirect: c.sense };
}

export function getCurve2dEllipseData(
  curve: Curve2dHandle
): { majorRadius: number; minorRadius: number; xAxisAngle: number; isDirect: boolean } | null {
  const c = g2d.unwrapCurve(curve);
  if (c.__bk2d !== 'ellipse') return null;
  return {
    majorRadius: c.majorRadius,
    minorRadius: c.minorRadius,
    xAxisAngle: c.xDirAngle,
    isDirect: c.sense,
  };
}

export function getCurve2dBezierPoles(curve: Curve2dHandle): [number, number][] | null {
  const c = g2d.unwrapCurve(curve);
  return c.__bk2d === 'bezier' ? [...c.poles] : null;
}

export function getCurve2dBezierDegree(curve: Curve2dHandle): number | null {
  const c = g2d.unwrapCurve(curve);
  return c.__bk2d === 'bezier' ? c.poles.length - 1 : null;
}

export function getCurve2dBSplineData(curve: Curve2dHandle): {
  poles: [number, number][];
  knots: number[];
  multiplicities: number[];
  degree: number;
  isPeriodic: boolean;
} | null {
  const c = g2d.unwrapCurve(curve);
  if (c.__bk2d !== 'bspline') return null;
  return {
    poles: [...c.poles],
    knots: [...c.knots],
    multiplicities: [...c.multiplicities],
    degree: c.degree,
    isPeriodic: c.isPeriodic,
  };
}
