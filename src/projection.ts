/**
 * brepjs/projection — 3D-to-2D projection cameras and edge extraction.
 *
 * @example
 * ```typescript
 * import { createCamera, projectEdges } from 'brepjs/projection';
 * ```
 */

export {
  createCamera,
  cameraLookAt,
  cameraFromPlane,
  projectEdges,
  type Camera,
} from './projection/cameraFns.js';

export {
  isProjectionPlane,
  type ProjectionPlane,
  type CubeFace,
  type PlaneConfig,
  PROJECTION_PLANES,
} from './projection/projectionPlanes.js';

// eslint-disable-next-line @typescript-eslint/no-deprecated -- a public name until the next major release
export { makeProjectedEdges } from './projection/makeProjectedEdges.js';
