/**
 * Wavefront OBJ text of a triangle mesh, for `io/` and the kernel adapters.
 */

import { vec3At } from './vec3.js';

interface ObjGroup {
  /** First entry of the group in `triangles`. */
  readonly start: number;
  /** Number of entries of the group in `triangles`. */
  readonly count: number;
}

interface ObjMesh<G extends ObjGroup> {
  readonly vertices: ArrayLike<number>;
  /** One normal for each vertex. */
  readonly normals: ArrayLike<number>;
  /** 0-based vertex indices, three for each triangle. */
  readonly triangles: ArrayLike<number>;
  readonly faceGroups: readonly G[];
}

/**
 * Write vertices (`v`), normals (`vn`) and triangles (`f`, with 1-based
 * indices). Each face group becomes an OBJ group named after `groupId`.
 */
export function objText<G extends ObjGroup>(
  mesh: ObjMesh<G>,
  groupId: (group: G) => number
): string {
  const { vertices, normals, triangles, faceGroups } = mesh;
  const lines: string[] = ['# brepjs OBJ export'];

  for (let i = 0; i < vertices.length; i += 3) {
    const [x, y, z] = vec3At(vertices, i);
    lines.push(`v ${x} ${y} ${z}`);
  }
  for (let i = 0; i < normals.length; i += 3) {
    const [x, y, z] = vec3At(normals, i);
    lines.push(`vn ${x} ${y} ${z}`);
  }

  const pushTriangles = (start: number, count: number): void => {
    for (let i = start; i < start + count; i += 3) {
      const [a, b, c] = vec3At(triangles, i);
      lines.push(`f ${a + 1}//${a + 1} ${b + 1}//${b + 1} ${c + 1}//${c + 1}`);
    }
  };
  if (faceGroups.length === 0) pushTriangles(0, triangles.length);
  for (const group of faceGroups) {
    lines.push(`g face_${groupId(group)}`);
    pushTriangles(group.start, group.count);
  }

  return lines.join('\n') + '\n';
}
