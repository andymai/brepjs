/** Detect a face sweep that encloses no volume, from the source face. */

import type { Vec3 } from '@/core/types.js';
import { createFace, type Face } from '@/core/shapeTypes.js';
import {
  vecAdd,
  vecCross,
  vecDistance,
  vecDot,
  vecLength,
  vecNegate,
  vecScale,
  vecSub,
} from '@/core/vecOps.js';
import { getKernel } from '@/kernel/index.js';
import { vec3At, wasmIndex } from '@/utils/vec3.js';
import { mesh } from './meshFns.js';
import { getBounds } from './shapeFns.js';

const ANGULAR_TOLERANCE = 0.1;
/** Above the volume error of chords that turn by {@link ANGULAR_TOLERANCE}. */
const MESH_ERROR = 0.01;
/** Above the rounding of single-precision mesh normals. */
const ROUNDING_ERROR = 2 ** -22;

/**
 * Whether `face` sweeps no volume when each of its points moves by `displacement`: it slides along
 * itself, or the regions that it sweeps in opposite directions cancel (a full cylinder side in any
 * direction). The kernels return a solid for such a sweep.
 *
 * A rigid motion has no divergence, so the volume is the flux of the motion through the face. The
 * swept solid is not measured, because some kernels do not return from that.
 */
export function sweepsNoVolume(face: Face, displacement: (point: Vec3) => Vec3): boolean {
  const { xMin, xMax, yMin, yMax, zMin, zMax } = getBounds(face);
  const low: Vec3 = [xMin, yMin, zMin];
  const high: Vec3 = [xMax, yMax, zMax];
  const center = vecScale(vecAdd(low, high), 0.5);
  // A mesh stays on the face that it is made for, and later exports contain it. Its vertices are
  // single precision, so they lose detail far from the origin. A moved copy avoids both.
  using copy = createFace(getKernel().translate(face.wrapped, ...vecNegate(center)));
  const { vertices, normals, triangles } = mesh(copy, {
    tolerance: vecDistance(low, high) * 0.01,
    angularTolerance: ANGULAR_TOLERANCE,
    cache: false,
  });
  if (triangles.length === 0) return false;
  let signed = 0;
  let unsigned = 0;
  let largest = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const corner = (k: number) => 3 * wasmIndex(triangles, i + k);
    const corners = [corner(0), corner(1), corner(2)] as const;
    const a = vec3At(vertices, corners[0]);
    const b = vec3At(vertices, corners[1]);
    const c = vec3At(vertices, corners[2]);
    const share = vecLength(vecCross(vecSub(b, a), vecSub(c, a))) / 6;
    let flux = 0;
    // The normals of the surface and not of the triangle: a triangle between points of a curved
    // face is not parallel to a motion that slides along the face.
    for (const at of corners) {
      const motion = displacement(vecAdd(vec3At(vertices, at), center));
      flux += share * vecDot(motion, vec3At(normals, at));
      largest += share * vecLength(motion);
    }
    signed += flux;
    unsigned += Math.abs(flux);
  }
  signed = Math.abs(signed);
  const slides = unsigned <= ROUNDING_ERROR * largest;
  const cancels = signed <= MESH_ERROR * largest && signed < 0.5 * unsigned;
  return slides || cancels;
}
