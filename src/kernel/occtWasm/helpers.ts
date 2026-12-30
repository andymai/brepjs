/**
 * Shared helpers for the occt-wasm adapter — handle wrapping, kernel result
 * unwrapping, and Embind vector marshalling.
 *
 * Extracted from occtWasmAdapter.ts to enable decomposing the adapter into
 * per-section files (booleanOps, sweepOps, etc.). Each section imports the
 * helpers it needs without depending on the adapter class.
 *
 * @module
 */

import type { KernelShape, ShapeEvolution, ShapeType } from '@/kernel/types.js';
import { FaultyEdgesError } from '@/kernel/faultyEdges.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type {
  EmEvolutionData,
  OcctWasmHandle,
  OcctWasmModule,
  OcctKernelWasm,
  EmVectorUint32,
  EmVectorInt,
  EmVectorDouble,
} from './occtWasmTypes.js';

export const noop = (): void => {};

/** Build an opaque kernel handle for an arena-allocated WASM shape. */
export function handle(type: ShapeType, id: number): OcctWasmHandle {
  return {
    __occtWasm: true,
    type,
    id,
    delete: noop,
    HashCode(upperBound: number) {
      return id % upperBound;
    },
    IsNull() {
      return false;
    },
  };
}

export function isOcctWasmHandle(shape: unknown): shape is OcctWasmHandle {
  return typeof shape === 'object' && shape !== null && (shape as OcctWasmHandle).__occtWasm;
}

/** Extract the u32 id from a handle. */
export function unwrap(shape: KernelShape): number {
  if (isOcctWasmHandle(shape)) return shape.id;
  if (typeof shape === 'number') return shape;
  throw new Error('occt-wasm: expected an OcctWasmHandle or number, got ' + typeof shape);
}

const FAULTY_EDGES_SUFFIX = /\[faulty edges: (\d+(?:,\d+)*)\]/;

/**
 * Run a raw fillet/chamfer call, turning the facade's ` [faulty edges: 3,7]`
 * message suffix (arena ids, occt-wasm 5.8+) into indexes into `edges`.
 */
export function reportingFaultyEdges<T>(edges: readonly KernelShape[], run: () => T): T {
  try {
    return run();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const ids = FAULTY_EDGES_SUFFIX.exec(message)?.[1]?.split(',').map(Number);
    if (!ids) throw e;
    const indexes = edges.flatMap((edge, i) => (ids.includes(unwrap(edge)) ? [i] : []));
    throw new FaultyEdgesError(message, indexes, { cause: e });
  }
}

/** Map a WASM shape type string to our ShapeType enum. */
export function mapShapeType(wasmType: string): ShapeType {
  const lower = wasmType.toLowerCase();
  switch (lower) {
    case 'vertex':
      return 'vertex';
    case 'edge':
      return 'edge';
    case 'wire':
      return 'wire';
    case 'face':
      return 'face';
    case 'shell':
      return 'shell';
    case 'solid':
      return 'solid';
    case 'compsolid':
      return 'compsolid';
    case 'compound':
      return 'compound';
    default:
      return 'compound';
  }
}

/** Wrap a WASM u32 result as a typed handle, querying the kernel for type. */
export function wrapResult(kernel: OcctKernelWasm, id: number): OcctWasmHandle {
  const type = mapShapeType(kernel.getShapeType(id));
  return handle(type, id);
}

// ─── Embind vector helpers ───────────────────────────────────────────────────
// Embind vectors must be created, populated, and explicitly released via
// `.delete()`. Callers wrap the lifecycle in try/finally.

export function makeVecU32(Module: OcctWasmModule, values: number[]): EmVectorUint32 {
  const vec = new Module.VectorUint32();
  for (const v of values) vec.push_back(v);
  return vec;
}

export function makeVecInt(Module: OcctWasmModule, values: number[]): EmVectorInt {
  const vec = new Module.VectorInt();
  for (const v of values) vec.push_back(v);
  return vec;
}

export function makeVecDouble(Module: OcctWasmModule, values: number[]): EmVectorDouble {
  const vec = new Module.VectorDouble();
  for (const v of values) vec.push_back(v);
  return vec;
}

export function readVecInt(vec: EmVectorInt): number[] {
  const result: number[] = [];
  const n = vec.size();
  for (let i = 0; i < n; i++) result.push(vec.get(i));
  return result;
}

/**
 * 4x4 matrix multiplication in row-major order. Used by composeTransform
 * and any other transform-stack composition.
 */
export function multiplyMatrices4x4(a: number[], b: number[]): number[] {
  const result = new Array(16).fill(0) as number[];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 4; k++) {
        result[i * 4 + j] =
          (result[i * 4 + j] as number) + (a[i * 4 + k] as number) * (b[k * 4 + j] as number);
      }
    }
  }
  return result;
}

/** A fillet's start and end radius, or a chamfer's two setbacks. A number is both. */
type EdgeValue = number | [number, number];

export type EdgeValueSpec = EdgeValue | ((edge: KernelShape) => EdgeValue);

/** Per-edge values as parallel arrays, one entry per edge. */
interface EdgeValues {
  readonly first: number[];
  readonly second: number[];
}

function resolveEdgeValues(edges: readonly KernelShape[], value: EdgeValueSpec): EdgeValues {
  const first: number[] = [];
  const second: number[] = [];
  for (const edge of edges) {
    const v = typeof value === 'function' ? value(edge) : value;
    first.push(typeof v === 'number' ? v : v[0]);
    second.push(typeof v === 'number' ? v : v[1]);
  }
  return { first, second };
}

/**
 * occt-wasm's fillet entry points take only positive radii, though its
 * single-edge filletVariable builds a fillet that runs out to a radius of 0.
 */
export function refuseVanishingFilletRadius({ first, second }: EdgeValues): void {
  if (first.includes(0) || second.includes(0)) {
    throw new UnsupportedKernelOperationError(
      'occt-wasm: a fillet radius that runs to 0 is built only by variableFillet'
    );
  }
}

/** The value every edge takes on both sides, or `undefined` when they differ. */
function uniformEdgeValue({ first, second }: EdgeValues): number | undefined {
  const [value] = first;
  if (value === undefined) return undefined;
  return first.every((v) => v === value) && second.every((v) => v === value) ? value : undefined;
}

/**
 * Run a fillet or chamfer over `edges`, naming the edges it fails on. Edges
 * that all take one value go to `uniform`, the single-value entry point every
 * occt-wasm build has; otherwise `perEdge` gets each edge's pair as `first`
 * and `second`. `check` sees the resolved values first and throws to refuse them.
 */
export function runEdgeTreatment<T>(
  Module: OcctWasmModule,
  edges: KernelShape[],
  value: EdgeValueSpec,
  uniform: (edgeVec: EmVectorUint32, value: number) => T,
  perEdge: (edgeVec: EmVectorUint32, first: EmVectorDouble, second: EmVectorDouble) => T,
  check?: (values: EdgeValues) => void
): T {
  const values = resolveEdgeValues(edges, value);
  check?.(values);
  const shared = uniformEdgeValue(values);
  const edgeVec = makeVecU32(Module, edges.map(unwrap));
  try {
    if (shared !== undefined) return reportingFaultyEdges(edges, () => uniform(edgeVec, shared));
    const first = makeVecDouble(Module, values.first);
    const second = makeVecDouble(Module, values.second);
    try {
      return reportingFaultyEdges(edges, () => perEdge(edgeVec, first, second));
    } finally {
      first.delete();
      second.delete();
    }
  } finally {
    edgeVec.delete();
  }
}

/**
 * A per-edge chamfer's `referenceFaceIds`: empty when no edge names its
 * reference face, else one id per edge, 0 where the facade picks the face.
 */
export function referenceFaceIds(faces: ReadonlyArray<KernelShape | undefined>): number[] {
  if (faces.every((face) => face === undefined)) return [];
  return faces.map((face) => (face === undefined ? 0 : unwrap(face)));
}

/** Each face's draft angle, in radians. */
export function draftAnglesRad(
  faces: readonly KernelShape[],
  angleDeg: number | ((face: KernelShape) => number)
): number[] {
  return faces.map(
    (face) => ((typeof angleDeg === 'function' ? angleDeg(face) : angleDeg) * Math.PI) / 180
  );
}

export function needsOcctWasm526(what: string): UnsupportedKernelOperationError {
  return new UnsupportedKernelOperationError(`occt-wasm: ${what} requires occt-wasm >= 5.26.0`);
}

export function needsOcctWasm527(what: string): UnsupportedKernelOperationError {
  return new UnsupportedKernelOperationError(`occt-wasm: ${what} requires occt-wasm >= 5.27.0`);
}

/** The peer range still admits older builds, which lack the per-edge and unit entry points. */
export function needsOcctWasm59(what: string): UnsupportedKernelOperationError {
  return new UnsupportedKernelOperationError(`occt-wasm: ${what} requires occt-wasm >= 5.9.0`);
}

export function needsOcctWasm510(what: string): UnsupportedKernelOperationError {
  return new UnsupportedKernelOperationError(`occt-wasm: ${what} requires occt-wasm >= 5.10.0`);
}

export function needsOcctWasm511(what: string): UnsupportedKernelOperationError {
  return new UnsupportedKernelOperationError(`occt-wasm: ${what} requires occt-wasm >= 5.11.0`);
}

/**
 * Rotate a shape from the kernel's default Z-axis to an arbitrary direction.
 * Used by primitives whose creation API only takes a Z-aligned form.
 */
export function rotateZToDirection(
  k: OcctKernelWasm,
  shapeId: number,
  dir: [number, number, number]
): number {
  const [dx, dy, dz] = dir;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-10) return shapeId;
  const nx = dx / len,
    ny = dy / len,
    nz = dz / len;
  if (Math.abs(nz - 1) < 1e-10) return shapeId;
  if (Math.abs(nz + 1) < 1e-10) return k.rotate(shapeId, 0, 0, 0, 1, 0, 0, Math.PI);
  const ax = -ny,
    ay = nx;
  const axLen = Math.sqrt(ax * ax + ay * ay);
  if (axLen < 1e-10) return shapeId;
  const angle = Math.acos(Math.max(-1, Math.min(1, nz)));
  return k.rotate(shapeId, 0, 0, 0, ax / axLen, ay / axLen, 0, angle);
}

/** Read an evolution result into a shape id and maps, releasing the Embind object. */
export function parseEvolution(evo: EmEvolutionData): { id: number; evolution: ShapeEvolution } {
  try {
    const modifiedRaw = readVecInt(evo.modified);
    const generatedRaw = readVecInt(evo.generated);
    const deletedRaw = readVecInt(evo.deleted);

    const parseMap = (raw: number[]): Map<number, number[]> => {
      const map = new Map<number, number[]>();
      let i = 0;
      while (i + 1 < raw.length) {
        const inputHash = raw[i] ?? 0;
        const count = raw[i + 1] ?? 0;
        i += 2;
        const outputs: number[] = [];
        for (let j = 0; j < count && i < raw.length; j++, i++) {
          outputs.push(raw[i] ?? 0);
        }
        map.set(inputHash, outputs);
      }
      return map;
    };

    return {
      id: evo.resultId,
      evolution: {
        modified: parseMap(modifiedRaw),
        generated: parseMap(generatedRaw),
        deleted: new Set<number>(deletedRaw),
      },
    };
  } finally {
    evo.delete();
  }
}

/** Read a kernel buffer and free it, also when the read fails. */
export function reading<B extends { delete(): void }, T>(buffer: B, read: (buffer: B) => T): T {
  try {
    return read(buffer);
  } finally {
    buffer.delete();
  }
}

export const take = <T>(vec: { size(): number; get(i: number): T; delete(): void }): T[] =>
  reading(vec, () => Array.from({ length: vec.size() }, (_, i) => vec.get(i)));

/** Call `use` with the sub-shapes of a shape, and release them after it. */
export function withSubShapes<T>(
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
