import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { KernelTopologyOps } from '@/kernel/interfaces/topologyOps.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import type { KernelShape, ShapeOrientation, ShapeType } from '@/kernel/types.js';
import { placeRing, profileCrossSection, type Vec3 } from './approximations.js';
import type { ManifoldModule } from './helpers.js';
import {
  asManifoldShape,
  brepCache,
  cloneSolid,
  occtOrThrow,
  resolveOcct,
  unwrap,
  wrap,
  type ManifoldShape,
} from './meshHandle.js';
import { makeNode, type OpNode } from './opGraph.js';
import { sidesWithoutOcct, wireSides } from './curveDesc.js';
import type { WireParams } from './profileOps.js';
import { meshWithFaces } from './coplanarFaces.js';
import { replay } from './replay.js';
import { extractFaces, type NativeFace } from './nativeFaces.js';
import {
  extractEdges,
  extractVertices,
  type NativeEdge,
  type NativeVertex,
} from './nativeEdges.js';
import { wiresOfFace } from './faceWires.js';
import { translate } from './transformOps.js';

const SAME_POINT = 2e-6; // The largest gap between the two ends of a closed profile.

// Profiles carry construction data in a mesh handle before extrusion.
const PROFILE_TYPES: Readonly<Record<string, ShapeType>> = {
  profileFace: 'face',
  profileWire: 'wire',
  profileEdge: 'edge',
};

function isProfileOp(op: string): boolean {
  return op in PROFILE_TYPES;
}

function brepOf(shape: KernelShape, method: string): { occt: KernelAdapter; brep: KernelShape } {
  const ms = asManifoldShape(shape);
  if (!ms) {
    throw new Error(`manifold: ${method} requires a manifold shape handle`);
  }
  if (!ms.node.replayable) {
    throw new Error(
      `manifold: ${method} unsupported; shape originates from a non-replayable op (raw mesh import or mesh boolean)`
    );
  }
  const occt = occtOrThrow(method);
  const cached = brepCache.get(ms.node);
  if (cached !== undefined) {
    return { occt, brep: cached };
  }
  const brep = replay(ms.node, occt);
  brepCache.set(ms.node, brep);
  return { occt, brep };
}

function shapeType(shape: KernelShape): ShapeType {
  // A manifold-3d solid is, by construction, a watertight solid. Answer
  // natively so castShape() can wrap boolean/primitive results without
  // replaying the whole op-graph onto OCCT — the replay would erase the
  // point of a fast mesh-CSG preview kernel (and require an occt kernel to
  // even classify a shape). Non-manifold handles still classify via OCCT.
  const native = asManifoldShape(shape);
  if (native) return PROFILE_TYPES[native.node.op] ?? 'solid';
  if (shape && typeof shape === 'object' && '__manifoldSub' in shape && 'subType' in shape) {
    const type = shape.subType;
    if (type === 'edge' || type === 'face' || type === 'vertex') return type;
  }
  const { occt, brep } = brepOf(shape, 'shapeType');
  return occt.shapeType(brep);
}

interface SubShape {
  readonly __manifoldSub: true;
  readonly parent: OpNode;
  readonly subType: ShapeType;
  readonly index: number;
}

function isSubShape(shape: unknown): shape is SubShape {
  return typeof shape === 'object' && shape !== null && '__manifoldSub' in shape;
}

/** What two handles of the same shape share. Profiles share one placeholder, so their node counts. */
function identityOf(shape: KernelShape): object | undefined {
  if (isSubShape(shape)) return shape.parent;
  const ms = asManifoldShape(shape);
  return ms && (isProfileOp(ms.node.op) ? ms.node : ms.manifold);
}

function isSame(a: KernelShape, b: KernelShape): boolean {
  const identity = identityOf(a);
  if (!identity || identity !== identityOf(b)) return false;
  if (!isSubShape(a) || !isSubShape(b)) return isSubShape(a) === isSubShape(b);
  return a.subType === b.subType && a.index === b.index;
}

const SUB_TYPES: readonly ShapeType[] = ['face', 'edge', 'vertex'];
const identityNumbers = new WeakMap<object, number>();
let lastIdentityNumber = 0;

function hashCode(shape: KernelShape, upperBound: number): number {
  const identity = identityOf(shape);
  if (!identity) return 0;
  const number = identityNumbers.get(identity) ?? ++lastIdentityNumber;
  identityNumbers.set(identity, number);
  const part = isSubShape(shape)
    ? 1 + shape.index * SUB_TYPES.length + SUB_TYPES.indexOf(shape.subType)
    : 0;
  return ((number * 1_000_003 + part) % upperBound) + 1;
}

function isNull(shape: KernelShape): boolean {
  if (isSubShape(shape)) return false;
  const s = asManifoldShape(shape);
  if (!s) return true;
  // Only a genuinely absent solid is "null". An EMPTY-but-present manifold
  // (e.g. the result of cut(a, a) or a disjoint intersection) is a valid
  // zero-volume solid, matching OCCT — so measureVolume returns 0 instead of
  // throwing NULL_SHAPE_INPUT.
  return !unwrap(s);
}

function edgesWithoutOcct(wire: ManifoldShape): KernelShape[] {
  return sidesWithoutOcct(wire).map((curve, index) => ({
    ...wrap(unwrap(wire), makeNode('profileEdge', { pts: [curve.p1, curve.p2], curve }, [])),
    __manifoldSub: true,
    index,
    parent: wire.node,
    subType: 'edge' as const,
  }));
}

type MeshPartType = 'face' | 'edge' | 'vertex';

interface MeshPart extends SubShape {
  /** The parts of the same solid. */
  readonly siblings: (type: MeshPartType) => KernelShape[];
}

const partCache = new WeakMap<object, Map<MeshPartType, KernelShape[]>>();

function partsOfMesh(mesh: object, parent: OpNode, type: MeshPartType): KernelShape[] {
  const known = partCache.get(mesh) ?? new Map<MeshPartType, KernelShape[]>();
  partCache.set(mesh, known);
  const parts = known.get(type) ?? readParts(mesh, parent, type);
  known.set(type, parts);
  return parts;
}

function readParts(mesh: object, parent: OpNode, type: MeshPartType): KernelShape[] {
  const siblings: MeshPart['siblings'] = (other) => partsOfMesh(mesh, parent, other);
  const part = (index: number, min: Vec3, max: Vec3) => ({
    __manifoldSub: true as const,
    index,
    box: { min, max },
    parent,
    subType: type,
    siblings,
  });
  if (type === 'face')
    return extractFaces(mesh).map((f, i) => ({ ...f, ...part(i, f.min, f.max) }));
  if (type === 'edge')
    return extractEdges(mesh).map((e, i) => ({ ...e, ...part(i, e.min, e.max) }));
  return extractVertices(mesh).map((v, i) => ({ ...v, ...part(i, v.point, v.point) }));
}

/** The edges and vertices of one part of a solid. They are the same shapes as those of the solid. */
function partsOfPart(part: KernelShape, { subType, siblings }: MeshPart, type: ShapeType) {
  if (type === subType) return [part];
  const { faceId } = part as NativeFace;
  if (type === 'edge' && subType === 'face') {
    return siblings('edge').filter((edge: NativeEdge) => edge.faces.includes(faceId));
  }
  if (type !== 'vertex') return [];
  const { ends } = part as NativeEdge;
  return siblings('vertex').filter((vertex: NativeVertex) =>
    subType === 'face' ? vertex.faces.has(faceId) : ends.includes(vertex.meshVertex)
  );
}

/** The ends of an edge from its points, or the corners of a wire from its sides. */
function cornersOf({ pts, ...wire }: WireParams & { pts?: Vec3[] }): Vec3[] {
  const points = pts
    ? [...pts.slice(0, 1), ...pts.slice(-1)]
    : wireSides(wire).flatMap(([from, to], i) => (i === 0 ? [from, to] : [to]));
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last || points.length < 2) return points;
  const gap = Math.hypot(last[0] - first[0], last[1] - first[1], last[2] - first[2]);
  return gap <= SAME_POINT ? points.slice(0, -1) : points;
}

function vertexPart(point: Vec3, index: number, parent: OpNode): KernelShape {
  return {
    __nativeVertex: true,
    point,
    __manifoldSub: true,
    index,
    box: { min: point, max: point },
    parent,
    subType: 'vertex' as const,
  };
}

/** The vertices of `part`, with the index that each one has in the whole profile. */
function replayedVertices(part: KernelShape, profile: OpNode, occt: KernelAdapter): KernelShape[] {
  const hash = (vertex: KernelShape) => occt.hashCode(vertex, 2 ** 31 - 1);
  const own = occt.iterShapes(part, 'vertex');
  const all = occt.iterShapes(brepCache.get(profile) ?? part, 'vertex');
  try {
    const ownByHash = new Map<number, KernelShape[]>();
    for (const v of own) ownByHash.set(hash(v), [v, ...(ownByHash.get(hash(v)) ?? [])]);
    return all.flatMap((vertex, index) => {
      if (!ownByHash.get(hash(vertex))?.some((other) => occt.isSame(other, vertex))) return [];
      return [vertexPart(occt.vertexPosition(vertex), index, profile)];
    });
  } finally {
    for (const vertex of [...own, ...all]) occt.dispose(vertex);
  }
}

function cornersOfFace(face: ManifoldShape): Vec3[] {
  const { outline: known } = face.node.params as { outline?: unknown[] };
  if (!known?.length) return []; // A face of a solid, with new holes, does not know its outline.
  const section = profileCrossSection(face);
  const outlines = [section.outline, ...(section.holes ?? [])];
  return outlines.flatMap((outline) => placeRing({ ...section, outline }, section));
}

/** The vertices of an edge, a wire or a face that has no mesh. */
function verticesOfProfile(shape: ManifoldShape): KernelShape[] {
  const { node } = shape;
  if (node.op === 'profileEdge' || !resolveOcct()) {
    const corners = node.op === 'profileFace' ? cornersOfFace(shape) : cornersOf(node.params);
    return corners.map((point, index) => vertexPart(point, index, node));
  }
  if (!node.replayable) return [];
  const { occt, brep } = brepOf(shape, 'iterShapes');
  return replayedVertices(brep, node, occt);
}

function iterShapes(shape: KernelShape, type: ShapeType): KernelShape[] {
  const ownType = asManifoldShape(shape) && shapeType(shape);
  if (type === 'wire' && ownType !== 'wire') {
    return ownType === 'solid'
      ? iterShapes(shape, 'face').flatMap(wiresOfFace)
      : wiresOfFace(shape);
  }
  if (isSubShape(shape) && 'siblings' in shape) return partsOfPart(shape, shape as MeshPart, type);
  if (type === 'vertex' && isSubShape(shape) && 'occt' in shape) {
    return replayedVertices(shape.occt, shape.parent, occtOrThrow('iterShapes'));
  }
  const s = asManifoldShape(shape);
  if (!s) return [];
  if (type === ownType) return [shape];
  if (type !== 'edge' && type !== 'face' && type !== 'vertex') return [];
  // The mesh gives the faces, edges and corners of a solid without an OCCT replay of the op-graph.
  const solid = unwrap(s);
  if (solid && typeof solid.getMesh === 'function') {
    return partsOfMesh(meshWithFaces(solid), s.node, type);
  }
  if (type === 'vertex') return isProfileOp(s.node.op) ? verticesOfProfile(s) : [];
  // Faces/edges without a mesh fall back to the OCCT replay: expose each
  // sub-shape as a witness carrying its OCCT shape + bounding box.
  if (!s.node.replayable) return [];
  const occt = resolveOcct();
  if (!occt) return type === 'edge' ? edgesWithoutOcct(s) : [];
  const brep =
    brepCache.get(s.node) ??
    (() => {
      const b = replay(s.node, occt);
      brepCache.set(s.node, b);
      return b;
    })();
  // Witnesses carry the OCCT sub-shape directly (so geometry/topology queries
  // delegate straight to OCCT) plus the box + parent node for selection
  // re-identification on a later replay. This is what unblocks faceFinder.
  return occt.iterShapes(brep, type).map((sub, index) => ({
    __manifoldSub: true,
    index,
    box: occt.boundingBox(sub),
    occt: sub,
    parent: s.node,
    subType: type,
  }));
}

function edgeToFaceMap(shape: KernelShape): string {
  const { occt, brep } = brepOf(shape, 'edgeToFaceMap');
  return occt.edgeToFaceMap(brep);
}

function adjacentFaces(shape: KernelShape, face: KernelShape): KernelShape[] {
  const { occt, brep } = brepOf(shape, 'adjacentFaces');
  return occt.adjacentFaces(brep, face);
}

export function makeTopologyOps(_module: ManifoldModule): KernelTopologyOps {
  return {
    iterShapes,
    iterShapeList: (list, callback) => {
      occtOrThrow('iterShapeList').iterShapeList(list, callback);
    },
    shapeType,
    isSame,
    isEqual: isSame,
    downcast: (shape) => shape,
    // dispose() frees the native solid, so a copy must own a distinct one — an
    // identity result would free the source's solid when the copy is disposed.
    // The zero-translate node keeps the copy replayable while isolating its
    // brepCache entry (dispose frees the cached B-rep by node).
    copyShape: (shape) => {
      const s = asManifoldShape(shape);
      if (!s) return shape;
      // A profile has no Manifold value. translate() copies its node and keeps
      // the profile op, so the copy still classifies as a face, wire or edge.
      if (isProfileOp(s.node.op)) return translate(shape, 0, 0, 0);
      return wrap(
        cloneSolid(unwrap(s)),
        makeNode('translateShape', { x: 0, y: 0, z: 0 }, [s.node])
      );
    },
    hashCode,
    isNull,
    shapeOrientation: (_shape: KernelShape): ShapeOrientation => 'forward',
    edgeToFaceMap,
    sharedEdges: (faceA, faceB) => occtOrThrow('sharedEdges').sharedEdges(faceA, faceB),
    adjacentFaces,
    sew: () => {
      throw new UnsupportedKernelOperationError(
        'manifold: sew is unsupported on the mesh kernel; use a B-rep kernel'
      );
    },
  };
}
