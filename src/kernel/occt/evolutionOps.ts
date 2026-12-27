/**
 * Shape evolution tracking for OCCT operations.
 *
 * Provides the common logic for building ShapeEvolution records from
 * OCCT operation builders that expose Modified()/Generated()/IsDeleted().
 */

import type {
  KernelInstance,
  KernelShape,
  ShapeEvolution,
  OperationResult,
  BooleanDiagnostics,
  DiagnosticOperationResult,
} from '@/kernel/types.js';
import type {
  OcctEvolutionBuilder,
  OcctEvolutionData,
  OcctSimplifyBuilder,
  OcctTransform,
} from './wasmTypes/index.js';

/** Shared empty evolution object for operations with no face tracking.
 *  Avoids allocating new Map/Set instances on every transform. */
const EMPTY_EVOLUTION: ShapeEvolution = {
  modified: new Map<number, number[]>(),
  generated: new Map<number, number[]>(),
  deleted: new Set<number>(),
};

/**
 * Parse a packed [inputHash, count, out1, out2, ...] buffer into a Map.
 * Shared by modified and generated evolution parsing.
 */
function parsePackedMap(heap: Int32Array, ptr: number, size: number): Map<number, number[]> {
  const map = new Map<number, number[]>();
  if (size === 0) return map;

  const data = heap.slice(ptr / 4, ptr / 4 + size) as Int32Array;
  let i = 0;
  while (i + 1 < data.length) {
    const inputHash = data[i++] as number;
    const count = data[i++] as number;
    if (count < 0 || i + count > data.length) break;
    const outputs: number[] = [];
    for (let j = 0; j < count; j++) {
      outputs.push(data[i++] as number);
    }
    map.set(inputHash, outputs);
  }
  return map;
}

/**
 * Parse packed evolution data from C++ EvolutionExtractor into ShapeEvolution.
 *
 * Modified/Generated format: [inputHash, count, out1, out2, ..., nextInputHash, count, ...]
 * Deleted format: flat [hash1, hash2, ...]
 */
function parseEvolutionData(oc: KernelInstance, raw: OcctEvolutionData): ShapeEvolution {
  try {
    const modified = parsePackedMap(oc.HEAP32, raw.getModifiedPtr(), raw.getModifiedSize());
    const generated = parsePackedMap(oc.HEAP32, raw.getGeneratedPtr(), raw.getGeneratedSize());

    const deleted = new Set<number>();
    const deletedSize = raw.getDeletedSize();
    if (deletedSize > 0) {
      const ptr = raw.getDeletedPtr() / 4;
      const data = oc.HEAP32.slice(ptr, ptr + deletedSize) as Int32Array;
      for (let i = 0; i < data.length; i++) {
        deleted.add(data[i] as number);
      }
    }

    return { modified, generated, deleted };
  } finally {
    raw.delete();
  }
}

/**
 * Iterate an OCCT TopTools_ListOfShape, extracting hash codes.
 */
function iterListHashes(oc: KernelInstance, list: KernelShape, hashUpperBound: number): number[] {
  const result: number[] = [];
  if (list.Size() === 0) return result;

  if (oc.TopTools_ListIteratorOfListOfShape) {
    const iter = new oc.TopTools_ListIteratorOfListOfShape(list);
    while (iter.More()) {
      result.push(oc.shapeHashCode(iter.Value(), hashUpperBound));
      iter.Next();
    }
    iter.delete();
  } else {
    const copy = new oc.TopTools_ListOfShape_3(list);
    while (copy.Size() > 0) {
      result.push(oc.shapeHashCode(copy.First_1(), hashUpperBound));
      copy.RemoveFirst();
    }
    copy.delete();
  }
  return result;
}

/**
 * Build a ShapeEvolution by querying an OCCT operation's Modified/Generated/IsDeleted
 * methods for a set of input faces identified by their hash codes.
 *
 * @param oc - OCCT instance
 * @param op - The OCCT operation builder (BRepBuilderAPI_Transform, BRepAlgoAPI_Fuse, etc.)
 * @param shape - The original shape (to extract faces via TopExp_Explorer)
 * @param inputFaceHashes - Hash codes of input faces to track
 * @param hashUpperBound - Upper bound for hash code computation
 */
export function buildEvolution(
  oc: KernelInstance,
  op: OcctEvolutionBuilder,
  shapes: KernelShape | KernelShape[],
  inputFaceHashes: number[],
  hashUpperBound: number
): ShapeEvolution {
  if (inputFaceHashes.length === 0) {
    return EMPTY_EVOLUTION;
  }

  const shapeArray = Array.isArray(shapes) ? shapes : [shapes];

  // Try C++ bulk extraction — single WASM call for all faces
  if (oc.EvolutionExtractor) {
    let inputShape: KernelShape;
    let compBuilder: KernelShape | undefined;
    let compound: KernelShape | undefined;
    if (shapeArray.length === 1) {
      inputShape = shapeArray[0];
    } else {
      compBuilder = new oc.TopoDS_Builder();
      compound = new oc.TopoDS_Compound();
      compBuilder.MakeCompound(compound);
      for (const s of shapeArray) {
        compBuilder.Add(compound, s);
      }
      inputShape = compound;
    }

    // Narrow catch to only the extract() call — embind may not handle all builder types
    let raw: OcctEvolutionData | undefined;
    try {
      raw = oc.EvolutionExtractor.extract(op, inputShape, hashUpperBound);
    } catch {
      // Fall through to JS path if embind can't upcast this builder type
    } finally {
      compBuilder?.delete();
      compound?.delete();
    }

    // If extract() succeeded, parse results (let errors propagate — they indicate real bugs)
    if (raw !== undefined) {
      return parseEvolutionData(oc, raw);
    }
  }

  // JS fallback path
  const modified = new Map<number, number[]>();
  const generated = new Map<number, number[]>();
  const deleted = new Set<number>();

  const inputHashSet = new Set(inputFaceHashes);
  const facesById = new Map<number, KernelShape>();

  for (const shape of shapeArray) {
    const faceExplorer = new oc.TopExp_Explorer_2(
      shape,
      oc.TopAbs_ShapeEnum.TopAbs_FACE,
      oc.TopAbs_ShapeEnum.TopAbs_SHAPE
    );
    while (faceExplorer.More()) {
      const face = faceExplorer.Current();
      const hash = oc.shapeHashCode(face, hashUpperBound);
      if (inputHashSet.has(hash)) {
        facesById.set(hash, face);
      }
      faceExplorer.Next();
    }
    faceExplorer.delete();
  }

  // Query Modified/Generated/IsDeleted for each tracked face
  for (const [hash, face] of facesById) {
    if (op.IsDeleted?.(face)) {
      deleted.add(hash);
      continue;
    }

    const modList = op.Modified(face);
    if (modList.Size() > 0) {
      modified.set(hash, iterListHashes(oc, modList, hashUpperBound));
    }

    const genList = op.Generated(face);
    if (genList.Size() > 0) {
      generated.set(hash, iterListHashes(oc, genList, hashUpperBound));
    }
  }

  return { modified, generated, deleted };
}

/** Add the evolution to a result, and free the result when that fails. */
function withEvolution(shape: KernelShape, evolution: () => ShapeEvolution): OperationResult {
  try {
    return { shape, evolution: evolution() };
  } catch (e) {
    shape.delete();
    throw e;
  }
}

/**
 * Wrap a transform operation with shape evolution tracking.
 */
export function transformWithEvolution(
  oc: KernelInstance,
  shape: KernelShape,
  trsf: OcctTransform,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  const transformer = new oc.BRepBuilderAPI_Transform_2(shape, trsf, true, false);
  try {
    return withEvolution(transformer.Shape(), () =>
      inputFaceHashes.length === 0
        ? EMPTY_EVOLUTION
        : buildEvolution(oc, transformer, shape, inputFaceHashes, hashUpperBound)
    );
  } finally {
    transformer.delete();
  }
}

/**
 * Wrap a boolean operation with shape evolution tracking.
 */
export function booleanWithEvolution(
  oc: KernelInstance,
  boolOp: OcctSimplifyBuilder & OcctEvolutionBuilder,
  inputShapes: KernelShape | KernelShape[],
  inputFaceHashes: number[],
  hashUpperBound: number,
  simplify: boolean,
  diagnostics?: BooleanDiagnostics
): DiagnosticOperationResult {
  if (simplify && !diagnostics?.hasErrors) boolOp.SimplifyResult(true, true, 1e-3);
  return {
    ...withEvolution(boolOp.Shape(), () =>
      buildEvolution(oc, boolOp, inputShapes, inputFaceHashes, hashUpperBound)
    ),
    diagnostics: diagnostics ?? { hasErrors: false, hasWarnings: false, messages: [] },
  };
}

/**
 * Wrap a modifier operation (fillet, chamfer, shell, thicken, offset)
 * with shape evolution tracking.
 */
export function modifierWithEvolution(
  oc: KernelInstance,
  builder: OcctEvolutionBuilder,
  inputShape: KernelShape,
  inputFaceHashes: number[],
  hashUpperBound: number
): OperationResult {
  return withEvolution(builder.Shape(), () =>
    buildEvolution(oc, builder, inputShape, inputFaceHashes, hashUpperBound)
  );
}
