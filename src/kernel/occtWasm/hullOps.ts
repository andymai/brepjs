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
import { meshDeflection, quickHull, type Vec3 } from '@/kernel/hullGeometry.js';
import { buildSolidFromFaces } from './constructionOps.js';
import { getNurbsCurveData } from './curveOps.js';
import { boundingBox } from './measureOps.js';
import { handle, reading, take, unwrap, withSubShapes } from './helpers.js';

const SAME_POINT = 1e-6;
const MAX_HALVINGS = 8;
const SPLINES = new Set(['bspline', 'bezier']);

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

interface Sample extends Vec3 {
  readonly parameter: number;
}

/** A gap of a thirtieth of the line is an angle of 15 degrees on a circle. */
function isNear(a: Vec3, b: Vec3, middle: Vec3, tolerance: number): boolean {
  const gap = Math.hypot(
    middle.x - (a.x + b.x) / 2,
    middle.y - (a.y + b.y) / 2,
    middle.z - (a.z + b.z) / 2
  );
  return gap <= Math.min(tolerance, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 30);
}

/** The first parameters to look at. A spline can turn between each two of its knots. */
function firstParameters(k: OcctKernelWasm, edge: number): number[] {
  const [first = 0, last = 0] = take(k.curveParameters(edge));
  const spline = SPLINES.has(k.curveType(edge)) ? getNurbsCurveData(k, handle('edge', edge)) : null;
  const inside = spline?.knots.filter((knot) => knot > first && knot < last) ?? [];
  const ends = [first, ...inside, last];
  const parts = Math.max(spline?.degree ?? 1, Math.ceil(8 / (ends.length - 1)));
  return ends.flatMap((end, i) => {
    const next = ends[i + 1];
    if (next === undefined) return [end];
    return Array.from({ length: parts }, (_, part) => end + (part / parts) * (next - end));
  });
}

/** Points between the ends of an edge. The curve stays within `tolerance` of the lines between them. */
function pointsAlong(k: OcctKernelWasm, edge: number, tolerance: number): Vec3[] {
  if (k.curveType(edge) === 'line') return [];
  const at = (parameter: number): Sample => {
    const [x = 0, y = 0, z = 0] = take(k.curvePointAtParam(edge, parameter));
    return { x, y, z, parameter };
  };
  const between = (a: Sample, b: Sample, halvings: number): Sample[] => {
    const middle = at((a.parameter + b.parameter) / 2);
    if (halvings === 0 || isNear(a, b, middle, tolerance)) return [];
    return [...between(a, middle, halvings - 1), middle, ...between(middle, b, halvings - 1)];
  };
  const samples = firstParameters(k, edge).map(at);
  return samples
    .flatMap((a, i) => {
      const b = samples[i + 1];
      return b ? [a, ...between(a, b, MAX_HALVINGS)] : [];
    })
    .slice(1);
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
  const deflection = meshDeflection(boundingBox(k, handle('face', face)), tolerance);
  return reading(k.tessellate(face, deflection, 0.5), (mesh) => {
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
