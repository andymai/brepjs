import type { FaceInfo, EdgeInfo } from '../workers/workerProtocol';

// Cap absolute area window so 1% of a 10 000 mm² face doesn't yield a
// 200 mm² band that matches every similar-sized face on the body.
const MAX_ABSOLUTE_TOL = 5;
function relTol(value: number): number {
  return Math.min(MAX_ABSOLUTE_TOL, Math.max(0.01, value * 0.01));
}

function valueAndTolerance(value: number): string {
  const round = (n: number) => Number(n.toFixed(2));
  return `${round(value)}, ${round(relTol(value))}`;
}

const AXIS_THRESHOLD = 0.99;

// `inDirection` compares axes without their sign, so it matches the top and the
// bottom of a box alike. The sign of the normal tells them apart.
function facingPredicate(normal: readonly [number, number, number]): string | null {
  const axis = normal.findIndex((n) => Math.abs(n) > AXIS_THRESHOLD);
  if (axis === -1) return null;
  const limit = normal[axis] > 0 ? `> ${AXIS_THRESHOLD}` : `< -${AXIS_THRESHOLD}`;
  return `(face) => normalAt(face)[${axis}] ${limit} /* import { normalAt } from 'brepjs' */`;
}

/** Build a finder for the faces with this face's surface type, direction and area. */
export function buildFaceFinderSnippet(info: FaceInfo): string {
  const lines: string[] = ['faceFinder()'];
  lines.push(`  .ofSurfaceType('${info.surfaceType}')`);
  const facing = facingPredicate(info.normal);
  if (facing) {
    lines.push(`  .when(${facing})`);
  }
  if (Number.isFinite(info.area) && info.area > 0) {
    lines.push(`  .ofArea(${valueAndTolerance(info.area)})`);
  }
  return lines.join('\n');
}

/** Build a finder for the edges with this edge's curve type and length. */
export function buildEdgeFinderSnippet(info: EdgeInfo): string {
  const lines: string[] = ['edgeFinder()'];
  lines.push(`  .ofCurveType('${info.curveType}')`);
  if (Number.isFinite(info.length) && info.length > 0) {
    lines.push(`  .ofLength(${valueAndTolerance(info.length)})`);
  }
  return lines.join('\n');
}
