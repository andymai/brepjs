import type { Curve2D } from './curve2D.js';
import { make2dSegmentCurve } from './makeCurves.js';
import { PRECISION_INTERSECTION } from './precision.js';
import { crossProduct2d, dotProduct2d, samePoint, subtract2d } from './vectorOperations.js';

/** The two curves as one line, or `null` when they are not lines in the same direction. */
function asOneLine(first: Curve2D, second: Curve2D): Curve2D | null {
  if (first.geomType !== 'LINE' || second.geomType !== 'LINE') return null;
  const [start, end] = [first.firstPoint, second.lastPoint];
  const [part, whole] = [subtract2d(first.lastPoint, start), subtract2d(end, start)];
  const along = dotProduct2d(part, whole);
  const length = Math.hypot(...whole);
  const isInLine = Math.abs(crossProduct2d(part, whole)) <= PRECISION_INTERSECTION * length;
  return isInLine && along > 0 && along < length ** 2 ? make2dSegmentCurve(start, end) : null;
}

/**
 * The curves of an outline, with one line for each run of lines in the same direction. In a closed
 * outline, the last curve also comes before the first one. Adds each new line to `made`.
 */
export function joinLines(curves: readonly Curve2D[], made: Curve2D[]): Curve2D[] {
  const joined: Curve2D[] = [];
  for (const curve of curves) {
    const previous = joined.at(-1);
    const line = previous && asOneLine(previous, curve);
    if (line) {
      made.push(line);
      joined[joined.length - 1] = line;
    } else joined.push(curve);
  }
  const [first, last] = [joined[0], joined.at(-1)];
  if (!first || !last || joined.length < 3 || !samePoint(last.lastPoint, first.firstPoint)) {
    return joined;
  }
  const line = asOneLine(last, first);
  if (!line) return joined;
  made.push(line);
  return [line, ...joined.slice(1, -1)];
}
