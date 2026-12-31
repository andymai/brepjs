/**
 * Branded shape types — type-safe shape discrimination without class hierarchies.
 * Each shape type is a branded ShapeHandle to prevent incorrect assignments.
 *
 * Shapes carry a phantom dimension parameter `D extends Dimension` that tracks
 * whether the shape is embedded in 2D or 3D space. This enables compile-time
 * rejection of dimension mismatches (e.g., fusing a 2D wire with a 3D solid).
 *
 * - Dimension-parameterized types: Vertex, Edge, Wire, Face, Compound (default '3D')
 * - Fixed 3D types: Shell, Solid, CompSolid (always '3D', no parameter)
 *
 * Dimension types (ADR-0004) live in dimensionTypes.ts;
 * validity brands (ADR-0005) live in validityTypes.ts;
 * both are re-exported here for backward compatibility.
 */

import type { KernelShape, KernelType, ShapeType } from '@/kernel/types.js';
import { getKernel } from '@/kernel/index.js';
import type { ShapeHandle } from './disposal.js';
import { createHandle, createBorrowedHandle } from './disposal.js';
import { is3D } from './dimensionTypes.js';
import type { Dimension } from './dimensionTypes.js';
import { getShapeKind as _getShapeKind } from './typeDiscriminants.js';
import { getOrQueryType, setCachedType } from './shapeTypeCache.js';
import { GeometryCleanupError } from './cleanupError.js';

// ---------------------------------------------------------------------------
// Re-exports — dimensionTypes.ts (ADR-0004), validityTypes.ts (ADR-0005),
//              typeDiscriminants.ts (ADR-0008)
// ---------------------------------------------------------------------------

export { getShapeKind } from './typeDiscriminants.js';

export type {
  Dimension,
  DimensionError,
  RequireDimension,
  SameDimension,
} from './dimensionTypes.js';
export { is2D, is3D, as2D, as3D } from './dimensionTypes.js';
export type {
  ClosedWire,
  OrientedFace,
  ManifoldShell,
  ValidSolid,
  PlanarFace,
  PlanarWire,
} from './validityTypes.js';
export {
  closedWire,
  orientedFace,
  manifoldShell,
  validSolid,
  isClosedWire,
  isOrientedFace,
  isManifoldShell,
  isValidSolid,
  isPlanarFace,
  isPlanarWire,
  planarFace,
  planarWire,
} from './validityTypes.js';

// ---------------------------------------------------------------------------
// CurveLike — kernel curve adaptor interface
// ---------------------------------------------------------------------------

/** Interface for kernel curve adaptors (BRepAdaptor_Curve / CompCurve). */
export interface CurveLike {
  delete(): void;
  Value(v: number): KernelType;
  IsPeriodic(): boolean;
  Period(): number;
  IsClosed(): boolean;
  FirstParameter(): number;
  LastParameter(): number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- kernel enum return type
  GetType?(): any;
  D1(v: number, p: KernelType, vPrime: KernelType): void;
}

// ---------------------------------------------------------------------------
// Shape kind discriminant
// ---------------------------------------------------------------------------

/** String discriminant identifying the topological type of a shape. */
export type ShapeKind =
  'vertex' | 'edge' | 'wire' | 'face' | 'shell' | 'solid' | 'compsolid' | 'compound';

// ---------------------------------------------------------------------------
// Branded shape types
// ---------------------------------------------------------------------------

/** Phantom brand key for dimension tracking (never exists at runtime). */
declare const __dim: unique symbol;
declare const __brand: unique symbol;

// Dimension-parameterized types (can be 2D or 3D, default '3D')

/** A topological vertex (0D point). */
export type Vertex<D extends Dimension = '3D'> = ShapeHandle & {
  readonly [__brand]: 'vertex';
  readonly [__dim]: D;
};
/** A topological edge (1D curve segment). */
export type Edge<D extends Dimension = '3D'> = ShapeHandle & {
  readonly [__brand]: 'edge';
  readonly [__dim]: D;
};
/** An ordered sequence of connected edges forming a path or loop. */
export type Wire<D extends Dimension = '3D'> = ShapeHandle & {
  readonly [__brand]: 'wire';
  readonly [__dim]: D;
};
/** A bounded portion of a surface. */
export type Face<D extends Dimension = '3D'> = ShapeHandle & {
  readonly [__brand]: 'face';
  readonly [__dim]: D;
};

// Fixed-dimension types (always 3D — no type parameter)

/** A connected set of faces sharing edges. Always 3D. */
export type Shell = ShapeHandle & { readonly [__brand]: 'shell'; readonly [__dim]: '3D' };
/** A closed volume bounded by shells. Always 3D. */
export type Solid = ShapeHandle & { readonly [__brand]: 'solid'; readonly [__dim]: '3D' };
/** A set of solids connected by faces. Always 3D. */
export type CompSolid = ShapeHandle & { readonly [__brand]: 'compsolid'; readonly [__dim]: '3D' };
/** A heterogeneous collection of shapes. */
export type Compound<D extends Dimension = '3D'> = ShapeHandle & {
  readonly [__brand]: 'compound';
  readonly [__dim]: D;
};

// ---------------------------------------------------------------------------
// Union types
// ---------------------------------------------------------------------------

/** Any branded shape type in a given dimension. Defaults to 3D. */
export type AnyShape<D extends Dimension = '3D'> =
  | Vertex<D>
  | Edge<D>
  | Wire<D>
  | Face<D>
  | Compound<D>
  | (D extends '3D' ? Shell | Solid | CompSolid : never);

/** 1D shapes (edges and wires) in a given dimension. */
export type Shape1D<D extends Dimension = '3D'> = Edge<D> | Wire<D>;

/** 3D shapes (solid-like). Always 3D by definition. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-arguments -- explicit '3D' for documentation clarity
export type Shape3D = Shell | Solid | CompSolid | Compound<'3D'>;

/** Any shape whose dimension is unknown (e.g., from file import). Requires narrowing. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-arguments -- explicit dimensions for documentation clarity
export type UnknownDimShape = AnyShape<'2D'> | AnyShape<'3D'>;

// ---------------------------------------------------------------------------
// Shape factories (brand a handle)
// ---------------------------------------------------------------------------

function brandHandle<D extends Dimension>(handle: ShapeHandle, dim?: D): AnyShape<D> {
  // brepjs-patterns-disable: no-double-cast
  if (dim === '2D') (handle as unknown as Record<string, unknown>)['__is2D'] = true;
  return handle as AnyShape<D>;
}

/** Wrap a raw kernel shape as a branded {@link Vertex} handle. */
export function createVertex<D extends Dimension = '3D'>(ocShape: KernelShape, dim?: D): Vertex<D> {
  return brandHandle<D>(createHandle(ocShape), dim) as Vertex<D>;
}

/** Wrap a raw kernel shape as a branded {@link Edge} handle. */
export function createEdge<D extends Dimension = '3D'>(ocShape: KernelShape, dim?: D): Edge<D> {
  return brandHandle<D>(createHandle(ocShape), dim) as Edge<D>;
}

/** Wrap a raw kernel shape as a branded {@link Wire} handle. */
export function createWire<D extends Dimension = '3D'>(ocShape: KernelShape, dim?: D): Wire<D> {
  return brandHandle<D>(createHandle(ocShape), dim) as Wire<D>;
}

/** Wrap a raw kernel shape as a branded {@link Face} handle. */
export function createFace<D extends Dimension = '3D'>(ocShape: KernelShape, dim?: D): Face<D> {
  return brandHandle<D>(createHandle(ocShape), dim) as Face<D>;
}

/** Wrap a raw kernel shape as a branded {@link Shell} handle. */
export function createShell(ocShape: KernelShape): Shell {
  return brandHandle(createHandle(ocShape)) as Shell;
}

/** Wrap a raw kernel shape as a branded {@link Solid} handle. */
export function createSolid(ocShape: KernelShape): Solid {
  return brandHandle(createHandle(ocShape)) as Solid;
}

/** Wrap a raw kernel shape as a branded {@link CompSolid} handle. */
export function createCompSolid(ocShape: KernelShape): CompSolid {
  return brandHandle(createHandle(ocShape)) as CompSolid;
}

/** Wrap a raw kernel shape as a branded {@link Compound} handle. */
export function createCompound<D extends Dimension = '3D'>(
  ocShape: KernelShape,
  dim?: D
): Compound<D> {
  return brandHandle<D>(createHandle(ocShape), dim) as Compound<D>;
}

// ---------------------------------------------------------------------------
// Type guards (runtime checks via kernel ShapeType)
// ---------------------------------------------------------------------------

/** Type guard — check if a shape is a {@link Vertex}. */
export function isVertex<D extends Dimension>(s: AnyShape<D>): s is Vertex<D> {
  return _getShapeKind(s) === 'vertex';
}

/** Type guard — check if a shape is an {@link Edge}. */
export function isEdge<D extends Dimension>(s: AnyShape<D>): s is Edge<D> {
  return _getShapeKind(s) === 'edge';
}

/** Type guard — check if a shape is a {@link Wire}. */
export function isWire<D extends Dimension>(s: AnyShape<D>): s is Wire<D> {
  return _getShapeKind(s) === 'wire';
}

/** Type guard — check if a shape is a {@link Face}. */
export function isFace<D extends Dimension>(s: AnyShape<D>): s is Face<D> {
  return _getShapeKind(s) === 'face';
}

/** Type guard — check if a shape is a {@link Shell}. */
export function isShell(s: AnyShape<Dimension>): s is Shell {
  return _getShapeKind(s) === 'shell';
}

/** Type guard — check if a shape is a {@link Solid}. */
export function isSolid(s: AnyShape<Dimension>): s is Solid {
  return _getShapeKind(s) === 'solid';
}

/** Type guard — check if a shape is a {@link Compound}. */
export function isCompound<D extends Dimension>(s: AnyShape<D>): s is Compound<D> {
  return _getShapeKind(s) === 'compound';
}

/** Type guard — check if a shape is a 3D shape (shell, solid, compsolid, or 3D compound). */
export function isShape3D(s: AnyShape<Dimension>): s is Shape3D {
  const kind = _getShapeKind(s);
  if (kind === 'shell' || kind === 'solid' || kind === 'compsolid') return true;
  // Compounds can be 2D or 3D — check the runtime dimension marker
  if (kind === 'compound') return is3D(s);
  return false;
}

/** Type guard — check if a shape is a 1D shape (edge or wire). */
export function isShape1D<D extends Dimension>(s: AnyShape<D>): s is Shape1D<D> {
  const kind = _getShapeKind(s);
  return kind === 'edge' || kind === 'wire';
}

// ---------------------------------------------------------------------------
// Cast utility — wraps an kernel shape into the correct branded type
// ---------------------------------------------------------------------------

/**
 * Wrap a raw kernel shape into a properly branded type.
 * Performs a downcast and wraps in a disposable handle.
 *
 * **Note**: When `D` is `'2D'`, Shell/Solid/CompSolid are not valid members
 * of `AnyShape<'2D'>`. If the kernel shape happens to be one of these types,
 * they will be cast unsoundly. For normal usage, call `castShape()` without a
 * dimension (it defaults to `'3D'`) or {@link castShape3D}, which does the same.
 */
export function castShape<D extends Dimension = '3D'>(ocShape: KernelShape, dim?: D): AnyShape<D> {
  const kernel = getKernel();
  const st = getOrQueryType(kernel, ocShape);
  // Pass type to downcast to avoid recomputing ShapeType() in WASM
  const dc = kernel.downcast(ocShape, st);
  setCachedType(dc, st);

  if (st === 'vertex') return createVertex<D>(dc, dim);
  if (st === 'edge') return createEdge<D>(dc, dim);
  if (st === 'wire') return createWire<D>(dc, dim);
  if (st === 'face') return createFace<D>(dc, dim);
  if (st === 'shell') return createShell(dc) as AnyShape<D>;
  if (st === 'solid') return createSolid(dc) as AnyShape<D>;
  if (st === 'compsolid') return createCompSolid(dc) as AnyShape<D>;
  return createCompound<D>(dc, dim);
}

/**
 * Cast a raw kernel shape with the `'3D'` dimension brand, the same as
 * `castShape(ocShape)`. The 3D is the space the shape lives in, not its
 * topology: the result can be any kind from vertex to compound. Narrow it with
 * {@link isShape3D} to get a {@link Shape3D} (shell, solid, compsolid, or compound).
 */
export function castShape3D(ocShape: KernelShape): AnyShape {
  return castShape(ocShape);
}

/**
 * Release the pre-downcast handle of a freshly-produced kernel result after it
 * has been cast to `cast`.
 *
 * On occt-wasm `downcast` allocates a new arena slot and orphans the input; a
 * handle's own `delete()` is a no-op there, so the input must be released via
 * `getKernel().dispose()` to reclaim the slot. Kernels whose `downcast` is
 * identity (manifold, brepkit) return the same handle as `cast`, so nothing is
 * released — doing so would delete the shape being returned.
 *
 * Use only for a kernel result the caller owns outright — never for a shape
 * received from elsewhere.
 */
export function disposeDowncastSource(source: KernelShape, cast: ShapeHandle): void {
  // On arena kernels (occt-wasm) a handle carries a slot `id`. An identity
  // downcast (occt-wasm >= 3.7.0) returns the SAME id wrapped in a fresh object,
  // so compare by id: a plain `!==` on the wrappers would dispose the slot the
  // returned shape still points to (use-after-free). Kernels whose shapes carry
  // no `id` fall back to object identity (the original behavior).
  const srcId = (source as { id?: unknown }).id;
  const dstId = (cast.wrapped as { id?: unknown }).id;
  const sameSlot =
    srcId !== undefined && dstId !== undefined ? srcId === dstId : cast.wrapped === source;
  if (!sameSlot) getKernel().dispose(source);
}

/**
 * Cast a freshly-produced kernel result to its branded type and release the
 * orphaned pre-downcast handle. The result-owning counterpart to {@link castShape};
 * see {@link disposeDowncastSource} for the arena semantics.
 * Consumes the raw result on success or failure; callers must not retry its release.
 */
export function castResultShape<D extends Dimension = '3D'>(
  ocShape: KernelShape,
  dim?: D
): AnyShape<D> {
  return castOwnedResult(ocShape, () => castShape<D>(ocShape, dim));
}

/** The raw result remains owned here until its public handle can be returned. */
function castOwnedResult<D extends Dimension>(
  source: KernelShape,
  castResult: () => AnyShape<D>
): AnyShape<D> {
  let cast: AnyShape<D> | undefined;
  try {
    cast = castResult();
    try {
      disposeDowncastSource(source, cast);
    } catch (cause) {
      throw new GeometryCleanupError({
        message: 'Pre-downcast result cleanup failed',
        resourceKind: 'SHAPE',
        cause,
      });
    }
    return cast;
  } catch (cause) {
    try {
      // Source cleanup was already attempted if casting completed; never retry it.
      if (cast === undefined) getKernel().dispose(source);
      else cast[Symbol.dispose]();
    } catch (cleanupCause) {
      throw new AggregateError(
        [
          cause,
          new GeometryCleanupError({
            message: 'Unreturned result cleanup failed',
            resourceKind: 'SHAPE',
            cause: cleanupCause,
          }),
        ],
        'Result casting and cleanup failed',
        { cause: cleanupCause }
      );
    }
    throw cause;
  }
}

/**
 * Fully release a transiently-branded sub-shape and the raw handle it was cast
 * from — for a face/edge iterated only to read a property, then discarded.
 *
 * `handle`'s dispose updates stats and, on kernels that own their native object
 * (Embind, manifold, brepkit), frees it. occt-wasm handles are arena-backed
 * (their delete is a no-op), so when the downcast produced a distinct handle
 * (`handle.wrapped !== rawSource`) both arena slots are released explicitly. The
 * identity guard also skips manifold/brepkit — there `handle` *is* `rawSource`,
 * already freed above, and their `dispose()` has no double-free guard.
 */
export function disposeTransientSubShape(handle: ShapeHandle, rawSource: KernelShape): void {
  const downcast = handle.wrapped;
  handle[Symbol.dispose]();
  if (downcast !== rawSource) {
    const kernel = getKernel();
    kernel.dispose(downcast);
    kernel.dispose(rawSource);
  }
}

/**
 * Release a branded shape on an error path — when a cast result is rejected and
 * discarded. Releases the arena slot (occt-wasm's own `delete` is a no-op) then
 * runs the handle's disposer for stats/registry. Safe on every kernel: the
 * disposer's `delete()` runs inside createHandle's try/catch, so the repeated
 * free after `getKernel().dispose()` is swallowed.
 */
export function disposeResultShape(handle: ShapeHandle): void {
  getKernel().dispose(handle.wrapped);
  handle[Symbol.dispose]();
}

/**
 * Fast-path cast when the shape type is already known (e.g., from iterShapes).
 * Skips the shapeType() WASM call — only performs downcast + branded handle creation.
 * Used internally by topology extractors for bulk sub-shape iteration.
 */
export function castShapeWithKnownType<D extends Dimension = '3D'>(
  ocShape: KernelShape,
  knownType: ShapeType,
  dim?: D
): AnyShape<D> {
  const dc = getKernel().downcast(ocShape, knownType);
  setCachedType(ocShape, knownType);
  if (knownType === 'vertex') return createVertex<D>(dc, dim);
  if (knownType === 'edge') return createEdge<D>(dc, dim);
  if (knownType === 'wire') return createWire<D>(dc, dim);
  if (knownType === 'face') return createFace<D>(dc, dim);
  if (knownType === 'shell') return createShell(dc) as AnyShape<D>;
  if (knownType === 'solid') return createSolid(dc) as AnyShape<D>;
  if (knownType === 'compsolid') return createCompSolid(dc) as AnyShape<D>;
  return createCompound<D>(dc, dim);
}

/**
 * The result-owning counterpart to {@link castShapeWithKnownType}: casts a
 * freshly-iterated sub-shape and releases the orphaned pre-downcast handle.
 * Use for a raw sub-shape the caller owns outright — e.g. each element of
 * `iterShapes` — where only the branded downcast result is retained. Identity
 * downcast kernels (manifold/brepkit) skip the release via the guard in
 * {@link disposeDowncastSource}.
 * Consumes the raw result even when casting throws.
 */
export function castResultShapeWithKnownType<D extends Dimension = '3D'>(
  ocShape: KernelShape,
  knownType: ShapeType,
  dim?: D
): AnyShape<D> {
  return castOwnedResult(ocShape, () => castShapeWithKnownType<D>(ocShape, knownType, dim));
}

/**
 * Brand a slot owned by someone else (e.g. the topology cache) as a **borrowed**
 * handle of a known type — no `downcast` (it would alias the source on occt-wasm
 * >= 3.7.0), no ownership, no-op disposal. The returned handle shares the source
 * slot's identity, so `isSame`/`hashCode` still match it; it is valid until
 * someone disposes `owner`. See {@link createBorrowedHandle}.
 */
export function borrowShapeWithKnownType<D extends Dimension = '3D'>(
  ocShape: KernelShape,
  knownType: ShapeType,
  owner: ShapeHandle,
  dim?: D
): AnyShape<D> {
  setCachedType(ocShape, knownType);
  return brandHandle<D>(createBorrowedHandle(ocShape, owner), dim);
}
