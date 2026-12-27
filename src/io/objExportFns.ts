/**
 * Wavefront OBJ export from ShapeMesh data.
 * Pure string formatting — no kernel dependency.
 */

import type { ShapeMesh } from '@/topology/meshFns.js';
import { objText } from '@/utils/objText.js';

/**
 * Export a ShapeMesh as a Wavefront OBJ string.
 *
 * Produces vertices (`v`), normals (`vn`), and face indices (`f`) with
 * OBJ's 1-based indexing. When `faceGroups` are present, each group
 * becomes a named OBJ group (`g face_<id>`).
 *
 * @param mesh - Triangulated mesh from `meshShape()`.
 * @returns A Wavefront OBJ string ready to save as a `.obj` file.
 *
 * @example
 * ```ts
 * const mesh = meshShape(solid);
 * const objString = exportOBJ(mesh);
 * ```
 */
export function exportOBJ(mesh: ShapeMesh): string {
  return objText(mesh, (group) => group.faceId);
}
