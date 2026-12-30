import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { KernelTopologyOps } from '@/kernel/interfaces/topologyOps.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import type { KernelShape, ShapeOrientation, ShapeType } from '@/kernel/types.js';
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
import { makeNode } from './opGraph.js';
import { sidesWithoutOcct } from './curveDesc.js';
import { meshWithFaces } from './coplanarFaces.js';
import { replay } from './replay.js';
import { extractFaces } from './nativeFaces.js';
import { extractEdges, extractVertices } from './nativeEdges.js';
import { translate } from './transformOps.js';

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
  readonly parent: object;
  readonly subType: ShapeType;
  readonly index: number;
}

function isSubShape(shape: unknown): shape is SubShape {
  return typeof shape === 'object' && shape !== null && '__manifoldSub' in shape;
}

function isSame(a: KernelShape, b: KernelShape): boolean {
  if (isSubShape(a) && isSubShape(b)) {
    return a.parent === b.parent && a.subType === b.subType && a.index === b.index;
  }
  const sa = asManifoldShape(a);
  const sb = asManifoldShape(b);
  if (!sa || !sb) return false;
  return sa.manifold === sb.manifold;
}

function hashCode(shape: KernelShape, upperBound: number): number {
  const ms = asManifoldShape(shape);
  if (!ms || isSubShape(shape)) return 0;
  // No per-node cache: occt.hashCode depends on upperBound (a node-keyed cache
  // returns a stale out-of-range value when the bound changes). The expensive
  // replay is already memoized in brepCache via brepOf.
  const { occt, brep } = brepOf(shape, 'hashCode');
  return occt.hashCode(brep, upperBound);
}

function isNull(shape: KernelShape): boolean {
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
    ...wrap(
      unwrap(wire),
      makeNode('profileEdge', { pts: [curve.p1, curve.p2], curve, wireSide: true }, [])
    ),
    __manifoldSub: true,
    index,
    parent: wire.node,
    subType: 'edge' as const,
  }));
}

function iterShapes(shape: KernelShape, type: ShapeType): KernelShape[] {
  const s = asManifoldShape(shape);
  if (!s) return [];
  if (type === 'solid') return [shape];
  // Native B-rep vertices: mesh corners where ≥3 faces meet, no OCCT replay.
  if (type === 'vertex') {
    const solid = unwrap(s);
    if (solid && typeof solid.getMesh === 'function') {
      return extractVertices(meshWithFaces(solid)).map((v, index) => ({
        ...v,
        __manifoldSub: true,
        index,
        box: { min: v.point, max: v.point },
        parent: s.node,
        subType: 'vertex' as const,
      }));
    }
    return [];
  }
  if (type !== 'edge' && type !== 'face') return [];
  // Native fast path for faces: group the manifold mesh by faceID — real planar
  // faces with normal/center/area/provenance, NO OCCT replay. This is the
  // faceFinder unlock (shell/scoops) that previously forced a full op-graph
  // rebuild onto OCCT per query.
  if (type === 'face') {
    const solid = unwrap(s);
    if (solid && typeof solid.getMesh === 'function') {
      return extractFaces(meshWithFaces(solid)).map((f, index) => ({
        ...f,
        __manifoldSub: true,
        index,
        box: { min: f.min, max: f.max },
        parent: s.node,
        subType: 'face' as const,
      }));
    }
  }
  // Native fast path for edges: face-pair boundaries from the mesh — real edges
  // with tangent/length/provenance, NO OCCT replay (edgeFinder for lip fillets).
  if (type === 'edge') {
    const solid = unwrap(s);
    if (solid && typeof solid.getMesh === 'function') {
      return extractEdges(meshWithFaces(solid)).map((e, index) => ({
        ...e,
        __manifoldSub: true,
        index,
        box: { min: e.min, max: e.max },
        parent: s.node,
        subType: 'edge' as const,
      }));
    }
  }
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
