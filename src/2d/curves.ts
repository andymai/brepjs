import type { KernelType } from '@/kernel/types.js';
import { getKernel } from '@/kernel/index.js';
import type { Plane } from '@/core/planeTypes.js';
import type { Face, Edge } from '@/core/shapeTypes.js';
import { createEdge } from '@/core/shapeTypes.js';
import { uvBounds, faceGeomType } from '@/topology/faceFns.js';
import { curveIsClosed, getCurveType, getOrientation } from '@/topology/curveFns.js';
import { type Result, ok, err } from '@/core/result.js';
import { validationError } from '@/core/errors.js';
import { vecDistance } from '@/core/vecOps.js';
import type { Point2D } from './lib/index.js';
import {
  add2d,
  BoundingBox2d,
  Curve2D,
  distance2d,
  make2dCircle,
  make2dSegmentCurve,
  make2dThreePointArc,
  PRECISION_INTERSECTION,
  PRECISION_POINT,
  samePoint,
  scalarMultiply2d,
  subtract2d,
} from './lib/index.js';

/** Compute the 2D bounding box enclosing all given curves. */
export const curvesBoundingBox = (curves: Curve2D[]): BoundingBox2d => {
  const kernel = getKernel();
  const boundBox = kernel.createBoundingBox2d();
  curves.forEach((c: Curve2D) => {
    kernel.addCurveToBBox2d(boundBox, c.wrapped, 1e-6);
  });
  return new BoundingBox2d(boundBox);
};

/** One edge for each curve. When the kernel fails for one of them, the edges before it are freed. */
function edgesFromCurves(curves: Curve2D[], makeEdge: (curve: KernelType) => KernelType): Edge[] {
  const edges: Edge[] = [];
  try {
    for (const curve of curves) edges.push(createEdge(makeEdge(curve.wrapped)));
    return edges;
  } catch (e) {
    for (const edge of edges) edge[Symbol.dispose]();
    throw e;
  }
}

/** Convert 2D curves to 3D edges by projecting them onto a plane. */
export function curvesAsEdgesOnPlane(curves: Curve2D[], plane: Plane): Edge[] {
  const kernel = getKernel();
  return edgesFromCurves(curves, (curve) =>
    kernel.liftCurve2dToPlane(curve, [...plane.origin], [...plane.zDir], [...plane.xDir])
  );
}

/** Convert 2D curves to 3D edges by mapping them onto a parametric surface. */
export const curvesAsEdgesOnSurface = (curves: Curve2D[], geomSurf: KernelType): Edge[] => {
  const kernel = getKernel();
  return edgesFromCurves(curves, (curve) => kernel.buildEdgeOnSurface(curve, geomSurf));
};

/** Apply an opaque gp_GTrsf2d transformation to an array of 2D curves. */
export const transformCurves = (
  curves: Curve2D[],
  // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents -- KernelType is any but null is a valid sentinel
  transformation: KernelType | null
): Curve2D[] => {
  const kernel = getKernel();
  return curves.map((curve: Curve2D) => {
    if (!transformation) return curve.clone();
    return new Curve2D(kernel.transformCurve2dGeneral(curve.wrapped, transformation));
  });
};

/**
 * Raw kernel `gp_GTrsf2d` handle.
 * Callers are responsible for lifetime management.
 */
export type Transformation2D = KernelType;

/** Create a 2D affinity (non-uniform scale) transformation along a direction. */
export const stretchTransform2d = (
  ratio: number,
  direction: Point2D,
  origin: Point2D = [0, 0]
): Transformation2D => {
  // `createAffinityGTrsf2d` follows OCCT `gp_GTrsf2d::SetAffinity`: it scales the
  // component perpendicular to its axis. To stretch *along* `direction`, pass the
  // axis perpendicular to it (rotate 90°: (dx, dy) -> (-dy, dx)).
  return getKernel().createAffinityGTrsf2d(
    origin[0],
    origin[1],
    -direction[1],
    direction[0],
    ratio
  );
};

/** Create a 2D translation transformation. */
export const translationTransform2d = (translation: Point2D): Transformation2D => {
  return getKernel().createTranslationGTrsf2d(translation[0], translation[1]);
};

/**
 * Create a 2D mirror transformation.
 *
 * @param mode - `'center'` mirrors around a point; `'axis'` mirrors across a line.
 */
export const mirrorTransform2d = (
  centerOrDirection: Point2D,
  origin: Point2D = [0, 0],
  mode = 'center'
): Transformation2D => {
  if (mode === 'center') {
    return getKernel().createMirrorGTrsf2d(centerOrDirection[0], centerOrDirection[1], 'point');
  }
  return getKernel().createMirrorGTrsf2d(
    0,
    0,
    'axis',
    origin[0],
    origin[1],
    centerOrDirection[0],
    centerOrDirection[1]
  );
};

/** Create a 2D rotation transformation around a center point (angle in radians). */
export const rotateTransform2d = (angle: number, center: Point2D = [0, 0]): Transformation2D => {
  return getKernel().createRotationGTrsf2d(angle, center[0], center[1]);
};

/** Create a 2D uniform scale transformation around a center point. */
export const scaleTransform2d = (
  scaleFactor: number,
  center: Point2D = [0, 0]
): Transformation2D => {
  return getKernel().createScaleGTrsf2d(scaleFactor, center[0], center[1]);
};

/** How to map 2D sketch coordinates onto a face's parametric UV space. */
export type ScaleMode = 'original' | 'bounds' | 'native';

/**
 * Convert 2D curves to 3D edges on a face's surface, applying UV scaling.
 *
 * @param scale - How to map 2D coordinates to the face's parametric space.
 * @returns `Err` if the face type is unsupported for the chosen scale mode.
 */
export function curvesAsEdgesOnFace(
  curves: Curve2D[],
  face: Face,
  scale: ScaleMode = 'original'
): Result<Edge[]> {
  const kernel = getKernel();
  const faceSurf = kernel.extractSurfaceFromFace(face.wrapped);
  let geomSurf = faceSurf;
  // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents -- KernelType is any but null is a valid sentinel
  let transformation: KernelType | null = null;

  try {
    const bounds = uvBounds(face);

    if (scale === 'original' && faceGeomType(face) !== 'PLANE') {
      if (faceGeomType(face) !== 'CYLINDRE')
        return err(
          validationError(
            'UNSUPPORTED_FACE_TYPE',
            'Only planar and cylindrical faces can be unwrapped for sketching'
          )
        );

      const cylData = kernel.getSurfaceCylinderData(geomSurf);
      if (!cylData) {
        return err(
          validationError(
            'UNSUPPORTED_FACE_TYPE',
            'Could not extract cylinder data from face surface'
          )
        );
      }
      if (!cylData.isDirect) {
        geomSurf = kernel.reverseSurfaceU(geomSurf);
      }
      // Scale the u (circumferential, X) coordinate from arc length to angle.
      transformation = stretchTransform2d(1 / cylData.radius, [1, 0]);
    }

    if (scale === 'bounds') {
      // The rightmost factor applies first: scale [0, 1] to the UV range, then move it to the minimum.
      transformation = translationTransform2d([bounds.uMin, bounds.vMin]);
      multiplyByStretch(transformation, bounds.uMax - bounds.uMin, [1, 0]);
      multiplyByStretch(transformation, bounds.vMax - bounds.vMin, [0, 1]);
    }

    const modifiedCurves = transformCurves(curves, transformation);
    return ok(curvesAsEdgesOnSurface(modifiedCurves, geomSurf));
  } finally {
    if (transformation) transformation.delete();
    if (geomSurf !== faceSurf) kernel.dispose(geomSurf);
    if (faceSurf !== face.wrapped) kernel.dispose(faceSurf);
  }
}

function multiplyByStretch(transformation: KernelType, ratio: number, direction: Point2D): void {
  const stretch = stretchTransform2d(ratio, direction);
  try {
    getKernel().multiplyGTrsf2d(transformation, stretch);
  } finally {
    stretch.delete();
  }
}

/**
 * The 2D line, arc or circle of an edge on a plane, or null for each other edge.
 * A full circle is always counterclockwise, because `Blueprint` cannot find the
 * orientation of an outline that has only one curve.
 */
function exactCurveOnPlane(e: Edge, face: Face): Curve2D | null {
  const kernel = getKernel();
  const curveType = getCurveType(e);
  if (curveType !== 'LINE' && curveType !== 'CIRCLE') return null;
  if (faceGeomType(face) !== 'PLANE') return null;

  const [first, last] = kernel.curveParameters(e.wrapped);
  const middlePoint = kernel.curvePointAtParam(e.wrapped, (first + last) / 2);
  const middle = kernel.uvFromPoint(face.wrapped, middlePoint);
  if (!middle) return null;
  const [start, end] = [first, last].map((parameter) => {
    const point = kernel.curvePointAtParam(e.wrapped, parameter);
    const uv = kernel.uvFromPoint(face.wrapped, point);
    if (!uv) return null;
    // On a plane that is not parallel to XY, brepkit gives coordinates that do not keep distances.
    const error = distance2d(uv, middle) - vecDistance(point, middlePoint);
    return Math.abs(error) <= PRECISION_POINT ? uv : null;
  });
  if (!start || !end) return null;

  if (curveType === 'CIRCLE' && curveIsClosed(e)) {
    return make2dCircle(distance2d(start, middle) / 2, scalarMultiply2d(add2d(start, middle), 0.5));
  }
  const [from, to] = getOrientation(e) === 'backward' ? [end, start] : [start, end];
  if (curveType === 'LINE') return make2dSegmentCurve(from, to);
  // A circle through three points misses its end points when the coordinates or the radius are large.
  using arc = make2dThreePointArc([0, 0], subtract2d(middle, from), subtract2d(to, from));
  const curve = new Curve2D(kernel.translateCurve2d(arc.wrapped, from[0], from[1]));
  const reaches = (a: Point2D, b: Point2D) => samePoint(a, b, PRECISION_INTERSECTION);
  if (reaches(curve.firstPoint, from) && reaches(curve.lastPoint, to)) return curve;
  curve.delete();
  return null;
}

/** Extract the 2D parametric curve of an edge on a face's surface. */
export function edgeToCurve(e: Edge, face: Face): Curve2D {
  const kernel = getKernel();
  const exact = exactCurveOnPlane(e, face);
  if (exact) return exact;
  const handle = kernel.extractCurve2dFromEdge(e.wrapped, face.wrapped);
  const curve = new Curve2D(handle);
  if (getOrientation(e) === 'backward') {
    kernel.reverseCurve2d(curve.wrapped);
  }
  return curve;
}
