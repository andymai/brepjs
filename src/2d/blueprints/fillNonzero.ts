import { unwrap } from '@/core/result.js';
import type { Curve2D, Point2D } from '@/2d/lib/index.js';
import {
  intersectCurves,
  PRECISION_INTERSECTION,
  PRECISION_OFFSET,
  samePoint,
} from '@/2d/lib/index.js';
import Blueprint from './blueprint.js';
import { curveMidPoint } from './booleanHelpers.js';
import { isCommonSegmentMatch } from './intersectionSegments.js';

/** One point for each contact of two curves. Around a tangent contact, `points` has many. */
function contactsOf(a: Curve2D, b: Curve2D, points: Point2D[]): Point2D[] {
  const isOnBoth = (p: Point2D) =>
    a.distanceFrom(p) < PRECISION_OFFSET && b.distanceFrom(p) < PRECISION_OFFSET;
  const contacts = [a.firstPoint, a.lastPoint, b.firstPoint, b.lastPoint].filter(isOnBoth);
  for (const [x, y] of points) {
    // The curves have no gap on the way to a known contact. At one place, that can be a crossing.
    const isKnown = contacts.some(([cx, cy]) =>
      [0.3, 0.6].every((f) => isOnBoth([cx + f * (x - cx), cy + f * (y - cy)]))
    );
    if (!isKnown) contacts.push([x, y]);
  }
  return contacts;
}

/** The curves of each outline, cut where they meet another outline. */
function cutAtCrossings(outlines: Blueprint[]): Curve2D[][] {
  const cuts = new Map<Curve2D, Point2D[]>();
  const add = (curve: Curve2D, points: Point2D[]) => {
    if (points.length) cuts.set(curve, [...(cuts.get(curve) ?? []), ...points]);
  };
  outlines.forEach((first, i) => {
    for (const second of outlines.slice(i + 1)) {
      if (first.boundingBox.isOut(second.boundingBox)) continue;
      for (const a of first.curves) {
        for (const b of second.curves) {
          const met = unwrap(intersectCurves(a, b, PRECISION_INTERSECTION / 100));
          const contacts = met.intersections.length ? contactsOf(a, b, met.intersections) : [];
          const points = [...contacts, ...met.commonSegmentsPoints];
          add(a, points);
          add(b, points);
        }
      }
    }
  });
  return outlines.map(({ curves }) =>
    curves.flatMap((curve) => {
      const points = cuts.get(curve);
      if (!points) return [curve];
      // The kernel accepts an intersection that is up to 5e-9 away from each curve.
      const pieces = curve.splitAt(points, PRECISION_OFFSET);
      return pieces.filter((piece) => !samePoint(piece.firstPoint, piece.lastPoint));
    })
  );
}

/**
 * Whether the area is filled on one side only of a piece of `outline`. The outline adds 1 to the
 * winding on one side of the piece, and the other outlines add the same to both sides.
 */
function isEdge(piece: Curve2D, outline: Blueprint, outlines: Blueprint[]): boolean {
  const point = curveMidPoint(piece);
  let winding = 0;
  for (const other of outlines) {
    if (other === outline || !other.isInside(point)) continue;
    winding += other.orientation === outline.orientation ? 1 : -1;
  }
  return winding === 0 || winding === -1;
}

/** Outlines that share an edge: one piece stays if they fill the same side, none if they do not. */
function dropSharedPieces(pieces: Curve2D[]): Curve2D[] {
  return pieces.filter((piece, i) => {
    const twin = pieces.findIndex((p, j) => i !== j && isCommonSegmentMatch([p], [piece]));
    const other = pieces[twin];
    return !other || (i < twin && samePoint(piece.firstPoint, other.firstPoint));
  });
}

/**
 * The outlines of the area that `outlines` fill together by the nonzero rule, which fonts use: an
 * outline fills, and an outline of the opposite direction is a hole where only one outline is
 * around it. Each curve must run along its outline.
 */
export function fillNonzero(outlines: Blueprint[]): Blueprint[] {
  const pieces = cutAtCrossings(outlines).flatMap((curves, i) => {
    const outline = outlines[i];
    return outline ? curves.filter((curve) => isEdge(curve, outline, outlines)) : [];
  });
  const left = new Set(dropSharedPieces(pieces));
  const filled: Blueprint[] = [];
  for (const start of left) {
    const loop = [start];
    left.delete(start);
    for (const { lastPoint } of loop) {
      if (samePoint(lastPoint, start.firstPoint)) break;
      const next = [...left].find((curve) => samePoint(curve.firstPoint, lastPoint));
      if (!next) return outlines;
      loop.push(next);
      left.delete(next);
    }
    filled.push(new Blueprint(loop));
  }
  return filled;
}
