/**
 * Triangles for flat faces that BRepMesh gives none, or not all.
 *
 * BRepMesh leaves out a valid flat face when its outline has edges below the 2D tolerance of the
 * mesher (about 1e-5). Where a face is so narrow that the straight pieces of its two sides cross, it
 * leaves out the triangles at that place. It reports no error.
 *
 * @module
 */

import type { KernelMeshResult, MeshOptions } from '@/kernel/types.js';
import { vec3At, wasmIndex, type Vec3 } from '@/utils/vec3.js';
import { reading, take, withSubShapes } from './helpers.js';
import type { OcctKernelWasm, OcctWasmModule } from './occtWasmTypes.js';
import { completeFlat, triangulateFlat, type FlatTriangles } from './triangulateFlat.js';

const HASH_MAX = 2147483647;

/** The points of an edge in the direction of its wire, without the last one, and its two vertices. */
function pathOf(k: OcctKernelWasm, Module: OcctWasmModule, edge: number, tolerance: number) {
  return withSubShapes(k, edge, 'vertex', (vertices) => {
    // A closed edge has one vertex, and its orientation can be either of the two.
    const [any] = vertices;
    const from = vertices.find((v) => k.shapeOrientation(v) === 'forward') ?? any;
    const to = vertices.find((v) => k.shapeOrientation(v) === 'reversed') ?? any;
    if (from === undefined || to === undefined) return null;
    const [x = 0, y = 0, z = 0] = take(k.vertexPosition(from));
    // The points of the mesh. A short straight edge can have one in its middle too.
    const heap = reading(k.wireframe(edge, tolerance, 1), (line) => {
      const at = line.getPointsPtr() >> 2;
      return Module.HEAPF32.slice(at, at + line.pointCount);
    });
    const inner: Vec3[] = [];
    for (let i = 3; i + 3 < heap.length; i += 3)
      inner.push([heap[i] ?? 0, heap[i + 1] ?? 0, heap[i + 2] ?? 0]);
    if (k.shapeOrientation(edge) === 'reversed') inner.reverse();
    const points: Vec3[] = [[x, y, z], ...inner];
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

/** The lengths of the sides of an outline. */
const lengthsOf = (outline: Vec3[]) =>
  outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length] ?? p;
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  });

type Triangles = { vertices: Float32Array; triangles: ArrayLike<number> };

/** The area of the triangles from `start` to `end`, up to the first sum above `enough`. */
function areaOf(
  { vertices, triangles }: Triangles,
  start = 0,
  end = triangles.length,
  enough = Infinity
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

/** The points of the triangles of a face, three for each. */
function trianglePoints({ vertices, triangles, faceGroups }: KernelMeshResult, face: number) {
  const group = faceGroups.find(({ faceHash }) => faceHash === face);
  const { start = 0, count = 0 } = group ?? {};
  return Array.from(triangles.subarray(start, start + count), (i): Vec3 => vec3At(vertices, i * 3));
}

/** Below this area, compare the triangles of a face with the area that the kernel gives. */
const SMALL_AREA = 1e-6;

/**
 * The points and triangles of a flat face, or null if the triangles do not have its area. `own` has
 * the points of the triangles that the kernel made, three for each. They stay if they fit.
 */
function meshFlatFace(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: number,
  { tolerance, includeUVs }: MeshOptions,
  own: Vec3[]
) {
  const outlines = outlinesOf(k, Module, face, tolerance);
  if (!outlines) return null;
  const points = outlines.flat();
  const vertices = Float32Array.from(points.flat());
  // Each piece of an outline can be as far from its curve as the tolerance.
  const most = outlines.flatMap(lengthsOf).reduce((sum, side) => sum + side, 0) * tolerance;
  const area = k.getSurfaceArea(face);
  const fitting = (flat: FlatTriangles | null, limit = most) =>
    flat && Math.abs(areaOf({ vertices, triangles: flat.triangles }) - area) <= limit ? flat : null;
  const flat =
    (own.length
      ? fitting(completeFlat(outlines, own))
      : fitting(triangulateFlat(outlines), Math.max(most, area / 2))) ??
    fitting(completeFlat(outlines, []));
  if (!flat) return null;
  return {
    faceHash: k.hashCode(face, HASH_MAX),
    vertices,
    triangles: Uint32Array.from(flat.triangles),
    normals: points.flatMap(() => flat.normal),
    uvs: includeUVs ? points.flatMap(([x, y, z]) => take(k.uvFromPoint(face, x, y, z))) : [],
  };
}

/**
 * The faces with a point that no triangle uses. The points of a face follow each other, in the order
 * of the groups, so a point between two groups can be from either of them.
 */
function facesWithUnusedPoints({ vertices, triangles, faceGroups }: KernelMeshResult) {
  const isUsed = new Uint8Array(vertices.length / 3);
  for (const i of triangles) isUsed[i] = 1;
  const faces = new Set<number | undefined>();
  if (!isUsed.includes(0)) return faces;
  let next = 0;
  let before: number | undefined;
  for (const { faceHash, start, count } of faceGroups) {
    const from = next;
    for (let i = start; i < start + count; i++) next = Math.max(next, wasmIndex(triangles, i) + 1);
    if (isUsed[from] === 0) faces.add(before);
    if (isUsed.subarray(from, next).includes(0)) faces.add(faceHash);
    before = faceHash;
  }
  return isUsed[next] === 0 ? faces.add(before) : faces;
}

/** The mesh, with triangles for each flat face that has none, or not all of them. */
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
  const incomplete = facesWithUnusedPoints(mesh);
  // A face that the shape contains two times has two groups, and the kernel counts it one time.
  if (!isSmall && !incomplete.size && k.subShapeCount(shape, 'face') <= areas.size) return mesh;

  const added = withSubShapes(k, shape, 'face', (faces) =>
    faces.flatMap((face) => {
      const faceHash = k.hashCode(face, HASH_MAX);
      const area = areas.get(faceHash) ?? 0;
      const isIncomplete = area > SMALL_AREA && incomplete.has(faceHash);
      if ((area > SMALL_AREA && !isIncomplete) || k.surfaceType(face) !== 'plane') return [];
      if (!isIncomplete && area > k.getSurfaceArea(face) / 2) return [];
      const own = isIncomplete ? trianglePoints(mesh, faceHash) : [];
      return meshFlatFace(k, Module, face, options, own) ?? [];
    })
  );
  return added.length ? withFaces(mesh, copiesOf(k, shape, mesh, added), options) : mesh;
}

type AddedFace = NonNullable<ReturnType<typeof meshFlatFace>>;

/** Each face as often as the shape contains it. A face between two solids is turned in one of them. */
function copiesOf(
  k: OcctKernelWasm,
  shape: number,
  { faceGroups }: KernelMeshResult,
  added: AddedFace[]
): AddedFace[] {
  const sides = withSubShapes(k, shape, 'shell', (shells) =>
    shells.flatMap((shell) =>
      withSubShapes(k, shell, 'face', (faces) =>
        faces.map((face) => ({
          faceHash: k.hashCode(face, HASH_MAX),
          side: k.shapeOrientation(face),
        }))
      )
    )
  );
  return added.flatMap((face) => {
    const isSame = (other: { faceHash: number }) => other.faceHash === face.faceHash;
    const own = sides.filter(isSame);
    const turned = {
      ...face,
      triangles: face.triangles.slice().reverse(),
      normals: face.normals.map((n) => -n),
    };
    const length = Math.max(1, own.length, faceGroups.filter(isSame).length);
    return Array.from({ length }, (_, i) =>
      (own[i] ?? own[0])?.side === own[0]?.side ? face : turned
    );
  });
}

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
