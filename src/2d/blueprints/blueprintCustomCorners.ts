import type { CornerFilter } from '@/query/finderFns.js';
import type { CornerParts, Curve2D } from '@/2d/lib/index.js';
import {
  chamferParts,
  cornerCurves,
  filletParts,
  isInLine,
  joinLines,
  samePoint,
} from '@/2d/lib/index.js';
import { firstOrThrow, lastOrThrow } from '@/utils/arrayAccess.js';
import Blueprint from './blueprint.js';
import Blueprints from './blueprints.js';
import type { Shape2D } from './boolean2D.js';
import CompoundBlueprint from './compoundBlueprint.js';

type CornerMaker = (c1: Curve2D, c2: Curve2D, radius: number) => CornerParts | null;

function modifyCorners(
  makeCorner: CornerMaker,
  { curves }: Blueprint,
  radius: number,
  finder?: CornerFilter
) {
  const made: Curve2D[] = [];
  let kept: readonly Curve2D[] = curves;
  try {
    let best = makeCorners(makeCorner, curves, radius, made, finder);
    const joined = joinLines(curves, made);
    if (joined.length < curves.length) {
      // A side of two or more lines can be long enough for a corner when no single line is.
      const fromJoined = makeCorners(makeCorner, joined, radius, made, finder);
      if (fromJoined.corners > best.corners) best = fromJoined;
    }
    kept = [...curves, ...best.curves];
    return new Blueprint(best.curves);
  } finally {
    const inUse = new Set(kept);
    for (const curve of made) if (!inUse.has(curve)) curve.delete();
  }
}

/** The outline with new corners, and how many corners are new. Adds each new curve to `made`. */
function makeCorners(
  makeCorner: CornerMaker,
  outline: readonly Curve2D[],
  radius: number,
  made: Curve2D[],
  finder?: CornerFilter
) {
  const isWanted = (firstCurve: Curve2D, secondCurve: Curve2D) =>
    !finder || finder.shouldKeep({ firstCurve, secondCurve, point: firstCurve.lastPoint });
  const mustChange = (first: Curve2D | undefined, second: Curve2D | undefined) =>
    first !== undefined &&
    second !== undefined &&
    isWanted(first, second) &&
    !isInLine(first, second);

  /** The curves of the corner. A corner cannot use a whole side that ends in a corner to change. */
  const cornerOf = (first: Curve2D, second: Curve2D, before?: Curve2D, after?: Curve2D) => {
    const parts = isWanted(first, second) ? makeCorner(first, second, radius) : null;
    if (!parts) return null;
    const corner = cornerCurves(parts);
    made.push(...corner);
    const isFree =
      (parts.first ?? !mustChange(before, first)) && (parts.second ?? !mustChange(second, after));
    return isFree ? corner : null;
  };

  const [start, end] = [firstOrThrow(outline), lastOrThrow(outline)];
  const isClosed = outline.length > 1 && samePoint(start.firstPoint, end.lastPoint);
  const curves: Curve2D[] = [start];
  const isMade: boolean[] = [];

  outline.slice(1).forEach((second, i) => {
    const first = lastOrThrow(curves.splice(-1));
    const before = i === 0 ? (isClosed ? end : undefined) : curves.at(-1);
    const after = outline[i + 2] ?? (isClosed ? start : undefined);
    const corner = cornerOf(first, second, isMade[i - 1] ? undefined : before, after);
    isMade.push(corner !== null);
    curves.push(...(corner ?? [first, second]));
  });

  if (isClosed && curves.length > 1) {
    const first = lastOrThrow(curves.splice(-1));
    const second = firstOrThrow(curves.splice(0, 1));
    const before = isMade.at(-1) ? undefined : curves.at(-1);
    const corner = cornerOf(first, second, before, isMade[0] ? undefined : curves[0]);
    isMade.push(corner !== null);
    curves.push(...(corner ?? [first, second]));
  }

  return { curves, corners: isMade.filter(Boolean).length };
}

function modifyCorner2D(
  makeCorner: CornerMaker,
  shape: Shape2D,
  radius: number,
  finder?: CornerFilter
): Shape2D {
  if (shape instanceof Blueprint) {
    return modifyCorners(makeCorner, shape, radius, finder);
  }

  if (shape instanceof CompoundBlueprint) {
    // This might break the compound by clipping the outer limit. We ignore
    // that case for now
    return new CompoundBlueprint(
      shape.blueprints.map((b) => modifyCorners(makeCorner, b, radius, finder))
    );
  }

  if (shape instanceof Blueprints) {
    const bps = shape.blueprints
      .map((b) => modifyCorner2D(makeCorner, b, radius, finder))
      .filter((b) => b !== null) as (Blueprint | CompoundBlueprint)[];
    return new Blueprints(bps);
  }

  return null;
}

/**
 * Apply fillet (rounded) corners to a 2D shape.
 *
 * Replaces sharp junctions between adjacent curves with tangent arcs of the
 * given radius. An optional corner filter can restrict which corners
 * are modified (use {@link cornerFinder} to create one).
 *
 * @param shape - The 2D shape to fillet.
 * @param radius - Fillet arc radius.
 * @param finder - Optional filter to select specific corners.
 * @returns A new shape with filleted corners, or `null` if the input is `null`.
 */
export function fillet2D(shape: Shape2D, radius: number, finder?: CornerFilter) {
  return modifyCorner2D(filletParts, shape, radius, finder);
}

/**
 * Apply chamfer (beveled) corners to a 2D shape.
 *
 * Replaces sharp junctions between adjacent curves with straight-line cuts at
 * the given distance from the corner. An optional corner filter can
 * restrict which corners are modified (use {@link cornerFinder} to create one).
 *
 * @param shape - The 2D shape to chamfer.
 * @param radius - Chamfer setback distance from the corner.
 * @param finder - Optional filter to select specific corners.
 * @returns A new shape with chamfered corners, or `null` if the input is `null`.
 */
export function chamfer2D(shape: Shape2D, radius: number, finder?: CornerFilter) {
  return modifyCorner2D(chamferParts, shape, radius, finder);
}
