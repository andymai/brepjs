/**
 * Operations with shape evolution history tracking.
 *
 * Each function performs an OCCT operation and returns an OperationResult
 * containing both the result shape and a ShapeEvolution record mapping
 * input face hashes to output face hashes.
 */

import type {
  KernelInstance,
  KernelShape,
  BooleanOptions,
  OperationResult,
  BooleanDiagnostics,
  DiagnosticOperationResult,
} from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import type { OcctSimplifyBuilder } from './wasmTypes/index.js';
import {
  transformWithEvolution,
  modifierWithEvolution,
  booleanWithEvolution,
} from './evolutionOps.js';
import { applyGlue, applyBooleanDefaults, newTwoOperandBoolean } from './booleanOps.js';

interface Deletable {
  delete(): void;
}

/** Run `fn` and delete each object that it passes to `own`, last first, also when `fn` throws. */
function withOwned<R>(fn: (own: <T extends Deletable>(object: T) => T) => R): R {
  const owned: Deletable[] = [];
  try {
    return fn((object) => {
      owned.push(object);
      return object;
    });
  } finally {
    for (const object of owned.reverse()) object.delete();
  }
}

// ---------------------------------------------------------------------------
// Transform with history
// ---------------------------------------------------------------------------

export function translateWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  x: number,
  y: number,
  z: number,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const trsf = own(new oc.gp_Trsf_1());
    trsf.SetTranslation_1(own(new oc.gp_Vec_4(x, y, z)));
    return transformWithEvolution(oc, shape, trsf, inputFaceHashes, hashUpperBound);
  });
}

export function rotateWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  angle: number,
  inputFaceHashes: number[],
  hashUpperBound: number,
  axis: readonly [number, number, number] = [0, 0, 1],
  center: readonly [number, number, number] = [0, 0, 0]
): OperationResult {
  return withOwned((own) => {
    const trsf = own(new oc.gp_Trsf_1());
    const pnt = own(new oc.gp_Pnt_3(center[0], center[1], center[2]));
    const dir = own(new oc.gp_Dir_5(axis[0], axis[1], axis[2]));
    trsf.SetRotation_1(own(new oc.gp_Ax1_2(pnt, dir)), angle);
    return transformWithEvolution(oc, shape, trsf, inputFaceHashes, hashUpperBound);
  });
}

export function mirrorWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  origin: readonly [number, number, number],
  normal: readonly [number, number, number],
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const trsf = own(new oc.gp_Trsf_1());
    const pnt = own(new oc.gp_Pnt_3(origin[0], origin[1], origin[2]));
    const dir = own(new oc.gp_Dir_5(normal[0], normal[1], normal[2]));
    trsf.SetMirror_3(own(new oc.gp_Ax2_4(pnt, dir)));
    return transformWithEvolution(oc, shape, trsf, inputFaceHashes, hashUpperBound);
  });
}

export function scaleWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  center: readonly [number, number, number],
  factor: number,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const trsf = own(new oc.gp_Trsf_1());
    trsf.SetScale(own(new oc.gp_Pnt_3(center[0], center[1], center[2])), factor);
    return transformWithEvolution(oc, shape, trsf, inputFaceHashes, hashUpperBound);
  });
}

export function generalTransformWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  linear: readonly [number, number, number, number, number, number, number, number, number],
  translation: readonly [number, number, number],
  _isOrthogonal: boolean,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const trsf = own(new oc.gp_Trsf_1());
    trsf.SetValues(
      linear[0],
      linear[1],
      linear[2],
      translation[0],
      linear[3],
      linear[4],
      linear[5],
      translation[1],
      linear[6],
      linear[7],
      linear[8],
      translation[2]
    );
    return transformWithEvolution(oc, shape, trsf, inputFaceHashes, hashUpperBound);
  });
}

// ---------------------------------------------------------------------------
// Diagnostics extraction
// ---------------------------------------------------------------------------

function extractDiagnostics(op: OcctSimplifyBuilder): BooleanDiagnostics {
  const hasErrors = op.HasErrors();
  const hasWarnings = op.HasWarnings();
  const messages: string[] = [];
  return { hasErrors, hasWarnings, messages };
}

// ---------------------------------------------------------------------------
// Boolean with history
// ---------------------------------------------------------------------------

function twoOperandBooleanWithHistory(
  oc: KernelInstance,
  kind: 'Fuse' | 'Cut' | 'Common',
  shape: KernelShape,
  tool: KernelShape,
  inputFaceHashes: number[],
  hashUpperBound: number,
  options: BooleanOptions
): DiagnosticOperationResult {
  return withOwned((own) => {
    const op = own(newTwoOperandBoolean(oc, kind, shape, tool));
    applyGlue(oc, op, options.optimisation);
    applyBooleanDefaults(op, options.fuzzyValue);
    op.Build(own(new oc.Message_ProgressRange_1()));
    const diagnostics = extractDiagnostics(op as OcctSimplifyBuilder);
    return booleanWithEvolution(
      oc,
      op,
      [shape, tool],
      inputFaceHashes,
      hashUpperBound,
      options.simplify ?? false,
      diagnostics
    );
  });
}

export function fuseWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  tool: KernelShape,
  inputFaceHashes: number[],
  hashUpperBound: number,
  options: BooleanOptions = {}
): DiagnosticOperationResult {
  return twoOperandBooleanWithHistory(
    oc,
    'Fuse',
    shape,
    tool,
    inputFaceHashes,
    hashUpperBound,
    options
  );
}

export function cutWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  tool: KernelShape,
  inputFaceHashes: number[],
  hashUpperBound: number,
  options: BooleanOptions = {}
): DiagnosticOperationResult {
  return twoOperandBooleanWithHistory(
    oc,
    'Cut',
    shape,
    tool,
    inputFaceHashes,
    hashUpperBound,
    options
  );
}

export function intersectWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  tool: KernelShape,
  inputFaceHashes: number[],
  hashUpperBound: number,
  options: BooleanOptions = {}
): DiagnosticOperationResult {
  return twoOperandBooleanWithHistory(
    oc,
    'Common',
    shape,
    tool,
    inputFaceHashes,
    hashUpperBound,
    options
  );
}

// ---------------------------------------------------------------------------
// Modifier with history
// ---------------------------------------------------------------------------

export function filletWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  edges: KernelShape[],
  radius: number | [number, number] | ((edge: KernelShape) => number | [number, number]),
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const builder = own(
      new oc.BRepFilletAPI_MakeFillet(shape, oc.ChFi3d_FilletShape.ChFi3d_Rational)
    );
    for (const edge of edges) {
      const r = typeof radius === 'function' ? radius(edge) : radius;
      if (Array.isArray(r)) {
        builder.Add_3(r[0], r[1], oc.TopoDS_Cast.Edge(edge));
      } else {
        builder.Add_2(r, oc.TopoDS_Cast.Edge(edge));
      }
    }
    builder.Build(own(new oc.Message_ProgressRange_1()));
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

/** The face that each edge of `shape` bounds, keyed by edge hash; the last of two wins. */
function mapEdgesToFaces(
  oc: KernelInstance,
  shape: KernelShape,
  hashUpperBound: number
): Map<number, KernelShape> {
  const edgeFaceMap = new Map<number, KernelShape>();
  withOwned((own) => {
    const faceExplorer = own(
      new oc.TopExp_Explorer_2(
        shape,
        oc.TopAbs_ShapeEnum.TopAbs_FACE,
        oc.TopAbs_ShapeEnum.TopAbs_SHAPE
      )
    );
    for (; faceExplorer.More(); faceExplorer.Next()) {
      const face = oc.TopoDS_Cast.Face(faceExplorer.Current());
      withOwned((ownEdge) => {
        const edgeExplorer = ownEdge(
          new oc.TopExp_Explorer_2(
            face,
            oc.TopAbs_ShapeEnum.TopAbs_EDGE,
            oc.TopAbs_ShapeEnum.TopAbs_SHAPE
          )
        );
        for (; edgeExplorer.More(); edgeExplorer.Next()) {
          edgeFaceMap.set(oc.shapeHashCode(edgeExplorer.Current(), hashUpperBound), face);
        }
      });
    }
  });
  return edgeFaceMap;
}

export function chamferWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  edges: KernelShape[],
  distance: number | [number, number] | ((edge: KernelShape) => number | [number, number]),
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  const edgeFaceMap = mapEdgesToFaces(oc, shape, hashUpperBound);
  return withOwned((own) => {
    const builder = own(new oc.BRepFilletAPI_MakeChamfer(shape));
    for (const edge of edges) {
      const d = typeof distance === 'function' ? distance(edge) : distance;
      const adjacentFace = edgeFaceMap.get(oc.shapeHashCode(edge, hashUpperBound));
      if (Array.isArray(d) && adjacentFace) {
        builder.Add_3(d[0], d[1], oc.TopoDS_Cast.Edge(edge), adjacentFace);
      } else {
        const dist = Array.isArray(d) ? d[0] : d;
        builder.Add_2(dist, oc.TopoDS_Cast.Edge(edge));
      }
    }
    builder.Build(own(new oc.Message_ProgressRange_1()));
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

export function shellWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  faces: KernelShape[],
  thickness: number,
  inputFaceHashes: number[],
  hashUpperBound: number,
  tolerance = 1e-3
): OperationResult {
  return withOwned((own) => {
    const builder = own(new oc.BRepOffsetAPI_MakeThickSolid());
    const faceList = own(new oc.TopTools_ListOfShape_1());
    for (const face of faces) faceList.Append_1(face);
    builder.MakeThickSolidByJoin(
      shape,
      faceList,
      -thickness,
      tolerance,
      oc.BRepOffset_Mode.BRepOffset_Skin,
      false,
      false,
      oc.GeomAbs_JoinType.GeomAbs_Arc,
      false,
      own(new oc.Message_ProgressRange_1())
    );
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

export function thickenWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  thickness: number,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withOwned((own) => {
    const builder = own(new oc.BRepOffsetAPI_MakeThickSolid());
    builder.MakeThickSolidBySimple(shape, thickness);
    builder.Build(own(new oc.Message_ProgressRange_1()));
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

export function offsetWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  distance: number,
  inputFaceHashes: number[],
  hashUpperBound: number,
  tolerance = 1e-6
): OperationResult {
  return withOwned((own) => {
    const builder = own(new oc.BRepOffsetAPI_MakeOffsetShape());
    builder.PerformByJoin(
      shape,
      distance,
      tolerance,
      oc.BRepOffset_Mode.BRepOffset_Skin,
      false,
      false,
      oc.GeomAbs_JoinType.GeomAbs_Arc,
      false,
      own(new oc.Message_ProgressRange_1())
    );
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

// ---------------------------------------------------------------------------
// Draft with history
// ---------------------------------------------------------------------------

export function draftWithHistory(
  oc: KernelInstance,
  shape: KernelShape,
  faces: KernelShape[],
  pullDirection: [number, number, number],
  neutralPlane: [number, number, number],
  angleDeg: number | ((face: KernelShape) => number),
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  if (!oc.BRepOffsetAPI_DraftAngle) {
    throw new Error(
      'BRepOffsetAPI_DraftAngle not available in this WASM build. ' +
        'Rebuild brepjs-opencascade with the updated build config.'
    );
  }

  const [px, py, pz] = pullDirection;
  const [ox, oy, oz] = neutralPlane;

  return withOwned((own) => {
    const dir = own(new oc.gp_Dir_5(px, py, pz));
    const pln = own(new oc.gp_Pln_3(own(new oc.gp_Pnt_3(ox, oy, oz)), dir));
    const builder = own(new oc.BRepOffsetAPI_DraftAngle_2(shape));
    for (const face of faces) {
      const angle = typeof angleDeg === 'function' ? angleDeg(face) : angleDeg;
      const angleRad = (angle * Math.PI) / 180;
      builder.Add(oc.TopoDS_Cast.Face(face), dir, angleRad, pln, true);
    }
    builder.Build(own(new oc.Message_ProgressRange_1()));
    return modifierWithEvolution(oc, builder, shape, inputFaceHashes, hashUpperBound);
  });
}

/** Co-located factory: returns the history-tracking slice of {@link KernelAdapter} bound to `oc`. */
// brepjs-patterns-disable: max-function-lines
export function makeHistoryOps(oc: KernelInstance) {
  return {
    translateWithHistory: (shape, x, y, z, inputFaceHashes, hashUpperBound) =>
      translateWithHistory(oc, shape, x, y, z, inputFaceHashes, hashUpperBound),
    rotateWithHistory: (shape, angle, inputFaceHashes, hashUpperBound, axis, center) =>
      rotateWithHistory(oc, shape, angle, inputFaceHashes, hashUpperBound, axis, center),
    mirrorWithHistory: (shape, origin, normal, inputFaceHashes, hashUpperBound) =>
      mirrorWithHistory(oc, shape, origin, normal, inputFaceHashes, hashUpperBound),
    scaleWithHistory: (shape, center, factor, inputFaceHashes, hashUpperBound) =>
      scaleWithHistory(oc, shape, center, factor, inputFaceHashes, hashUpperBound),
    generalTransformWithHistory: (
      shape,
      linear,
      translation,
      isOrthogonal,
      inputFaceHashes,
      hashUpperBound
    ) =>
      generalTransformWithHistory(
        oc,
        shape,
        linear,
        translation,
        isOrthogonal,
        inputFaceHashes,
        hashUpperBound
      ),
    fuseWithHistory: (shape, tool, inputFaceHashes, hashUpperBound, options) =>
      fuseWithHistory(oc, shape, tool, inputFaceHashes, hashUpperBound, options),
    cutWithHistory: (shape, tool, inputFaceHashes, hashUpperBound, options) =>
      cutWithHistory(oc, shape, tool, inputFaceHashes, hashUpperBound, options),
    intersectWithHistory: (shape, tool, inputFaceHashes, hashUpperBound, options) =>
      intersectWithHistory(oc, shape, tool, inputFaceHashes, hashUpperBound, options),
    filletWithHistory: (shape, edges, radius, inputFaceHashes, hashUpperBound) =>
      filletWithHistory(oc, shape, edges, radius, inputFaceHashes, hashUpperBound),
    chamferWithHistory: (shape, edges, distance, inputFaceHashes, hashUpperBound) =>
      chamferWithHistory(oc, shape, edges, distance, inputFaceHashes, hashUpperBound),
    shellWithHistory: (shape, faces, thickness, inputFaceHashes, hashUpperBound, tolerance) =>
      shellWithHistory(oc, shape, faces, thickness, inputFaceHashes, hashUpperBound, tolerance),
    thickenWithHistory: (shape, thickness, inputFaceHashes, hashUpperBound) =>
      thickenWithHistory(oc, shape, thickness, inputFaceHashes, hashUpperBound),
    offsetWithHistory: (shape, distance, inputFaceHashes, hashUpperBound, tolerance) =>
      offsetWithHistory(oc, shape, distance, inputFaceHashes, hashUpperBound, tolerance),
    draftWithHistory: (
      shape,
      faces,
      pullDirection,
      neutralPlane,
      angleDeg,
      inputFaceHashes,
      hashUpperBound
    ) =>
      draftWithHistory(
        oc,
        shape,
        faces,
        pullDirection,
        neutralPlane,
        angleDeg,
        inputFaceHashes,
        hashUpperBound
      ),
  } satisfies Pick<
    KernelAdapter,
    | 'translateWithHistory'
    | 'rotateWithHistory'
    | 'mirrorWithHistory'
    | 'scaleWithHistory'
    | 'generalTransformWithHistory'
    | 'fuseWithHistory'
    | 'cutWithHistory'
    | 'intersectWithHistory'
    | 'filletWithHistory'
    | 'chamferWithHistory'
    | 'shellWithHistory'
    | 'thickenWithHistory'
    | 'offsetWithHistory'
    | 'draftWithHistory'
  >;
}
