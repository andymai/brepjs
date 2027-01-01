/**
 * The history of the faces of an operation, from their geometry. Manifold records only which solid
 * gave a triangle, and not which face.
 * @module
 */

import type { KernelShape } from '@/kernel/types.js';
import { type Vec3, add, cross, dot, length3, scaleVec, sub } from './approximations.js';
import type { NativeFace } from './nativeFaces.js';

/** For each face of the result, the faces that it came from. */
export type FaceSources = (inputs: KernelShape[], results: KernelShape[]) => KernelShape[][];

/** A transform moves the triangles and keeps their order, so the faces keep their order too. */
export const facesInOrder: FaceSources = (inputs, results) =>
  results.map((_, i) => (inputs.length === results.length ? inputs.slice(i, i + 1) : []));

/**
 * Each face of the result is a part of the face that it came from. `offset` is how far the operation
 * moved the faces along their normals.
 */
export const facesInPlane =
  (offset = 0): FaceSources =>
  (inputs, results) => {
    const nearNormal = groupByNormal(inputs.filter(isNativeFace));
    return results.map((face) => {
      if (!isNativeFace(face)) return [];
      const { normal, originId } = face;
      const [x, y, z] = middleOfLargestTriangle(face);
      const point: Vec3 = [x - offset * normal[0], y - offset * normal[1], z - offset * normal[2]];
      const found = nearNormal(normal).filter((source) => holds(source, normal, point));
      const fromSameSolid = found.filter((source) => source.originId === originId);
      return fromSameSolid.length > 0 ? fromSameSolid : found;
    });
  };

/** The smallest cosine between the normals of a face and of its source. */
const PARALLEL = 0.9999;

/** How far each coordinate of two normals that are `PARALLEL` can differ. */
const SLACK = 0.0142;

/** A cell is wider than twice the slack, so the eight corners around a normal find each cell. */
const CELL = 0.03;
const CORNERS = [-SLACK, SLACK].flatMap((x) =>
  [-SLACK, SLACK].flatMap((y) => [-SLACK, SLACK].map((z): Vec3 => [x, y, z]))
);

function cellOf(normal: Vec3): number {
  const [x, y, z] = normal.map((value) => Math.floor(value / CELL) + 64) as [
    number,
    number,
    number,
  ];
  return (x * 128 + y) * 128 + z;
}

/**
 * Each facet of a curved face is a face here, so a sphere has more than 100,000. A face is compared
 * only with those that can be parallel to it.
 */
function groupByNormal(faces: NativeFace[]): (normal: Vec3) => NativeFace[] {
  const cells = new Map<number, NativeFace[]>();
  for (const face of faces) {
    const key = cellOf(face.normal);
    const cell = cells.get(key);
    if (cell) cell.push(face);
    else cells.set(key, [face]);
  }
  return (normal) => {
    const near = [normal, scaleVec(normal, -1)].flatMap((direction) =>
      CORNERS.map((corner) => cellOf(add(direction, corner)))
    );
    return [...new Set(near)].flatMap((key) => cells.get(key) ?? []);
  };
}

function isNativeFace(face: KernelShape): face is NativeFace {
  return '__nativeFace' in face;
}

function trianglesOf({ tris }: NativeFace): [Vec3, Vec3, Vec3][] {
  const point = (at: number): Vec3 => [tris[at] ?? 0, tris[at + 1] ?? 0, tris[at + 2] ?? 0];
  return Array.from({ length: tris.length / 9 }, (_, i) => [
    point(9 * i),
    point(9 * i + 3),
    point(9 * i + 6),
  ]);
}

function middleOfLargestTriangle(face: NativeFace): Vec3 {
  let largest = -1;
  let middle = face.center;
  for (const [a, b, c] of trianglesOf(face)) {
    const size = dot(cross(sub(b, a), sub(c, a)), face.normal);
    if (size <= largest) continue;
    largest = size;
    middle = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  }
  return middle;
}

/** If `point` is on the face `source`, and `normal` is at a right angle to it. */
function holds(source: NativeFace, normal: Vec3, point: Vec3): boolean {
  if (Math.abs(dot(source.normal, normal)) < PARALLEL) return false;
  // The positions of a face have 32 bits.
  const tolerance = 2 ** -20 * Math.max(1, ...[...source.min, ...source.max].map(Math.abs));
  if (Math.abs(dot(sub(point, source.center), source.normal)) > tolerance) return false;
  return trianglesOf(source).some(([a, b, c]) => {
    const sides: [Vec3, Vec3][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    return sides.every(([from, to]) => {
      const side = sub(to, from);
      return dot(cross(side, sub(point, from)), source.normal) >= -tolerance * length3(side);
    });
  });
}
