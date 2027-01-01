/**
 * Topology introspection operations for the brepkit adapter.
 * @module
 */

import type { BrepkitKernel } from './brepkitWasmTypes.js';
import type { KernelShape, ShapeType, ShapeOrientation } from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import {
  type BrepkitHandle,
  isBrepkitHandle,
  solidHandle,
  faceHandle,
  edgeHandle,
  wireHandle,
  vertexHandle,
  shellHandle,
  unwrap,
  unwrapSolidOrThrow,
  toArray,
  syntheticCompounds,
  nextSyntheticId,
  compoundHandle,
  cachedSolidPieces,
  wireEdgeHandles,
} from './helpers.js';
import { wasmIndex } from '@/utils/vec3.js';

/**
 * One solid per separate piece of material in a solid: a boolean can leave
 * several pieces in one kernel solid, all in one shell. A solid in one piece
 * keeps its own handle, since the kernel answers a solid whose cavity shares
 * its shell with a rebuilt one.
 */
function solidPieces(bk: BrepkitKernel, solid: KernelShape): KernelShape[] {
  if (typeof bk.getSolidPieces !== 'function') return [solid];
  const id = unwrap(solid, 'solid');
  const pieces = cachedSolidPieces(bk, id, () => {
    const found = toArray(bk.getSolidPieces(id));
    return found.length > 1 ? found : [id];
  });
  return pieces.length > 1 ? pieces.map(solidHandle) : [solid];
}

function iterCompound(bk: BrepkitKernel, h: number, type: ShapeType): KernelShape[] {
  const children = syntheticCompounds.get(h);
  if (children) {
    return children.flatMap((child) => {
      if (child.type === 'solid' && type === 'solid') return solidPieces(bk, child);
      return child.type === type ? [child] : iterShapes(bk, child, type);
    });
  }
  if (type === 'solid') {
    return toArray(bk.getCompoundSolids(h)).flatMap((id) => solidPieces(bk, solidHandle(id)));
  }
  if (
    type === 'shell' ||
    type === 'face' ||
    type === 'edge' ||
    type === 'vertex' ||
    type === 'wire'
  ) {
    const solids = toArray(bk.getCompoundSolids(h)).map(solidHandle);
    return solids.flatMap((s) => iterShapes(bk, s, type));
  }
  return [];
}

function iterSolid(
  bk: BrepkitKernel,
  shape: KernelShape,
  h: number,
  type: ShapeType
): KernelShape[] {
  switch (type) {
    case 'solid':
      return solidPieces(bk, shape);
    case 'shell':
      return solidPieces(bk, shape).flatMap((piece) =>
        toArray(bk.getSolidShells(unwrap(piece, 'solid'))).map(shellHandle)
      );
    case 'face':
      return toArray(bk.getSolidFaces(h)).map(faceHandle);
    case 'edge':
      return toArray(bk.getSolidEdges(h)).map(edgeHandle);
    case 'vertex':
      return toArray(bk.getSolidVertices(h)).map(vertexHandle);
    case 'wire':
      return toArray(bk.getSolidFaces(h)).flatMap((faceId: number) =>
        toArray(bk.getFaceWires(faceId)).map(wireHandle)
      );
    default:
      return [];
  }
}

function iterShellChildren(bk: BrepkitKernel, h: number, type: 'edge' | 'vertex'): KernelShape[] {
  const faces = toArray(bk.getShellFaces(h)).map(faceHandle);
  const seen = new Set<number>();
  const results: KernelShape[] = [];
  for (const face of faces) {
    for (const child of iterShapes(bk, face, type)) {
      const childId = unwrap(child);
      if (seen.has(childId)) continue;
      seen.add(childId);
      results.push(child);
    }
  }
  return results;
}

function iterShell(
  bk: BrepkitKernel,
  shape: KernelShape,
  h: number,
  type: ShapeType
): KernelShape[] {
  if (type === 'shell') return [shape];
  if (type === 'face') return toArray(bk.getShellFaces(h)).map(faceHandle);
  if (type === 'edge' || type === 'vertex') return iterShellChildren(bk, h, type);
  return [];
}

function iterFace(
  bk: BrepkitKernel,
  shape: KernelShape,
  h: number,
  type: ShapeType
): KernelShape[] {
  if (type === 'face') return [shape];
  if (type === 'edge') {
    const edges = toArray(bk.getFaceWires(h)).flatMap((wire) => wireEdgeHandles(bk, wire));
    return [...new Map(edges.map((edge) => [edge.id, edge])).values()];
  }
  if (type === 'vertex') return toArray(bk.getFaceVertices(h)).map(vertexHandle);
  if (type === 'wire') return toArray(bk.getFaceWires(h)).map(wireHandle);
  return [];
}

function uniqueWireVertices(bk: BrepkitKernel, h: number): KernelShape[] {
  const edgeIds = toArray(bk.getWireEdges(h));
  const seen = new Set<string>();
  const results: KernelShape[] = [];
  for (const eid of edgeIds) {
    const verts = bk.getEdgeVertices(eid);
    const coords = [
      [wasmIndex(verts, 0), wasmIndex(verts, 1), wasmIndex(verts, 2)],
      [wasmIndex(verts, 3), wasmIndex(verts, 4), wasmIndex(verts, 5)],
    ] as const;
    for (const [x, y, z] of coords) {
      const key = `${x},${y},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(vertexHandle(bk.makeVertex(x, y, z)));
    }
  }
  return results;
}

function iterWire(
  bk: BrepkitKernel,
  shape: KernelShape,
  h: number,
  type: ShapeType
): KernelShape[] {
  if (type === 'wire') return [shape];
  if (type === 'edge') return wireEdgeHandles(bk, h);
  if (type === 'vertex') return uniqueWireVertices(bk, h);
  return [];
}

function iterEdge(
  bk: BrepkitKernel,
  shape: KernelShape,
  h: number,
  type: ShapeType
): KernelShape[] {
  if (type === 'edge') return [shape];
  if (type === 'vertex') {
    const verts = bk.getEdgeVertices(h);
    const v1 = bk.makeVertex(wasmIndex(verts, 0), wasmIndex(verts, 1), wasmIndex(verts, 2));
    const v2 = bk.makeVertex(wasmIndex(verts, 3), wasmIndex(verts, 4), wasmIndex(verts, 5));
    return [vertexHandle(v1), vertexHandle(v2)];
  }
  return [];
}

export function iterShapes(bk: BrepkitKernel, shape: KernelShape, type: ShapeType): KernelShape[] {
  const h = unwrap(shape);
  const bkHandle = shape as BrepkitHandle;

  switch (bkHandle.type) {
    case 'compound':
      return iterCompound(bk, h, type);
    case 'solid':
      return iterSolid(bk, shape, h, type);
    case 'shell':
      return iterShell(bk, shape, h, type);
    case 'face':
      return iterFace(bk, shape, h, type);
    case 'wire':
      return iterWire(bk, shape, h, type);
    case 'edge':
      return iterEdge(bk, shape, h, type);
    default:
      return [];
  }
}

export function iterShapeList(
  _bk: BrepkitKernel,
  list: KernelShape,
  callback: (item: KernelShape) => void
): void {
  if (Array.isArray(list)) {
    for (const item of list) callback(item);
  }
}

export function shapeType(_bk: BrepkitKernel, shape: KernelShape): ShapeType {
  if (isBrepkitHandle(shape)) return shape.type;
  throw new Error('brepkit: cannot determine shape type of non-brepkit handle');
}

export function isSame(_bk: BrepkitKernel, a: KernelShape, b: KernelShape): boolean {
  return isBrepkitHandle(a) && isBrepkitHandle(b) && a.id === b.id && a.type === b.type;
}

export function isEqual(_bk: BrepkitKernel, a: KernelShape, b: KernelShape): boolean {
  return isSame(_bk, a, b);
}

export function downcast(_bk: BrepkitKernel, shape: KernelShape, _type?: ShapeType): KernelShape {
  return shape;
}

/**
 * Repairs and batches change a solid in place under its own id, so a solid, and
 * each solid of a compound, gets an arena copy. No operation changes any other
 * shape in place, so it shares its arena id under a new wrapper: callers track
 * ownership by `.wrapped` identity. A synthetic compound's `delete` clears its
 * child list, so its copy gets a list of its own, of copied children.
 */
export function copyShape(bk: BrepkitKernel, shape: KernelShape): KernelShape {
  if (!isBrepkitHandle(shape)) return shape;
  if (shape.type === 'solid') return solidHandle(bk.copySolid(shape.id));
  if (shape.type !== 'compound') return { ...shape };
  const children = syntheticCompounds.get(shape.id);
  if (children) {
    const id = nextSyntheticId();
    syntheticCompounds.set(
      id,
      children.map((child) => copyShape(bk, child) as BrepkitHandle)
    );
    return compoundHandle(id);
  }
  const copies = toArray(bk.getCompoundSolids(shape.id)).map((id) => bk.copySolid(id));
  return compoundHandle(bk.makeCompound(copies));
}

export function hashCode(_bk: BrepkitKernel, shape: KernelShape, upperBound: number): number {
  if (!isBrepkitHandle(shape)) return 0;
  return shape.id % upperBound;
}

export function isNull(_bk: BrepkitKernel, shape: KernelShape): boolean {
  return !shape || !isBrepkitHandle(shape);
}

export function shapeOrientation(bk: BrepkitKernel, shape: KernelShape): ShapeOrientation {
  const h = unwrap(shape);
  const { wire } = shape as BrepkitHandle;
  if (wire !== undefined) return bk.isEdgeForwardInWire(h, wire) ? 'forward' : 'reversed';
  return bk.getShapeOrientation(h) as ShapeOrientation;
}

export function edgeToFaceMap(bk: BrepkitKernel, shape: KernelShape): string {
  const solidId = unwrapSolidOrThrow(shape, 'edgeToFaceMap');
  return bk.edgeToFaceMap(solidId);
}

export function sharedEdges(
  bk: BrepkitKernel,
  faceA: KernelShape,
  faceB: KernelShape
): KernelShape[] {
  const aId = unwrap(faceA, 'face');
  const bId = unwrap(faceB, 'face');
  return Array.from(bk.sharedEdges(aId, bId)).map((id) => edgeHandle(id));
}

export function adjacentFaces(
  bk: BrepkitKernel,
  shape: KernelShape,
  face: KernelShape
): KernelShape[] {
  const solidId = unwrapSolidOrThrow(shape, 'adjacentFaces');
  const faceId = unwrap(face, 'face');
  return Array.from(bk.adjacentFaces(solidId, faceId)).map((id) => faceHandle(id));
}

function faceIdsForSew(bk: BrepkitKernel, shape: KernelShape): number[] {
  const h = shape as BrepkitHandle;
  if (h.type === 'face') return [h.id];
  if (h.type === 'solid') return toArray(bk.getSolidFaces(h.id));
  if (h.type === 'shell') return toArray(bk.getShellFaces(h.id));
  return [];
}

const holeWeldProbes = new WeakMap<BrepkitKernel, boolean>();

/**
 * brepkit-wasm before 4.11.19 welds the walls of a hole so that they face away
 * from the hole when the face holds the hole the same way round as its
 * outline, and the solid then adds the hole's volume. The peer range still
 * admits those builds. The probe welds a 3 x 3 x 1 plate with a 1 x 1 hole and
 * reads its volume: 8 with the hole left out, 10 with it added. It runs once
 * per kernel, inside a checkpoint it restores and discards.
 */
function weldsHolesFacingIn(bk: BrepkitKernel): boolean {
  const known = holeWeldProbes.get(bk);
  if (known !== undefined) return known;
  let facingIn: boolean;
  const mark = bk.checkpoint();
  try {
    const corners = (lo: number, hi: number): Array<[number, number]> => [
      [lo, lo],
      [hi, lo],
      [hi, hi],
      [lo, hi],
    ];
    const outline = corners(0, 3);
    const hole = corners(1, 2);
    const ring = (pts: Array<[number, number]>, z: number): number =>
      bk.makePolygonWire(pts.flatMap(([x, y]) => [x, y, z]));
    const faces: number[] = [];
    for (const z of [0, 1]) {
      const cap = bk.makePlanarFaceFromWire(ring(outline, z));
      faces.push(bk.addHolesToFace(cap, [ring(hole, z)]));
    }
    for (const pts of [outline, hole]) {
      pts.forEach(([x0, y0], i) => {
        const [x1, y1] = pts[(i + 1) % pts.length] as [number, number];
        faces.push(bk.makePolygon([x0, y0, 0, x1, y1, 0, x1, y1, 1, x0, y0, 1]));
      });
    }
    facingIn = Math.abs(bk.volume(bk.weldShellsAndFaces(faces, 1e-7), 0.1) - 8) < 1e-6;
  } catch {
    facingIn = false;
  } finally {
    bk.restore(mark);
    bk.discardCheckpoint(mark);
  }
  holeWeldProbes.set(bk, facingIn);
  return facingIn;
}

export function sew(bk: BrepkitKernel, shapes: KernelShape[], tolerance?: number): KernelShape {
  const faceIds = shapes.flatMap((s) => faceIdsForSew(bk, s));
  const holed =
    typeof bk.getFaceWires === 'function' && faceIds.some((id) => bk.getFaceWires(id).length > 1);
  if (holed && !weldsHolesFacingIn(bk)) {
    throw new UnsupportedKernelOperationError(
      'brepkit: welding a face with a hole to the walls of the hole needs brepkit-wasm 4.11.19 or later'
    );
  }
  const tol = tolerance ?? 1e-7;
  let solidId: number;
  try {
    solidId = bk.weldShellsAndFaces(faceIds, tol);
  } catch (e: unknown) {
    console.warn('brepkit: weldShellsAndFaces failed, falling back to sewFaces:', e);
    solidId = bk.sewFaces(faceIds, tol);
  }
  return sewnShell(bk, solidId);
}

/**
 * Both sewing bindings wrap the one shell they sew in a solid and return the
 * solid's handle; the shell has its own, which shell queries need.
 */
function sewnShell(bk: BrepkitKernel, solidId: number): KernelShape {
  const [shellId] = toArray(bk.getSolidShells(solidId));
  if (shellId === undefined) throw new Error('brepkit: sewing returned a solid with no shell');
  return shellHandle(shellId);
}

/** Co-located factory: returns the topology-iteration slice of {@link KernelAdapter} bound to `bk`. */
export function makeTopologyOps(bk: BrepkitKernel) {
  return {
    iterShapes: (shape, type) => iterShapes(bk, shape, type),
    iterShapeList: (list, callback) => {
      iterShapeList(bk, list, callback);
    },
    shapeType: (shape) => shapeType(bk, shape),
    isSame: (a, b) => isSame(bk, a, b),
    isEqual: (a, b) => isEqual(bk, a, b),
    downcast: (shape, type) => downcast(bk, shape, type),
    copyShape: (shape) => copyShape(bk, shape),
    hashCode: (shape, upperBound) => hashCode(bk, shape, upperBound),
    isNull: (shape) => isNull(bk, shape),
    shapeOrientation: (shape) => shapeOrientation(bk, shape),
    edgeToFaceMap: (shape) => edgeToFaceMap(bk, shape),
    sharedEdges: (faceA, faceB) => sharedEdges(bk, faceA, faceB),
    adjacentFaces: (shape, face) => adjacentFaces(bk, shape, face),
    sew: (shapes, tolerance) => sew(bk, shapes, tolerance),
  } satisfies Pick<
    KernelAdapter,
    | 'iterShapes'
    | 'iterShapeList'
    | 'shapeType'
    | 'isSame'
    | 'isEqual'
    | 'downcast'
    | 'copyShape'
    | 'hashCode'
    | 'isNull'
    | 'shapeOrientation'
    | 'edgeToFaceMap'
    | 'sharedEdges'
    | 'adjacentFaces'
    | 'sew'
  >;
}
