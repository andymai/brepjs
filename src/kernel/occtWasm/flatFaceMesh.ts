/**
 * Triangles for flat faces that BRepMesh gives none.
 *
 * BRepMesh leaves out a valid flat face when its outline has edges below the 2D tolerance of the
 * mesher (about 1e-5), and reports no error.
 *
 * @module
 */

import type { KernelMeshResult, MeshOptions } from '@/kernel/types.js';
import { vec3At, wasmIndex, type Vec3 } from '@/utils/vec3.js';
import type { OcctKernelWasm, OcctWasmModule } from './occtWasmTypes.js';
import { triangulateFlat } from './triangulateFlat.js';

const HASH_MAX = 2147483647;

/** Read a kernel buffer and free it, also when the read fails. */
function reading<B extends { delete(): void }, T>(buffer: B, read: (buffer: B) => T): T {
  try {
    return read(buffer);
  } finally {
    buffer.delete();
  }
}

const take = <T>(vec: { size(): number; get(i: number): T; delete(): void }): T[] =>
  reading(vec, () => Array.from({ length: vec.size() }, (_, i) => vec.get(i)));

/** Call `use` with the sub-shapes of a shape, and release them after it. */
function withSubShapes<T>(
  k: OcctKernelWasm,
  id: number,
  type: string,
  use: (ids: number[]) => T
): T {
  const ids = take(k.getSubShapes(id, type));
  try {
    return use(ids);
  } finally {
    for (const sub of ids) k.release(sub);
  }
}

/** The points of an edge in the direction of its wire, without the last one, and its two vertices. */
function pathOf(k: OcctKernelWasm, Module: OcctWasmModule, edge: number, tolerance: number) {
  return withSubShapes(k, edge, 'vertex', (vertices) => {
    // A closed edge has one vertex, and its orientation can be either of the two.
    const [any] = vertices;
    const from = vertices.find((v) => k.shapeOrientation(v) === 'forward') ?? any;
    const to = vertices.find((v) => k.shapeOrientation(v) === 'reversed') ?? any;
    if (from === undefined || to === undefined) return null;
    const [x = 0, y = 0, z = 0] = take(k.vertexPosition(from));
    const points: Vec3[] = [[x, y, z]];
    if (k.curveType(edge) !== 'line') {
      const heap = reading(k.wireframe(edge, tolerance, 1), (line) => {
        const at = line.getPointsPtr() >> 2;
        return Module.HEAPF32.slice(at, at + line.pointCount);
      });
      const inner: Vec3[] = [];
      for (let i = 3; i + 3 < heap.length; i += 3)
        inner.push([heap[i] ?? 0, heap[i + 1] ?? 0, heap[i + 2] ?? 0]);
      points.push(...(k.shapeOrientation(edge) === 'reversed' ? inner.reverse() : inner));
    }
    return { from: k.hashCode(from, HASH_MAX), to: k.hashCode(to, HASH_MAX), points };
  });
}

/** The closed outlines of a face, with the face on the left side of each. */
function outlinesOf(k: OcctKernelWasm, Module: OcctWasmModule, face: number, tolerance: number) {
  const paths = withSubShapes(k, face, 'wire', (wires) =>
    wires.flatMap((wire) =>
      withSubShapes(k, wire, 'edge', (edges) =>
        edges.map((edge) => pathOf(k, Module, edge, tolerance))
      )
    )
  );
  const outlines: Vec3[][] = [];
  while (paths.length) {
    const path = paths.pop();
    if (!path) return null;
    const { from } = path;
    const points = [...path.points];
    for (let { to } = path; to !== from;) {
      const [next] = paths.splice(paths.findIndex((p) => p?.from === to) >>> 0, 1);
      if (!next) return null;
      points.push(...next.points);
      ({ to } = next);
    }
    outlines.push(points);
  }
  return outlines;
}

type Triangles = Pick<KernelMeshResult, 'vertices' | 'triangles'>;

/** The area of the triangles from `start` to `end`, up to the first sum above `enough`. */
function areaOf(
  { vertices, triangles }: Triangles,
  start: number,
  end: number,
  enough: number
): number {
  let area = 0;
  for (let i = start; i < end && area <= enough; i += 3) {
    const corner = (j: number) => vec3At(vertices, wasmIndex(triangles, i + j) * 3);
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [corner(0), corner(1), corner(2)];
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return area;
}

/** Below this area, compare the triangles of a face with the area that the kernel gives. */
const SMALL_AREA = 1e-6;

/** The points and triangles of a flat face, or null if the triangles do not have its area. */
function meshFlatFace(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: number,
  { tolerance, includeUVs }: MeshOptions
) {
  const outlines = outlinesOf(k, Module, face, tolerance);
  const flat = outlines && triangulateFlat(outlines);
  if (!flat) return null;
  const points = outlines.flat();
  const vertices = Float32Array.from(points.flat());
  const triangles = Uint32Array.from(flat.triangles);
  const enough = k.getSurfaceArea(face) / 2;
  if (areaOf({ vertices, triangles }, 0, triangles.length, enough) <= enough) return null;
  return {
    faceHash: k.hashCode(face, HASH_MAX),
    vertices,
    triangles,
    normals: points.flatMap(() => flat.normal),
    uvs: includeUVs ? points.flatMap(([x, y, z]) => take(k.uvFromPoint(face, x, y, z))) : [],
  };
}

/**
 * The mesh, with triangles for each flat face that has none, or only some without an area.
 *
 * @throws If a face stays out of the mesh and its area is above the square of the tolerance.
 */
export function addMissingFlatFaces(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  shape: number,
  options: MeshOptions,
  mesh: KernelMeshResult
): KernelMeshResult {
  const areas = new Map(
    mesh.faceGroups.map(({ faceHash, start, count }) => [
      faceHash,
      areaOf(mesh, start, start + count, SMALL_AREA),
    ])
  );
  const isSmall = [...areas.values()].some((area) => area <= SMALL_AREA);
  // A face that the shape contains two times has two groups, and the kernel counts it one time.
  if (!isSmall && k.subShapeCount(shape, 'face') <= areas.size) return mesh;

  const added = withSubShapes(k, shape, 'face', (faces) =>
    faces.flatMap((face) => {
      const hash = k.hashCode(face, HASH_MAX);
      const area = areas.get(hash) ?? 0;
      if (area > SMALL_AREA) return [];
      const wanted = k.getSurfaceArea(face);
      if (area > wanted / 2) return [];
      const added = k.surfaceType(face) === 'plane' && meshFlatFace(k, Module, face, options);
      if (added) return added;
      // Below this area, the hole is smaller than the precision that the caller asks for.
      if (wanted <= options.tolerance ** 2) return [];
      throw new Error(`mesh: face ${hash} with the area ${wanted} has no triangles`);
    })
  );
  return added.length ? withFaces(mesh, added, options) : mesh;
}

type AddedFace = NonNullable<ReturnType<typeof meshFlatFace>>;

/** The mesh with these faces. They replace the triangles that the mesh has for them. */
function withFaces(
  mesh: KernelMeshResult,
  added: AddedFace[],
  { includeUVs, skipNormals }: MeshOptions
): KernelMeshResult {
  const replaced = new Set(added.map(({ faceHash }) => faceHash));
  const parts = mesh.faceGroups
    .filter(({ faceHash }) => !replaced.has(faceHash))
    .map(({ faceHash, start, count }) => ({
      faceHash,
      triangles: mesh.triangles.subarray(start, start + count),
    }));
  let first = mesh.vertices.length / 3;
  for (const { faceHash, vertices, triangles } of added) {
    const offset = first;
    parts.push({ faceHash, triangles: triangles.map((i) => i + offset) });
    first += vertices.length / 3;
  }
  let start = 0;
  const faceGroups = parts.map(({ faceHash, triangles: { length: count } }) => {
    start += count;
    return { start: start - count, count, faceHash };
  });
  const floats = (own: Float32Array, more: (face: AddedFace) => ArrayLike<number>) =>
    joined(Float32Array, [own, ...added.map(more)]);
  return {
    vertices: floats(mesh.vertices, (face) => face.vertices),
    normals: skipNormals ? mesh.normals : floats(mesh.normals, (face) => face.normals),
    uvs: includeUVs ? floats(mesh.uvs, (face) => face.uvs) : mesh.uvs,
    triangles: joined(
      Uint32Array,
      parts.map((part) => part.triangles)
    ),
    faceGroups,
  };
}

function joined<T extends Float32Array | Uint32Array>(
  Type: new (length: number) => T,
  parts: ArrayLike<number>[]
): T {
  const all = new Type(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
