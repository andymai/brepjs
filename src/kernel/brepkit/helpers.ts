/**
 * Shared helpers for the brepkit adapter module files.
 *
 * All handle creation, type guards, unwrapping, matrix construction, and
 * shared mutable state (synthetic compounds) live here.
 *
 * @module
 */

import type { KernelShape, ShapeType } from '@/kernel/types.js';
import type { BrepkitKernel } from './brepkitWasmTypes.js';
import { vec3At, wasmIndex } from '@/utils/vec3.js';

// ---------------------------------------------------------------------------
// Handle types
// ---------------------------------------------------------------------------

/**
 * Typed wrapper around a brepkit u32 arena handle.
 *
 * brepjs passes these around as opaque `KernelShape`. The adapter extracts
 * the `.id` and `.type` when calling back into brepkit WASM.
 */
export interface BrepkitHandle {
  readonly __brepkit: true;
  readonly type: ShapeType;
  /** Raw u32 arena index. */
  readonly id: number;
  /** The wire that an edge was read from. Only the wire knows the direction of its edges. */
  readonly wire?: number;
  /** No-op -- arena-based allocation doesn't free individual handles.
   *  Present for compatibility with OCCT's wasm-bindgen `.delete()` convention. */
  delete(): void;
  /** OCCT-compatible hash code derived from the arena handle id. */
  HashCode(upperBound: number): number;
  /** OCCT-compatible null check -- brepkit handles are never null. */
  IsNull(): boolean;
}

/** Shared no-op delete -- one function instance for all handles. */
export const noop = () => {};

/** Type guard: is this shape a brepkit handle? */
export function isBrepkitHandle(shape: unknown): shape is BrepkitHandle {
  return typeof shape === 'object' && shape !== null && (shape as BrepkitHandle).__brepkit;
}

export function handle(type: ShapeType, id: number): BrepkitHandle {
  return {
    __brepkit: true,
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

export function solidHandle(id: number): BrepkitHandle {
  return handle('solid', id);
}
export function faceHandle(id: number): BrepkitHandle {
  return handle('face', id);
}
export function edgeHandle(id: number): BrepkitHandle {
  return handle('edge', id);
}
export function wireEdgeHandles(bk: BrepkitKernel, wire: number): BrepkitHandle[] {
  return toArray(bk.getWireEdges(wire)).map((id) => ({ ...edgeHandle(id), wire }));
}
export function wireHandle(id: number): BrepkitHandle {
  return handle('wire', id);
}
export function shellHandle(id: number): BrepkitHandle {
  return handle('shell', id);
}
export function compoundHandle(id: number): BrepkitHandle {
  const h = handle('compound', id);
  // Clean up JS-side synthetic compound storage on delete
  if (syntheticCompounds.has(id)) {
    return { ...h, delete: () => syntheticCompounds.delete(id) };
  }
  return h;
}
export function vertexHandle(id: number): BrepkitHandle {
  return handle('vertex', id);
}

// ---------------------------------------------------------------------------
// Unwrapping
// ---------------------------------------------------------------------------

/** Extract the u32 id from a handle, with a type assertion. */
export function unwrap(shape: KernelShape, expected?: ShapeType): number {
  if (!isBrepkitHandle(shape)) {
    throw new Error('brepkit: expected a BrepkitHandle, got ' + typeof shape);
  }
  if (expected && shape.type !== expected) {
    throw new Error(`brepkit: expected ${expected} handle, got ${shape.type}`);
  }
  return shape.id;
}

/** Convert a WASM Uint32Array of handles to a plain number[] for use with .map/.filter/.flatMap. */
export function toArray(ids: Uint32Array): number[] {
  return Array.from(ids);
}

/**
 * Solid ids inside a compound. A synthetic compound exists JS-side only, so the
 * kernel rejects its id as an invalid handle; its solid children are read from
 * `syntheticCompounds` instead.
 */
export function compoundSolidIds(bk: BrepkitKernel, id: number): number[] {
  const synthetic = syntheticCompounds.get(id);
  if (synthetic) return synthetic.filter((h) => h.type === 'solid').map((h) => h.id);
  return toArray(bk.getCompoundSolids(id));
}

/** Unwrap a shape that must be a solid, with a descriptive error naming the method. */
export function unwrapSolidOrThrow(shape: KernelShape, methodName: string): number {
  if (!isBrepkitHandle(shape)) {
    throw new Error('brepkit: expected a BrepkitHandle, got ' + typeof shape);
  }
  if (shape.type !== 'solid') {
    throw new Error(
      `brepkit: ${methodName} requires a solid, got ${shape.type}. ` +
        'Consider using makeCompound() to combine shapes first.'
    );
  }
  return shape.id;
}

/**
 * Extract solid ids from a shape. For solids, returns the id directly.
 * For compounds, attempts to extract child solids via getCompoundSolids.
 * Throws a descriptive error for other types.
 */
export function unwrapSolidsForExport(
  bk: BrepkitKernel,
  shape: KernelShape,
  methodName: string
): number[] {
  if (!isBrepkitHandle(shape)) {
    throw new Error('brepkit: expected a BrepkitHandle, got ' + typeof shape);
  }
  if (shape.type === 'solid') {
    return [shape.id];
  }
  if (shape.type === 'compound') {
    const ids = compoundSolidIds(bk, shape.id);
    if (ids.length > 0) return ids;
    throw new Error(`brepkit: ${methodName} received a compound with no solids.`);
  }
  throw new Error(
    `brepkit: ${methodName} requires a solid or compound of solids, got ${shape.type}.`
  );
}

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

/** Euclidean distance between two 3D points. */
export function dist3(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): number {
  const dx = x1 - x2,
    dy = y1 - y2,
    dz = z1 - z2;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

const TAU = 2 * Math.PI;

type Point = [number, number, number];

interface ConicFrame {
  readonly center: Point;
  readonly u: Point;
  readonly v: Point;
}

/**
 * The frame of an analytic circle or ellipse edge, evaluated at t as
 * center + U·cos t + V·sin t, recovered from its points at 0, π/2 and π.
 * A NURBS edge that happens to be a circle reports CIRCLE too but runs over
 * its knots, so it gets no frame; only an analytic edge has no NURBS data.
 */
export function conicFrame(bk: BrepkitKernel, edgeId: number): ConicFrame | undefined {
  const curveType = bk.getEdgeCurveType(edgeId);
  if (curveType !== 'CIRCLE' && curveType !== 'ELLIPSE') return undefined;
  if (bk.getEdgeNurbsData(edgeId) !== null) return undefined;
  const at = (t: number): Point => {
    const p = bk.evaluateEdgeCurve(edgeId, t);
    return [wasmIndex(p, 0), wasmIndex(p, 1), wasmIndex(p, 2)];
  };
  const p0 = at(0);
  const pHalf = at(Math.PI / 2);
  const pPi = at(Math.PI);
  const center: Point = [(p0[0] + pPi[0]) / 2, (p0[1] + pPi[1]) / 2, (p0[2] + pPi[2]) / 2];
  return {
    center,
    u: [p0[0] - center[0], p0[1] - center[1], p0[2] - center[2]],
    v: [pHalf[0] - center[0], pHalf[1] - center[1], pHalf[2] - center[2]],
  };
}

export function edgeEnds(bk: BrepkitKernel, edgeId: number): [Point, Point] {
  const verts = bk.getEdgeVertices(edgeId);
  return [
    [wasmIndex(verts, 0), wasmIndex(verts, 1), wasmIndex(verts, 2)],
    [wasmIndex(verts, 3), wasmIndex(verts, 4), wasmIndex(verts, 5)],
  ];
}

/**
 * The curve parameters an edge spans. brepkit before 4.5.10 reports a circle or
 * ellipse edge's domain as the whole [0, 2π] even for an arc, so an arc's span
 * is read off the curve's frame on every kernel: it runs counterclockwise about
 * the curve's axis from the angle of its start vertex to that of its end vertex
 * (brepkit's own `circle_param_range`).
 */
export function edgeParamRange(bk: BrepkitKernel, edgeId: number): [number, number] {
  const params = bk.getEdgeCurveParameters(edgeId);
  const t0 = wasmIndex(params, 0);
  const t1 = wasmIndex(params, 1);
  const frame = conicFrame(bk, edgeId);
  if (!frame) return [t0, t1];
  const [start, end] = edgeEnds(bk, edgeId);
  if (dist3(...start, ...end) < 1e-7) return [t0, t1];
  const { center, u, v } = frame;
  const uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2];
  const vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  const angleOf = (p: Point): number => {
    const d = [p[0] - center[0], p[1] - center[1], p[2] - center[2]] as const;
    const cos = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / uu;
    const sin = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / vv;
    return Math.atan2(sin, cos);
  };
  const ts = angleOf(start);
  let te = angleOf(end);
  if (te <= ts) te += TAU;
  return [ts, te];
}

const CURVE_BOX_SAMPLES = 32;

const XYZ: readonly Point[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const dot3 = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Points whose bounding box is the edge's: its ends, plus for a circle or
 * ellipse the points where the arc peaks along each of the axes (exact), and
 * for any other curve samples along its parameter range.
 */
export function edgeBoxPoints(
  bk: BrepkitKernel,
  edgeId: number,
  axes: readonly Point[] = XYZ
): Point[] {
  const points: Point[] = [...edgeEnds(bk, edgeId)];
  const curveType = bk.getEdgeCurveType(edgeId);
  if (curveType === 'LINE') return points;
  const [t0, t1] = edgeParamRange(bk, edgeId);
  const at = (t: number): Point => {
    const p = bk.evaluateEdgeCurve(edgeId, t);
    return [wasmIndex(p, 0), wasmIndex(p, 1), wasmIndex(p, 2)];
  };
  const frame = conicFrame(bk, edgeId);
  if (frame) {
    for (const axis of axes) {
      const peak = Math.atan2(dot3(frame.v, axis), dot3(frame.u, axis));
      for (const base of [peak, peak + Math.PI]) {
        const t = base + TAU * Math.ceil((t0 - base) / TAU);
        if (t <= t1) points.push(at(t));
      }
    }
    return points;
  }
  for (let i = 1; i < CURVE_BOX_SAMPLES; i++) {
    points.push(at(t0 + ((t1 - t0) * i) / CURVE_BOX_SAMPLES));
  }
  return points;
}

/** brepkit gives this range to each plane. A flat patch of a curved surface has its own range. */
const PLANE_RANGE = 1e6;

/**
 * The U and V axes of a plane, and the U and V of a point along them, or `undefined` for another
 * surface. For a plane that is not parallel to X, Y or Z, brepkit gives axes that are shorter than 1.
 */
export function planeFrame(bk: BrepkitKernel, faceId: number) {
  if (Math.abs(wasmIndex(bk.getSurfaceDomain(faceId), 0)) < PLANE_RANGE) return undefined;
  const at = (u: number, v: number) => vec3At(bk.evaluateSurface(faceId, u, v));
  const origin = at(0, 0);
  const fromOrigin = ([x, y, z]: Point): Point => [x - origin[0], y - origin[1], z - origin[2]];
  const axes: [Point, Point] = [fromOrigin(at(1, 0)), fromOrigin(at(0, 1))];
  const along = (axis: Point, p: Point) => dot3(fromOrigin(p), axis) / dot3(axis, axis);
  const uvOf = (p: Point): [number, number] => [along(axes[0], p), along(axes[1], p)];
  return { axes, uvOf };
}

/** The ranges of a face along U and V. */
export function faceRange(bk: BrepkitKernel, faceId: number): ArrayLike<number> {
  const plane = planeFrame(bk, faceId);
  if (!plane) return bk.getSurfaceDomain(faceId);
  const points = toArray(bk.getWireEdges(bk.getFaceOuterWire(faceId)))
    .flatMap((edgeId) => edgeBoxPoints(bk, edgeId, plane.axes))
    .map(plane.uvOf);
  const [us, vs] = [points.map(([u]) => u), points.map(([, v]) => v)];
  return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
}

/** Copy a WASM-backed Uint8Array into an independent ArrayBuffer. */
export function copyWasmBytes(bytes: Uint8Array): ArrayBuffer {
  return (bytes.buffer as ArrayBuffer).slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

// ---------------------------------------------------------------------------
// Matrix helpers
// ---------------------------------------------------------------------------

/** Build a row-major 4x4 translation matrix. */
export function translationMatrix(x: number, y: number, z: number): number[] {
  // prettier-ignore
  return [
    1, 0, 0, x,
    0, 1, 0, y,
    0, 0, 1, z,
    0, 0, 0, 1,
  ];
}

/**
 * Coerce a possibly-malformed value into a Vec3 tuple, falling back to `fallback`.
 *
 * The matrix builders sit at the JS↔WASM boundary where `no-unsafe-*` is off, so
 * an `axis`/`center` typed as `Vec3` can arrive as a non-iterable at runtime (a
 * `{x,y,z}` object, `null`, a scalar from a malformed compose op). Default
 * parameters only guard `undefined`, so destructuring such a value throws a
 * cryptic `center is not iterable`. This extends the existing `undefined → default`
 * tolerance to any non-Vec3 input instead of crashing.
 */
function asVec3(
  value: unknown,
  fallback: readonly [number, number, number]
): readonly [number, number, number] {
  if (!Array.isArray(value) || value.length < 3) return fallback;
  const [x, y, z] = value as [unknown, unknown, unknown];
  return typeof x === 'number' &&
    typeof y === 'number' &&
    typeof z === 'number' &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(z)
    ? [x, y, z]
    : fallback;
}

/** Build a row-major 4x4 rotation matrix (angle in degrees, optional axis/center). */
export function rotationMatrix(
  angleDeg: number,
  axisInput: readonly [number, number, number] = [0, 0, 1],
  centerInput: readonly [number, number, number] = [0, 0, 0]
): number[] {
  const rawAxis = asVec3(axisInput, [0, 0, 1]);
  // A zero-length axis can't be normalised (len === 0 → division by zero → NaN);
  // fall back to +Z, matching the `undefined`/non-Vec3 default.
  const axis: readonly [number, number, number] =
    rawAxis[0] === 0 && rawAxis[1] === 0 && rawAxis[2] === 0 ? [0, 0, 1] : rawAxis;
  const center = asVec3(centerInput, [0, 0, 0]);
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const t = 1 - c;
  // Normalise axis
  const len = Math.sqrt(axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2);
  const [ux, uy, uz] = [axis[0] / len, axis[1] / len, axis[2] / len];

  // Rotation about arbitrary axis through origin
  const r00 = t * ux * ux + c;
  const r01 = t * ux * uy - s * uz;
  const r02 = t * ux * uz + s * uy;
  const r10 = t * uy * ux + s * uz;
  const r11 = t * uy * uy + c;
  const r12 = t * uy * uz - s * ux;
  const r20 = t * uz * ux - s * uy;
  const r21 = t * uz * uy + s * ux;
  const r22 = t * uz * uz + c;

  // If center is non-zero, conjugate: T(center) * R * T(-center)
  const [cx, cy, cz] = center;
  const tx = cx - (r00 * cx + r01 * cy + r02 * cz);
  const ty = cy - (r10 * cx + r11 * cy + r12 * cz);
  const tz = cz - (r20 * cx + r21 * cy + r22 * cz);

  // prettier-ignore
  return [
    r00, r01, r02, tx,
    r10, r11, r12, ty,
    r20, r21, r22, tz,
    0,   0,   0,   1,
  ];
}

/** Build a row-major 4x4 uniform scale matrix about a center point. */
export function scaleMatrix(
  centerInput: readonly [number, number, number],
  factor: number
): number[] {
  const [cx, cy, cz] = asVec3(centerInput, [0, 0, 0]);
  const tx = cx * (1 - factor);
  const ty = cy * (1 - factor);
  const tz = cz * (1 - factor);
  // prettier-ignore
  return [
    factor, 0,      0,      tx,
    0,      factor, 0,      ty,
    0,      0,      factor, tz,
    0,      0,      0,      1,
  ];
}

/** Build a row-major 4x4 matrix from a 3x3 linear part + translation. */
export function affineMatrix(
  linear: readonly number[],
  translation: readonly [number, number, number]
): number[] {
  const li = (i: number) => wasmIndex(linear, i);
  // prettier-ignore
  return [
    li(0), li(1), li(2), translation[0],
    li(3), li(4), li(5), translation[1],
    li(6), li(7), li(8), translation[2],
    0,     0,     0,     1,
  ];
}

/** Build a 4x4 reflection matrix for a plane defined by origin + normal. */
export function mirrorMatrix(
  origin: readonly [number, number, number],
  normal: readonly [number, number, number]
): number[] {
  const [ox, oy, oz] = origin;
  const len = Math.sqrt(normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2);
  const nx = normal[0] / len;
  const ny = normal[1] / len;
  const nz = normal[2] / len;
  // Householder reflection: I - 2*n*n^T, translated to origin
  const d = 2 * (ox * nx + oy * ny + oz * nz);
  // prettier-ignore
  return [
    1 - 2*nx*nx,  -2*nx*ny,     -2*nx*nz,     d*nx,
    -2*ny*nx,     1 - 2*ny*ny,  -2*ny*nz,     d*ny,
    -2*nz*nx,     -2*nz*ny,     1 - 2*nz*nz,  d*nz,
    0,            0,            0,             1,
  ];
}

/** Multiply two 4x4 row-major matrices. */
export function multiplyMatrices(a: number[], b: number[]): number[] {
  const result = new Array(16).fill(0);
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

// ---------------------------------------------------------------------------
// Deflection defaults
// ---------------------------------------------------------------------------

/** Default tessellation deflection used when brepkit requires it but brepjs doesn't pass it. */
export const DEFAULT_DEFLECTION = 0.01;

/** Default sphere/torus segment count (brepkit requires explicit segments). */
export const DEFAULT_SEGMENTS = 32;

// ---------------------------------------------------------------------------
// Synthetic compounds (JS-side compound storage)
// ---------------------------------------------------------------------------

/**
 * Counter for synthetic compound IDs (non-solid compounds stored JS-side).
 * Starts high to avoid colliding with WASM arena indices.
 */
let syntheticCompoundCounter = 900_000;

/** Increment and return the synthetic compound counter. */
export function nextSyntheticId(): number {
  return syntheticCompoundCounter++;
}

/** JS-side storage for compound children (wires, faces, edges). */
export const syntheticCompounds = new Map<number, BrepkitHandle[]>();

// ---------------------------------------------------------------------------
// Solid pieces
// ---------------------------------------------------------------------------

/**
 * Each solid's piece ids, per kernel. getSolidPieces builds new solids and
 * shells for a solid in several pieces on every call, and the arena frees
 * nothing one handle at a time, so a solid is split once and its pieces keep
 * one identity until the solid changes in place or the arena rolls back.
 */
const solidPiecesByKernel = new WeakMap<BrepkitKernel, Map<number, readonly number[]>>();

/** A solid's piece ids, from `split` the first time they are asked for. */
export function cachedSolidPieces(
  bk: BrepkitKernel,
  solidId: number,
  split: () => readonly number[]
): readonly number[] {
  let known = solidPiecesByKernel.get(bk);
  if (!known) {
    known = new Map();
    solidPiecesByKernel.set(bk, known);
  }
  const cached = known.get(solidId);
  if (cached) return cached;
  const pieces = split();
  known.set(solidId, pieces);
  for (const piece of pieces) if (!known.has(piece)) known.set(piece, [piece]);
  return pieces;
}

/**
 * Forget one solid's pieces after the kernel changes it in place, or every
 * solid's after the arena rolls back and its ids can name new entities.
 */
export function forgetSolidPieces(bk: BrepkitKernel, solidId?: number): void {
  if (solidId === undefined) solidPiecesByKernel.delete(bk);
  else solidPiecesByKernel.get(bk)?.delete(solidId);
}

// ---------------------------------------------------------------------------
// One-time degradation warnings (ADR-0006 Phase 4)
// ---------------------------------------------------------------------------

const _warned = new Set<string>();

/** Emit a console.warn once per key per session. */
export function warnOnce(key: string, message: string): void {
  if (_warned.has(key)) return;
  _warned.add(key);
  console.warn(`brepkit: ${message}`);
}

/** Check if a BooleanOptions object sets an option brepkit still ignores. */
export function hasIgnoredBooleanOptions(opts: {
  optimisation?: unknown;
  strategy?: unknown;
  fuzzyValue?: unknown;
}): boolean {
  return (
    opts.optimisation !== undefined || opts.strategy !== undefined || opts.fuzzyValue !== undefined
  );
}

/**
 * Resolve a callback-style draft angle to a uniform number.
 * brepkit only supports a single angle per draft call — throws if the
 * callback would produce distinct angles per face.
 */
export function resolveUniformAngle(
  faces: KernelShape[],
  angleDeg: number | ((face: KernelShape) => number)
): number {
  if (typeof angleDeg !== 'function') return angleDeg;
  let uniform: number | undefined;
  for (const face of faces) {
    const angle = angleDeg(face);
    if (uniform === undefined) {
      uniform = angle;
    } else if (angle !== uniform) {
      throw new Error(
        'brepkit does not support variable draft with multiple distinct angles. ' +
          'Use the OCCT kernel for per-face angle variation, or use a uniform angle.'
      );
    }
  }
  if (uniform === undefined) throw new Error('draft: no faces provided');
  return uniform;
}
