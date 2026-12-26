/** Detect a face sweep that encloses no volume, from the source face. */

import type { Vec3 } from '@/core/types.js';
import { unwrap } from '@/core/result.js';
import type { Face } from '@/core/shapeTypes.js';
import {
  vecAdd,
  vecCross,
  vecDistance,
  vecDot,
  vecLength,
  vecScale,
  vecSub,
} from '@/core/vecOps.js';
import { vec3At, wasmIndex } from '@/utils/vec3.js';
import { clone } from './api.js';
import { mesh } from './meshFns.js';
import { getBounds } from './shapeFns.js';

const ANGULAR_TOLERANCE = 0.1;
/** Above the volume error of chords that turn by {@link ANGULAR_TOLERANCE}. */
const MESH_ERROR = 0.01;
/** Above the rounding of single-precision mesh vertices. */
const ROUNDING_ERROR = 1e-6;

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
  const size = vecDistance([xMin, yMin, zMin], [xMax, yMax, zMax]);
  // The kernel keeps a triangulation on the face that it meshes, and later exports it.
  using copy = unwrap(clone(face));
  const { vertices, triangles } = mesh(copy, {
    tolerance: size * 0.01,
    angularTolerance: ANGULAR_TOLERANCE,
    skipNormals: true,
    cache: false,
  });
  let signed = 0;
  let unsigned = 0;
  let largest = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const a = vec3At(vertices, 3 * wasmIndex(triangles, i));
    const b = vec3At(vertices, 3 * wasmIndex(triangles, i + 1));
    const c = vec3At(vertices, 3 * wasmIndex(triangles, i + 2));
    const areaVector = vecScale(vecCross(vecSub(b, a), vecSub(c, a)), 0.5);
    const motion = displacement(vecScale(vecAdd(vecAdd(a, b), c), 1 / 3));
    const flux = vecDot(motion, areaVector);
    signed += flux;
    unsigned += Math.abs(flux);
    largest += vecLength(motion) * vecLength(areaVector);
  }
  signed = Math.abs(signed);
  const slides = unsigned <= ROUNDING_ERROR * largest;
  const cancels = signed <= MESH_ERROR * largest && signed < 0.5 * unsigned;
  return slides || cancels;
}
