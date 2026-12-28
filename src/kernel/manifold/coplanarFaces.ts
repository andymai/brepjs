// manifold-3d 3 writes a `faceID` for each group of coplanar triangles. Version 4
// writes none for the solids of this adapter, so this file finds the groups.

import { type Vec3, cross, dot, length3, sub } from './approximations.js';
import type { ManifoldSolid } from './meshHandle.js';
import { type ManifoldMesh, originsOfTriangles } from './nativeFaces.js';
import { isWellFormed } from './repairOps.js';

export const nextInTriangle = (h: number): number => (h % 3 === 2 ? h - 2 : h + 1);

// For each edge of a triangle, the same edge of the adjacent triangle, or -1.
function pairedEdges(triVerts: Uint32Array): Int32Array {
  const byEnds = new Map<number, number>();
  const end = (h: number): number => triVerts[nextInTriangle(h)] ?? 0;
  triVerts.forEach((start, h) => byEnds.set(start * 2 ** 26 + end(h), h));
  return Int32Array.from(triVerts, (start, h) => byEnds.get(end(h) * 2 ** 26 + start) ?? -1);
}

// Connected triangles of one input solid get the same ID when all their vertices are
// nearer than `tolerance` to the plane of the largest triangle, and the normals agree.
// Far from the origin, the tolerance can be larger than the thickness of a thin plate.
function coplanarFaceIds(mesh: ManifoldMesh, tolerance: number): Uint32Array {
  const { triVerts, vertProperties, numProp } = mesh;
  const pairs = pairedEdges(triVerts);
  const point = (h: number): Vec3 => {
    const v = (triVerts[h] ?? 0) * numProp;
    return [vertProperties[v] ?? 0, vertProperties[v + 1] ?? 0, vertProperties[v + 2] ?? 0];
  };
  const triangles = Array.from(originsOfTriangles(mesh), (origin, triangle) => {
    const base = point(triangle * 3);
    const normal = cross(sub(point(triangle * 3 + 1), base), sub(point(triangle * 3 + 2), base));
    return { triangle, origin, base, normal, size: length3(normal) };
  });

  const ids = new Uint32Array(triangles.length);
  const largestFirst = [...triangles].sort((a, b) => b.size - a.size);
  for (const { triangle: seed, origin, base, normal, size } of largestFirst) {
    if (ids[seed] !== 0) continue;
    ids[seed] = seed + 1;
    const open = [seed * 3, seed * 3 + 1, seed * 3 + 2];
    for (let edge = open.pop(); edge !== undefined; edge = open.pop()) {
      const pair = pairs[edge] ?? -1;
      const triangle = Math.floor(pair / 3);
      const adjacent = triangles[triangle];
      if (ids[triangle] !== 0 || adjacent?.origin !== origin) continue;
      if (dot(adjacent.normal, normal) < 0.5 * adjacent.size * size) continue;
      const second = nextInTriangle(pair);
      const third = nextInTriangle(second);
      if (Math.abs(dot(sub(point(third), base), normal)) >= tolerance * size) continue;
      ids[triangle] = seed + 1;
      open.push(second, third);
    }
  }
  return ids;
}

export function meshWithFaces(solid: ManifoldSolid): ManifoldMesh {
  if (typeof solid.getMesh64 !== 'function') return solid.getMesh();
  if (!isWellFormed({ manifold: solid })) {
    return { numProp: 3, vertProperties: new Float32Array(), triVerts: new Uint32Array() };
  }
  const mesh: ManifoldMesh = solid.getMesh64();
  const { min, max } = solid.boundingBox() as { min: number[]; max: number[] };
  const scale = Math.max(...[...min, ...max].map(Math.abs));
  return { ...mesh, faceID: coplanarFaceIds(mesh, 2 ** -23 * scale) };
}
