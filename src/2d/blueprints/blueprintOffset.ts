import Flatbush from 'flatbush';

import { bug, safeIndex } from '@/core/errors.js';
import { isOk, unwrap } from '@/core/result.js';
import { getKernel } from '@/kernel/index.js';
import { normalize2d } from '@/utils/vec2d.js';
import { wasmIndex } from '@/utils/vec3.js';
import type { Point2D } from '@/2d/lib/index.js';
import {
  intersectCurves,
  stitchCurves,
  make2dOffset,
  Curve2D,
  samePoint as defaultSamePoint,
  make2dSegmentCurve,
  squareDistance2d,
  make2dArcFromCenter,
  add2d,
  crossProduct2d,
  dotProduct2d,
  rotate2d,
  scalarMultiply2d,
  subtract2d,
  PRECISION_INTERSECTION,
  PRECISION_OFFSET,
} from '@/2d/lib/index.js';
import Blueprint from './blueprint.js';
import Blueprints from './blueprints.js';
import CompoundBlueprint from './compoundBlueprint.js';
import type { Shape2D } from './boolean2D.js';
import { fuse2D, cut2D } from './boolean2D.js';
import { organiseBlueprints } from './lib.js';

/** Points that are nearer to each other are the same point. */
const POINT_TOLERANCE = PRECISION_OFFSET * 100;

const samePoint = (x: Point2D, y: Point2D, tolerance = POINT_TOLERANCE) =>
  defaultSamePoint(x, y, tolerance);

const MAX_HALVINGS = 8;
const CUSP_SAMPLES = 100;
const MAX_NEWTON_STEPS = 20;

/** Each offset that is not a line or a circle is approximate, see `approximateAsBSpline()`. */
const APPROXIMATION_ERROR = 1e-4;

const getIntersectionPoint = (
  line1Start: Point2D,
  line1End: Point2D,
  line2Start: Point2D,
  line2End: Point2D
): Point2D | null => {
  // Pre-compute direction differences (det([[a,1],[b,1]]) = a - b)
  const dx1 = line1Start[0] - line1End[0];
  const dy1 = line1Start[1] - line1End[1];
  const dx2 = line2Start[0] - line2End[0];
  const dy2 = line2Start[1] - line2End[1];

  // Denominator: det([[dx1, dy1], [dx2, dy2]])
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-12) return null;

  // Cross products for the line equations
  const cross1 = line1Start[0] * line1End[1] - line1Start[1] * line1End[0];
  const cross2 = line2Start[0] * line2End[1] - line2Start[1] * line2End[0];

  // Intersection point using Cramer's rule
  const x = (cross1 * dx2 - cross2 * dx1) / denom;
  const y = (cross1 * dy2 - cross2 * dy1) / denom;

  return [x, y] as Point2D;
};

const parameterAt = (curve: Curve2D, fraction: number) =>
  curve.firstParameter + fraction * (curve.lastParameter - curve.firstParameter);

/** The direction of a curve, also where its derivative is zero (two equal control points). */
function directionAt(curve: Curve2D, fraction: number): Point2D {
  const from = curve.value(parameterAt(curve, Math.max(0, fraction - 1e-5)));
  const to = curve.value(parameterAt(curve, Math.min(1, fraction + 1e-5)));
  return normalize2d(subtract2d(to, from));
}

/** The parameters where the offset turns back, because the curve is too tight for the distance. */
function findCusps(curve: Curve2D, distance: number): number[] {
  const at = (fraction: number): [Point2D, Point2D] => {
    const point = curve.value(parameterAt(curve, fraction));
    const step = scalarMultiply2d(directionAt(curve, fraction), distance);
    return [point, add2d(point, rotate2d(step, -Math.PI / 2))];
  };
  const goesBack = ([a, offsetA]: [Point2D, Point2D], [b, offsetB]: [Point2D, Point2D]) =>
    dotProduct2d(subtract2d(b, a), subtract2d(offsetB, offsetA)) < 0;
  const samples = Array.from({ length: CUSP_SAMPLES + 1 }, (_, i) => at(i / CUSP_SAMPLES));
  const directions = samples
    .slice(1)
    .map((sample, i) => goesBack(safeIndex(samples, i, 'findCusps'), sample));

  return directions.slice(1).flatMap((isBack, i) => {
    const wasBack = directions[i];
    if (isBack === wasBack) return [];
    let [low, high] = [i / CUSP_SAMPLES, (i + 2) / CUSP_SAMPLES];
    while (high - low > 1e-6) {
      const middle = (low + high) / 2;
      const step = (high - low) / 100;
      if (goesBack(at(middle - step), at(middle + step)) === wasBack) low = middle;
      else high = middle;
    }
    return [parameterAt(curve, low)];
  });
}

/**
 * The offset of a curve. If the offset crosses itself, this gives the offsets of parts of the
 * curve, and no part crosses itself. {@link offsetBlueprint} then removes what is too near.
 */
function offsetPairs(original: Curve2D, distance: number, made: Curve2D[]): OffsetCurvePair[] {
  const offsetOf = (curve: Curve2D) => {
    const offset = make2dOffset(curve, distance);
    if (offset instanceof Curve2D) made.push(offset);
    return offset;
  };
  const split = (curve: Curve2D, parameters: number[]) => {
    const parts = parameters.length ? curve.splitAt(parameters) : [curve];
    made.push(...parts);
    return parts;
  };
  if (original.geomType === 'LINE' || original.geomType === 'CIRCLE') {
    return [{ offset: offsetOf(original), original }];
  }
  const halve = (part: Curve2D, depth: number): OffsetCurvePair[] => {
    const offset = offsetOf(part);
    if (offset instanceof Curve2D || depth === MAX_HALVINGS) return [{ offset, original: part }];
    return split(part, [parameterAt(part, 0.5)]).flatMap((half) => halve(half, depth + 1));
  };
  const pairs = split(original, findCusps(original, distance)).flatMap((part) => halve(part, 0));
  const [only] = pairs;
  // The ends of a loop with a corner can cross, and a curve cannot be split at its own crossing.
  if (!only || pairs.length > 1 || !(only.offset instanceof Curve2D)) return pairs;
  const isLoop = samePoint(original.firstPoint, original.lastPoint);
  if (!isLoop || samePoint(only.offset.firstPoint, only.offset.lastPoint)) return pairs;
  return split(original, [parameterAt(original, 0.5)]).flatMap((half) => halve(half, 0));
}

/**
 * The point near the end of `previous` where it crosses the start of `current`. The kernel does not
 * find it when the corner is almost smooth, because the curves then cross at a very small angle.
 */
function crossingAtEnds(previous: Curve2D, current: Curve2D): Point2D[] {
  const kernel = getKernel();
  const inRange = (curve: Curve2D, parameter: number) =>
    Math.min(Math.max(parameter, curve.firstParameter), curve.lastParameter);
  let [end, start] = [previous.lastParameter, current.firstParameter];
  for (let i = 0; i < MAX_NEWTON_STEPS; i++) {
    const a = kernel.evaluateCurve2dD1(previous.wrapped, end);
    const b = kernel.evaluateCurve2dD1(current.wrapped, start);
    const gap = subtract2d(b.point, a.point);
    if (samePoint(gap, [0, 0], PRECISION_INTERSECTION)) return [a.point];
    const sine = crossProduct2d(normalize2d(a.tangent), normalize2d(b.tangent));
    if (Math.abs(sine) < PRECISION_INTERSECTION) return [];
    const slope = crossProduct2d(a.tangent, b.tangent);
    end = inRange(previous, end + crossProduct2d(gap, b.tangent) / slope);
    start = inRange(current, start + crossProduct2d(gap, a.tangent) / slope);
  }
  return [];
}

/** The points where the offsets of two neighbours cross each other, at an inner corner. */
function cornerCrossings(
  previous: OffsetCurvePair,
  current: OffsetCurvePair,
  distance: number
): Point2D[] {
  // At an outer corner the offsets go apart, so a point where they cross is not the corner.
  const turn = crossProduct2d(directionAt(previous.original, 1), directionAt(current.original, 0));
  const isOuterCorner = turn * Math.sign(distance) > 1e-4;
  if (
    isOuterCorner ||
    !(previous.offset instanceof Curve2D) ||
    !(current.offset instanceof Curve2D)
  ) {
    return [];
  }
  const { intersections, commonSegmentsPoints } = unwrap(
    intersectCurves(previous.offset, current.offset, PRECISION_OFFSET / 100)
  );
  const offsets = [previous.offset, current.offset];
  // The two halves of a loop also touch at their other ends. That point is not at this corner.
  const [farStart, farEnd] = [previous.offset.firstPoint, current.offset.lastPoint];
  return [
    ...crossingAtEnds(previous.offset, current.offset),
    ...intersections,
    ...commonSegmentsPoints,
  ].filter(
    (point) =>
      !(samePoint(point, farStart) && samePoint(point, farEnd)) &&
      offsets.every((offset) => isOk(offset.parameter(point, PRECISION_OFFSET)))
  );
}

function joinRound(
  appendCurve: (curve: OffsetCurvePair | Curve2D) => void,
  previousLastPoint: Point2D,
  firstPoint: Point2D,
  previousCurve: OffsetCurvePair,
  _curve: OffsetCurvePair
) {
  const arcJoiner = make2dArcFromCenter(
    previousLastPoint,
    firstPoint,
    previousCurve.original.lastPoint
  );

  appendCurve(previousCurve);
  appendCurve(arcJoiner);
}

function joinBevel(
  appendCurve: (curve: OffsetCurvePair | Curve2D) => void,
  previousLastPoint: Point2D,
  firstPoint: Point2D,
  previousCurve: OffsetCurvePair,
  _curve: OffsetCurvePair
) {
  const bevelJoiner = make2dSegmentCurve(previousLastPoint, firstPoint);

  appendCurve(previousCurve);
  appendCurve(bevelJoiner);
}

function joinMiter(
  appendCurve: (curve: OffsetCurvePair | Curve2D) => void,
  previousLastPoint: Point2D,
  firstPoint: Point2D,
  previousCurve: OffsetCurvePair,
  curve: OffsetCurvePair
) {
  const previousOtherPoint =
    previousCurve.offset instanceof Curve2D
      ? subtract2d(previousLastPoint, previousCurve.offset.tangentAt(1))
      : previousCurve.offset.firstPoint;
  const nextOtherPoint =
    curve.offset instanceof Curve2D
      ? add2d(firstPoint, curve.offset.tangentAt(0))
      : curve.offset.lastPoint;

  const offsetIntersectionPoint = getIntersectionPoint(
    previousOtherPoint,
    previousLastPoint,
    firstPoint,
    nextOtherPoint
  );

  if (!offsetIntersectionPoint) {
    // Lines are parallel — fall back to bevel join
    const bevelJoiner = make2dSegmentCurve(previousLastPoint, firstPoint);
    appendCurve(previousCurve);
    appendCurve(bevelJoiner);
    return;
  }

  const midpoint: Point2D = [
    (previousLastPoint[0] + firstPoint[0]) / 2,
    (previousLastPoint[1] + firstPoint[1]) / 2,
  ];
  const miterDist = squareDistance2d(midpoint, offsetIntersectionPoint);
  const endpointDist = squareDistance2d(previousLastPoint, firstPoint);
  if (endpointDist < 1e-18 || miterDist > 16 * endpointDist) {
    const bevelJoiner = make2dSegmentCurve(previousLastPoint, firstPoint);
    appendCurve(previousCurve);
    appendCurve(bevelJoiner);
    return;
  }

  const miterJoiner1 = make2dSegmentCurve(previousLastPoint, offsetIntersectionPoint);
  const miterJoiner2 = make2dSegmentCurve(offsetIntersectionPoint, firstPoint);

  appendCurve(previousCurve);
  appendCurve(miterJoiner1);
  appendCurve(miterJoiner2);
}

const OFFSET_JOINERS = {
  round: joinRound,
  bevel: joinBevel,
  miter: joinMiter,
} as const;

/**
 * Handle the case where adjacent offset curves intersect: split both at
 * the closest intersection and return updated previous/current curves.
 */
function splitAtIntersection(
  previousCurve: OffsetCurvePair,
  curve: OffsetCurvePair,
  intersections: Point2D[],
  made: Curve2D[]
): { splitPrevious: OffsetCurvePair; splitCurrent: OffsetCurvePair } {
  const intersection: Point2D =
    intersections.length === 1
      ? safeIndex(intersections, 0, 'rawOffsets')
      : selectClosestIntersection(intersections, previousCurve.original.lastPoint);

  const [previousParts, parts] = [previousCurve, curve].map((pair) => {
    const offset = pair.offset as Curve2D;
    const parameter = unwrap(offset.parameter(intersection, PRECISION_OFFSET));
    // At an almost smooth corner, the crossing is very near to the end of the curve.
    return offset.splitAt([parameter], PRECISION_OFFSET / 100);
  }) as [Curve2D[], Curve2D[]];
  made.push(...previousParts, ...parts);
  const splitPreviousCurve = safeIndex(previousParts, 0, 'rawOffsets');
  const splitCurve = parts.at(-1);

  if (!splitCurve) bug('offset.rawOffsets', 'Split produced no trailing curve segment');

  return {
    splitPrevious: { offset: splitPreviousCurve, original: previousCurve.original },
    splitCurrent: { offset: splitCurve, original: curve.original },
  };
}

/**
 * From an array of candidate intersection points, select the one closest to
 * a reference point (the original curve endpoint).
 */
function selectClosestIntersection(intersections: Point2D[], referencePoint: Point2D): Point2D {
  let closest = safeIndex(intersections, 0, 'selectClosestIntersection');
  let minDist = squareDistance2d(closest, referencePoint);
  for (let i = 1; i < intersections.length; i++) {
    const point = safeIndex(intersections, i, 'selectClosestIntersection');
    const d = squareDistance2d(point, referencePoint);
    if (d < minDist) {
      minDist = d;
      closest = point;
    }
  }
  return closest;
}

const isOn = (curve: Curve2D, point: Point2D) => curve.distanceFrom(point) <= POINT_TOLERANCE;

/**
 * Build a map of self-intersection points per curve index using a spatial
 * index over offset-curve bounding boxes.
 */
function findSelfIntersections(offsettedArray: Curve2D[]): Map<number, Point2D[]> {
  const allIntersections: Map<number, Point2D[]> = new Map();
  const updateIntersections = (index: number, newPoints: Point2D[]) => {
    const intersections = allIntersections.get(index) || [];
    allIntersections.set(index, [...intersections, ...newPoints]);
  };

  // Build spatial index of curve bounding boxes for O(n log n) intersection filtering
  const spatialIndex = new Flatbush(offsettedArray.length);
  for (const curve of offsettedArray) {
    const [[xMin, yMin], [xMax, yMax]] = curve.boundingBox.bounds;
    spatialIndex.add(xMin, yMin, xMax, yMax);
  }
  spatialIndex.finish();

  // Use spatial index to find candidate pairs, avoiding O(n²) comparisons
  offsettedArray.forEach((firstCurve, firstIndex) => {
    const [[xMin, yMin], [xMax, yMax]] = firstCurve.boundingBox.bounds;
    const candidates = spatialIndex.search(xMin, yMin, xMax, yMax);

    for (const secondIndex of candidates) {
      // Only test pairs where secondIndex > firstIndex to avoid duplicates
      if (secondIndex <= firstIndex) continue;

      const secondCurve = safeIndex(offsettedArray, secondIndex, 'offsetBlueprint');

      const { intersections: rawIntersections, commonSegmentsPoints } = unwrap(
        intersectCurves(firstCurve, secondCurve, PRECISION_OFFSET)
      );

      const intersections = [...rawIntersections, ...commonSegmentsPoints].filter(
        (intersection) => {
          const onFirstCurveExtremity =
            samePoint(intersection, firstCurve.firstPoint) ||
            samePoint(intersection, firstCurve.lastPoint);

          const onSecondCurveExtremity =
            samePoint(intersection, secondCurve.firstPoint) ||
            samePoint(intersection, secondCurve.lastPoint);

          if (onFirstCurveExtremity && onSecondCurveExtremity) return false;
          // The kernel also gives points where two curves only come near to each other.
          return isOn(firstCurve, intersection) && isOn(secondCurve, intersection);
        }
      );

      if (!intersections.length) continue;

      updateIntersections(firstIndex, intersections);
      updateIntersections(secondIndex, intersections);
    }
  });

  return allIntersections;
}

/**
 * Compute raw offset curves for a single blueprint without self-intersection cleanup.
 *
 * Offsets each curve individually, then joins adjacent offset curves using the
 * configured line-join strategy (round, bevel, or miter).
 *
 * @param blueprint - The blueprint to offset.
 * @param offset - Offset distance (positive = outward, negative = inward).
 * @param offsetConfig - Join style configuration.
 * @param made - Gets each curve that this function makes. The caller deletes those that it does not use.
 * @returns Array of offset curves (may contain self-intersections).
 *
 * @remarks This is the low-level building block used by {@link offsetBlueprint}.
 * Most callers should prefer {@link offset} instead.
 */
export function rawOffsets(
  blueprint: Blueprint,
  offset: number,
  offsetConfig: Offset2DConfig,
  made: Curve2D[]
): Curve2D[] {
  const correctedOffset = blueprint.orientation === 'clockwise' ? -offset : offset;
  const offsetCurves = blueprint.curves.flatMap((c) => offsetPairs(c, correctedOffset, made));

  // Ideally we would use the length of the curve to make sure it is
  // not only a point, but the algo we have access to are a bit to
  // convoluted to be usable here

  const offsettedArray: Curve2D[] = [];

  let savedLastCurve: null | OffsetCurvePair = null;

  let previousCurve = offsetCurves.at(-1);

  // We have no offset curves
  if (!previousCurve) return [];

  function appendCurve(curve: OffsetCurvePair | Curve2D) {
    // There are different ways to build the array of offsetted curves.
    // This should build the array of offsetted curves depending on the shape of
    // what we are offsetting.

    // if the curve is a Curve2D we just push it
    if (curve instanceof Curve2D) {
      made.push(curve);
      offsettedArray.push(curve);
      return;
    }

    if (!savedLastCurve) {
      // we make the first curve we append available to wrap when iterating
      savedLastCurve = curve;
    } else if (curve.offset instanceof Curve2D) {
      // if we have an offset curve that is a Curve2D we push it
      offsettedArray.push(curve.offset);
    } else if (!samePoint(curve.offset.firstPoint, curve.offset.lastPoint)) {
      // if the offset curve is collapsed we push a segment curve
      const segment = make2dSegmentCurve(curve.offset.firstPoint, curve.offset.lastPoint);
      made.push(segment);
      offsettedArray.push(segment);
    }
  }

  const iterateOffsetCurves = function* (): Generator<OffsetCurvePair> {
    // A single closed curve is its own neighbour: one pass joins its end to its start.
    if (offsetCurves.length === 1) {
      yield safeIndex(offsetCurves, 0, 'rawOffsets');
      return;
    }
    for (const curve of offsetCurves.slice(0, -1)) {
      yield curve;
    }
    // This should never happen
    if (!savedLastCurve) bug('offset.rawOffsets', 'No saved curve after iterating offset segments');
    yield savedLastCurve;
  };

  for (const curve of iterateOffsetCurves()) {
    const previousLastPoint = previousCurve.offset.lastPoint;
    const firstPoint = curve.offset.firstPoint;

    // When the offset curves do still touch we do nothing
    if (samePoint(previousLastPoint, firstPoint)) {
      appendCurve(previousCurve);
      previousCurve = curve;
      continue;
    }

    const intersections = cornerCrossings(previousCurve, curve, correctedOffset);
    if (intersections.length > 0) {
      // Pick the intersection closest to the original curve endpoint
      // (following https://github.com/jbuckmccready/cavalier_contours/)
      const { splitPrevious, splitCurrent } = splitAtIntersection(
        previousCurve,
        curve,
        intersections,
        made
      );
      appendCurve(splitPrevious);
      previousCurve = splitCurrent;
      continue;
    }

    // When the offset curves do not intersect we link them with an offset
    // joiner
    const joiner = OFFSET_JOINERS[offsetConfig.lineJoinType ?? 'round'];
    joiner(appendCurve, previousLastPoint, firstPoint, previousCurve, curve);

    previousCurve = curve;
  }

  appendCurve(previousCurve);
  return offsettedArray;
}

interface OffsetCurvePair {
  offset: Curve2D | { collapsed: true; firstPoint: Point2D; lastPoint: Point2D };
  original: Curve2D;
}

/** Configuration for 2D offset operations. */
export interface Offset2DConfig {
  /** Corner join style when offset curves diverge (default: `'round'`). */
  lineJoinType?: 'miter' | 'bevel' | 'round';
}

/**
 * Offset a single blueprint, resolving self-intersections and pruning invalid segments.
 *
 * Produces a new shape whose boundary is at a constant distance from the input
 * blueprint. Self-intersections introduced by the offset are resolved using
 * spatial indexing and curve splitting, following the
 * {@link https://github.com/jbuckmccready/CavalierContours | Cavalier Contours} algorithm.
 *
 * @param blueprint - The source blueprint.
 * @param offset - Offset distance (positive = outward, negative = inward).
 * @param offsetConfig - Join style configuration.
 * @returns The offset shape, or `null` if the offset collapses the blueprint.
 *
 * @see {@link offset} for the polymorphic version that handles all Shape2D types.
 */
export function offsetBlueprint(
  blueprint: Blueprint,
  offset: number,
  offsetConfig: Offset2DConfig = {}
): Shape2D {
  const made: Curve2D[] = [];
  let outlines: Blueprint[] = [];
  try {
    outlines = resolveOffset(
      blueprint,
      offset,
      rawOffsets(blueprint, offset, offsetConfig, made),
      made
    );
    // An offset to the outside can close the mouth of a pocket, and the pocket is then a hole.
    const organised = organiseBlueprints(outlines);
    return organised.blueprints.length > 1 ? organised : (organised.blueprints[0] ?? null);
  } finally {
    const inUse = new Set([blueprint, ...outlines].flatMap(({ curves }) => curves));
    for (const curve of made) if (!inUse.has(curve)) curve.delete();
  }
}

/** Removes the parts of an offset that cross each other or are too near to the outline. */
function resolveOffset(
  blueprint: Blueprint,
  offset: number,
  offsettedArray: Curve2D[],
  made: Curve2D[]
): Blueprint[] {
  const [onlyCurve] = offsettedArray;
  if (
    !onlyCurve ||
    (offsettedArray.length === 1 && !samePoint(onlyCurve.firstPoint, onlyCurve.lastPoint))
  ) {
    return [];
  }

  // We remove the self intersections with the use the the algorithm as described in https://github.com/jbuckmccready/CavalierContours#offset-algorithm-and-stepwise-example

  const allIntersections = findSelfIntersections(offsettedArray);

  const splitCurves = offsettedArray.flatMap((curve, index) => {
    if (!allIntersections.has(index)) return curve;

    const intersections = allIntersections.get(index) || [];
    const splitCurves = curve.splitAt(intersections, POINT_TOLERANCE);
    made.push(...splitCurves);
    return splitCurves;
  });

  // We remove all the segments that are closer to the original curve than the offset
  const originalIndex = new Flatbush(blueprint.curves.length);
  for (const c of blueprint.curves) {
    const [[xMin, yMin], [xMax, yMax]] = c.boundingBox.bounds;
    originalIndex.add(xMin, yMin, xMax, yMax);
  }
  originalIndex.finish();

  const absOffset = Math.abs(offset);
  const prunedCurves = splitCurves.filter((curve) => {
    const isExact = curve.geomType === 'LINE' || curve.geomType === 'CIRCLE';
    const limit = absOffset - (isExact ? POINT_TOLERANCE : APPROXIMATION_ERROR);
    const [[xMin, yMin], [xMax, yMax]] = curve.boundingBox.bounds;
    const candidates = originalIndex.search(
      xMin - absOffset,
      yMin - absOffset,
      xMax + absOffset,
      yMax + absOffset
    );
    return !candidates.some((idx) => {
      const c = wasmIndex(blueprint.curves, idx);
      return c.distanceFrom(curve) < limit;
    });
  });

  if (!prunedCurves.length) return [];

  if (!allIntersections.size) {
    const offsettedBlueprint = new Blueprint(offsettedArray);
    return blueprint.intersects(offsettedBlueprint) ? [] : [offsettedBlueprint];
  }

  const curvesGrouped = stitchCurves(prunedCurves, POINT_TOLERANCE);

  return curvesGrouped
    .filter((c) => c.length > 1)
    .map((c) => new Blueprint(c))
    .filter((b) => b.isClosed());
}

const fuseAll = (blueprints: Shape2D[]): Shape2D => {
  let fused: Shape2D = safeIndex(blueprints, 0, 'fuseAll');
  for (let i = 1; i < blueprints.length; i++) {
    fused = fuse2D(fused, safeIndex(blueprints, i, 'fuseAll'));
  }
  return fused;
};

/**
 * Offset any 2D shape (Blueprint, CompoundBlueprint, or Blueprints) by a distance.
 *
 * Dispatches to {@link offsetBlueprint} for simple blueprints and recursively
 * handles compound and multi-blueprint shapes.
 *
 * @param bp - The shape to offset.
 * @param offsetDistance - Offset distance (positive = outward, negative = inward).
 * @param offsetConfig - Join style configuration.
 * @returns The offset shape, or `null` if the offset collapses entirely.
 *
 * @example
 * ```ts
 * const expanded = offset(blueprint, 2);
 * const shrunk = offset(blueprint, -1, { lineJoinType: 'miter' });
 * ```
 */
export default function offset(
  bp: Shape2D,
  offsetDistance: number,
  offsetConfig: Offset2DConfig = {}
): Shape2D {
  if (bp instanceof Blueprint) {
    return offsetBlueprint(bp, offsetDistance, offsetConfig);
  } else if (bp instanceof Blueprints) {
    return fuseAll(bp.blueprints.map((b) => offset(b, offsetDistance, offsetConfig)));
  } else if (bp instanceof CompoundBlueprint) {
    const innerShape = fuseAll(
      bp.blueprints.slice(1).map((b) => offset(b, -offsetDistance, offsetConfig))
    );
    return cut2D(
      offset(safeIndex(bp.blueprints, 0, 'offset'), offsetDistance, offsetConfig),
      innerShape
    );
  }
  return null;
}
