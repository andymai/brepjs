/**
 * Convex hull operations for the occt-wasm adapter.
 *
 * Runs the shared pure-TS QuickHull over points of the edges and faces, then
 * materialises the resulting facets into an OCCT solid via `buildSolidFromFaces`.
 *
 * @module
 */

import type { KernelShape } from '@/kernel/types.js';
import type { OcctKernelWasm, OcctWasmModule } from './occtWasmTypes.js';
import { quickHull, type Vec3 } from '@/kernel/hullGeometry.js';
import { buildSolidFromFaces } from './constructionOps.js';
import { reading, take, unwrap, withSubShapes } from './helpers.js';

const SAME_POINT = 1e-6;

export function hullFromPoints(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  points: Array<{ x: number; y: number; z: number }>,
  tolerance: number
): KernelShape {
  if (points.length < 4) throw new Error('hullFromPoints: need at least 4 points');
  const { points: hullPoints, faces } = quickHull(points, tolerance);
  if (faces.length < 4) throw new Error('hullFromPoints: degenerate hull (fewer than 4 faces)');
  return buildSolidFromFaces(k, Module, [...hullPoints], [...faces], tolerance, true);
}

const midpointGap = (a: Vec3, b: Vec3, p: Vec3): number =>
  Math.hypot(p.x - (a.x + b.x) / 2, p.y - (a.y + b.y) / 2, p.z - (a.z + b.z) / 2);

/** Points between the ends of an edge. The curve stays within `tolerance` of the lines between them. */
function pointsAlong(k: OcctKernelWasm, edge: number, tolerance: number): Vec3[] {
  if (k.curveType(edge) === 'line') return [];
  const [first = 0, last = 0] = take(k.curveParameters(edge));
  const at = (fraction: number): Vec3 => {
    const [x = 0, y = 0, z = 0] = take(
      k.curvePointAtParam(edge, first + fraction * (last - first))
    );
    return { x, y, z };
  };
  // A gap of a thirtieth of the line is an angle of 15 degrees on a circle.
  const isNear = (a: Vec3, b: Vec3, middle: Vec3) =>
    midpointGap(a, b, middle) <=
    Math.min(tolerance, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 30);
  let points = Array.from({ length: 9 }, (_, i) => at(i / 8));
  for (let count = 8; count < 4096; count *= 2) {
    const middles = points.slice(1).map((_, i) => at((i + 0.5) / count));
    const isDone = middles.every((middle, i) => {
      const [a, b] = [points[i], points[i + 1]];
      return !a || !b || isNear(a, b, middle);
    });
    if (isDone) break;
    points = points.flatMap((point, i) => {
      const middle = middles[i];
      return middle ? [point, middle] : [point];
    });
  }
  return points.slice(1, -1);
}

/** On these surfaces, each point is between two points of the edges, so the edges are enough. */
const STRAIGHT_SURFACES = new Set(['plane', 'cylinder', 'cone', 'extrusion']);

/** The mesh points inside a face. The mesh has 32-bit numbers, so its points on an edge do not count. */
function pointsInside(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: number,
  tolerance: number
): Vec3[] {
  if (STRAIGHT_SURFACES.has(k.surfaceType(face).toLowerCase())) return [];
  return reading(k.tessellate(face, tolerance, 0.5), (mesh) => {
    const from = mesh.getPositionsPtr() >> 2;
    const positions = Module.HEAPF32.slice(from, from + mesh.positionCount);
    const start = mesh.getIndicesPtr() >> 2;
    const triangles = Module.HEAPU32.slice(start, start + mesh.indexCount);
    // The mesh has a side of only one triangle at each edge.
    const count = positions.length / 3;
    const sides = new Map<number, [number, number]>();
    triangles.forEach((a, i) => {
      const b = triangles[i % 3 === 2 ? i - 2 : i + 1] ?? a;
      const key = Math.min(a, b) * count + Math.max(a, b);
      if (!sides.delete(key)) sides.set(key, [a, b]);
    });
    const onEdge = new Set([...sides.values()].flat());
    const points: Vec3[] = [];
    for (let i = 0; i < count; i++) {
      const [x = 0, y = 0, z = 0] = positions.subarray(3 * i, 3 * i + 3);
      if (!onEdge.has(i)) points.push({ x, y, z });
    }
    return points;
  });
}

/** The points of the shapes that can be on the hull. */
function extremePoints(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  shapes: KernelShape[],
  tolerance: number
): Vec3[] {
  return shapes.map(unwrap).flatMap((shape) => [
    ...withSubShapes(k, shape, 'vertex', (vertices) =>
      vertices.map((vertex) => {
        const [x = 0, y = 0, z = 0] = take(k.vertexPosition(vertex));
        return { x, y, z };
      })
    ),
    ...withSubShapes(k, shape, 'edge', (edges) =>
      edges.flatMap((edge) => pointsAlong(k, edge, tolerance))
    ),
    ...withSubShapes(k, shape, 'face', (faces) =>
      faces.flatMap((face) => pointsInside(k, Module, face, tolerance))
    ),
  ]);
}

export function hull(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  shapes: KernelShape[],
  tolerance: number
): KernelShape {
  if (shapes.length === 0) throw new Error('hull: no shapes provided');
  const points = extremePoints(k, Module, shapes, tolerance);
  if (points.length < 4) throw new Error('hull: fewer than 4 vertices extracted from input shapes');
  // Only the same point of two shapes is a copy. A larger limit would remove a small detail.
  return hullFromPoints(k, Module, points, SAME_POINT);
}
