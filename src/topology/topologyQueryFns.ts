/**
 * Topology query functions — extract sub-shapes, compute bounds, and
 * describe shape topology. All results are lazily cached per shape.
 */

import { getKernel } from '@/kernel/index.js';
import type { KernelShape, ShapeType, SurfaceType } from '@/kernel/types.js';
import type {
  AnyShape,
  Dimension,
  Edge,
  Face,
  Wire,
  Vertex,
  Shell,
  Solid,
  CompSolid,
  Shape3D,
  ShapeKind,
} from '@/core/shapeTypes.js';
import { castResultShapeWithKnownType } from '@/core/shapeTypes.js';
import { getOrQueryType } from '@/core/shapeTypeCache.js';
import { registerForCleanup, unregisterFromCleanup } from '@/core/disposal.js';
import { HASH_CODE_MAX } from '@/core/constants.js';
import type { Vec3 } from '@/core/types.js';

// ---------------------------------------------------------------------------
// Fast sub-shape extraction (avoids per-item downcast + generator overhead)
// ---------------------------------------------------------------------------

/**
 * Extract sub-shapes of a known type, bypassing the generator wrapper and
 * redundant downcast calls. Uses iterShapes (C++ bulk extraction) directly
 * and passes the known type to castShape to skip the shapeType() WASM call.
 */
function castSubShapes<T extends AnyShape<Dimension>>(
  parentShape: KernelShape,
  type: ShapeType
): T[] {
  const kernel = getKernel();
  const rawShapes = kernel.iterShapes(parentShape, type);
  const result: T[] = [];
  try {
    for (const raw of rawShapes) result.push(castResultShapeWithKnownType(raw, type) as T);
    return result;
  } catch (e) {
    for (const raw of rawShapes.slice(result.length + 1)) kernel.dispose(raw);
    for (const handle of result) handle[Symbol.dispose]();
    throw e;
  }
}

/**
 * Count sub-shapes of a type without materialising (and disposing) a handle per
 * sub-shape. Uses the kernel's native `subShapeCount` when available (occt-wasm
 * >= 3.7.0); otherwise iterates and releases. Prefer this over
 * `getFaces(shape).length` when only the count is needed and the handles aren't
 * — it neither allocates nor warms the topology cache.
 */
export function subShapeCount(shape: AnyShape<Dimension>, type: ShapeType): number {
  const kernel = getKernel();
  if (kernel.subShapeCount) return kernel.subShapeCount(shape.wrapped, type);
  const items = kernel.iterShapes(shape.wrapped, type);
  for (const item of items) kernel.dispose(item);
  return items.length;
}

/**
 * Deduplicated hashes of a shape's sub-shapes, keyed the same as
 * {@link getKernel}'s `hashCode(_, HASH_CODE_MAX)`. Uses the native
 * `subShapeHashes` when available (occt-wasm >= 3.7.0); otherwise iterates,
 * hashes, and releases. For hash-only paths (origin/tag maps) that would
 * otherwise allocate a handle per sub-shape just to hash it.
 */
export function subShapeHashes(shape: AnyShape<Dimension>, type: ShapeType): number[] {
  const kernel = getKernel();
  if (kernel.subShapeHashes) return kernel.subShapeHashes(shape.wrapped, type, HASH_CODE_MAX);
  const seen = new Set<number>();
  for (const item of kernel.iterShapes(shape.wrapped, type)) {
    seen.add(kernel.hashCode(item, HASH_CODE_MAX));
    kernel.dispose(item);
  }
  return [...seen];
}

// ---------------------------------------------------------------------------
// Shared topology cache
// ---------------------------------------------------------------------------

/** @internal Cache entry type — exported for originTrackingFns and adjacencyFns. */
export interface TopoCacheEntry {
  edges?: Edge<Dimension>[];
  faces?: Face<Dimension>[];
  wires?: Wire<Dimension>[];
  vertices?: Vertex<Dimension>[];
  shells?: Shell[];
  solids?: Solid[];
  compSolids?: CompSolid[];
  faceOrigins?: Map<number, number>;
  bounds?: Bounds3D;
  isValid?: boolean;
  surfaceType?: SurfaceType;
  /** Edge hash → edge-face pairs for adjacency queries. Stores the edge alongside
   *  each face so facesOfEdge can verify via isSame without re-extracting face edges. */
  edgeToFaces?: Map<number, Array<{ edge: KernelShape; face: KernelShape }>>;
  /** Vertex hash → vertex-face pairs — the vertex analogue of {@link edgeToFaces}. */
  vertexToFaces?: Map<number, Array<{ vertex: KernelShape; face: KernelShape }>>;
}

const topoCache = new WeakMap<object, TopoCacheEntry>();

/**
 * Release the cached sub-shape handles for a cache entry and drop it. The
 * extractor arrays own arena slots (their branded downcast handles); the
 * adjacency maps only alias those same handles, so dropping the maps is enough.
 * Disposal is idempotent, so a manually-disposed handle here is a safe no-op.
 */
function disposeCacheEntry(key: object): void {
  const entry = topoCache.get(key);
  if (!entry) return;
  topoCache.delete(key);
  const arrays = [
    entry.edges,
    entry.faces,
    entry.wires,
    entry.vertices,
    entry.shells,
    entry.solids,
    entry.compSolids,
  ];
  for (const arr of arrays) {
    if (arr) for (const handle of arr) handle[Symbol.dispose]();
  }
}

/** Handles whose disposal is already wired to release their cache entry. */
const cleanupRegistered = new WeakSet();

/** @internal Get or create a cache entry for a shape. Used by originTrackingFns. */
export function getOrCreateCache(shape: AnyShape<Dimension>): TopoCacheEntry {
  const key = shape.wrapped;
  let entry = topoCache.get(key);
  if (!entry) {
    entry = {};
    topoCache.set(key, entry);
  }
  // Release the cached sub-shape handles when the parent shape is disposed, so
  // its arena slots don't outlive it. (GC of an undisposed parent drops the
  // WeakMap entry, letting the handles' own finalizers reclaim them.) Register
  // once per handle — keyed on the handle, not the entry, so a re-query after
  // invalidateShapeCache rebuilds the entry without stacking dead callbacks.
  if (!cleanupRegistered.has(shape)) {
    cleanupRegistered.add(shape);
    shape.onDispose(() => {
      disposeCacheEntry(key);
    });
  }
  return entry;
}

/** @internal Direct cache access. Used by originTrackingFns for getFaceOrigins. */
export function getCacheEntry(shape: AnyShape<Dimension>): TopoCacheEntry | undefined {
  return topoCache.get(shape.wrapped);
}

/**
 * Invalidate cached topology data for a shape, releasing its cached sub-shape
 * handles. Call this after operations that modify a shape in-place (e.g.,
 * unifyFaces).
 */
export function invalidateShapeCache(shape: AnyShape<Dimension>): void {
  disposeCacheEntry(shape.wrapped);
}

// ---------------------------------------------------------------------------
// Cached topology extractors
// ---------------------------------------------------------------------------

/** Get all edges of a shape as branded Edge handles. Results are cached per shape. */
export function getEdges(shape: Shape3D): Edge[];
export function getEdges<D extends Dimension>(shape: AnyShape<D>): Edge<D>[];
export function getEdges<D extends Dimension>(shape: AnyShape<D>): Edge<D>[] {
  const cache = getOrCreateCache(shape);
  if (cache.edges) return cache.edges as Edge<D>[];
  const edges = castSubShapes<Edge<D>>(shape.wrapped, 'edge');
  cache.edges = edges;
  return edges;
}

/**
 * Get all faces of a shape. Results are cached per shape.
 *
 * Returns `Face[]` — use `isOrientedFace()` or `orientedFace()` to narrow
 * individual faces to `OrientedFace` when the orientation guarantee is needed.
 */
export function getFaces(shape: Shape3D): Face[];
export function getFaces<D extends Dimension>(shape: AnyShape<D>): Face<D>[];
export function getFaces<D extends Dimension>(shape: AnyShape<D>): Face<D>[] {
  const cache = getOrCreateCache(shape);
  if (cache.faces) return cache.faces as Face<D>[];
  const faces = castSubShapes<Face<D>>(shape.wrapped, 'face');
  cache.faces = faces;
  return faces;
}

/** Get all wires of a shape as branded Wire handles. Results are cached per shape. */
export function getWires(shape: Shape3D): Wire[];
export function getWires<D extends Dimension>(shape: AnyShape<D>): Wire<D>[];
export function getWires<D extends Dimension>(shape: AnyShape<D>): Wire<D>[] {
  const cache = getOrCreateCache(shape);
  if (cache.wires) return cache.wires as Wire<D>[];
  const wires = castSubShapes<Wire<D>>(shape.wrapped, 'wire');
  cache.wires = wires;
  return wires;
}

/** Get all vertices of a shape as branded Vertex handles. Results are cached per shape. */
export function getVertices(shape: Shape3D): Vertex[];
export function getVertices<D extends Dimension>(shape: AnyShape<D>): Vertex<D>[];
export function getVertices<D extends Dimension>(shape: AnyShape<D>): Vertex<D>[] {
  const cache = getOrCreateCache(shape);
  if (cache.vertices) return cache.vertices as Vertex<D>[];
  const vertices = castSubShapes<Vertex<D>>(shape.wrapped, 'vertex');
  cache.vertices = vertices;
  return vertices;
}

/**
 * Get all solids of a shape as branded Solid handles. Results are cached per shape.
 *
 * Booleans (`cut`/`fuse`/`fuseAll`), `chamfer`/`fillet`, and some sweeps return a
 * `Compound` wrapping the solid(s); use this to unwrap them without reaching into
 * the kernel. Returns `[]` for shapes with no solids (wires, bare faces, shells).
 */
export function getSolids(shape: AnyShape<Dimension>): Solid[] {
  const cache = getOrCreateCache(shape);
  if (cache.solids) return cache.solids;
  const solids = castSubShapes<Solid>(shape.wrapped, 'solid');
  cache.solids = solids;
  return solids;
}

/** Get all shells of a shape as branded Shell handles. Results are cached per shape. */
export function getShells(shape: AnyShape<Dimension>): Shell[] {
  const cache = getOrCreateCache(shape);
  if (cache.shells) return cache.shells;
  const shells = castSubShapes<Shell>(shape.wrapped, 'shell');
  cache.shells = shells;
  return shells;
}

/** Get all compsolids of a shape as branded CompSolid handles. Results are cached per shape. */
export function getCompSolids(shape: AnyShape<Dimension>): CompSolid[] {
  const cache = getOrCreateCache(shape);
  if (cache.compSolids) return cache.compSolids;
  const compSolids = castSubShapes<CompSolid>(shape.wrapped, 'compsolid');
  cache.compSolids = compSolids;
  return compSolids;
}

// ---------------------------------------------------------------------------
// Lazy topology iterators (generators)
// ---------------------------------------------------------------------------

/**
 * Yield each sub-shape as a branded handle. The end of the loop frees the ones that it did not reach,
 * and so does the garbage collector when the caller drops the iterator.
 */
function iterOwned<T extends AnyShape<Dimension>>(
  shape: AnyShape<Dimension>,
  type: ShapeType
): Generator<T> {
  const kernel = getKernel();
  const items = kernel.iterShapes(shape.wrapped, type).reverse();
  // Manifold lists the input itself when it has this type, and the caller frees each item.
  items.forEach((item, i) => {
    if (item === shape.wrapped) items[i] = kernel.copyShape(item);
  });
  const rest = {
    delete: () => {
      for (const item of items.splice(0)) kernel.dispose(item);
    },
  };
  function* takeEach(): Generator<T> {
    try {
      while (items.length > 0) yield castResultShapeWithKnownType(items.pop(), type) as T;
    } finally {
      unregisterFromCleanup(rest);
      rest.delete();
    }
  }
  const iterator = takeEach();
  registerForCleanup(iterator, rest);
  return iterator;
}

/** Lazily iterate edges of a shape, yielding branded Edge handles one at a time. */
export function iterEdges(shape: Shape3D): Generator<Edge>;
export function iterEdges<D extends Dimension>(shape: AnyShape<D>): Generator<Edge<D>>;
export function* iterEdges<D extends Dimension>(shape: AnyShape<D>): Generator<Edge<D>> {
  yield* iterOwned<Edge<D>>(shape, 'edge');
}

/** Lazily iterate faces of a shape, yielding branded Face handles one at a time. */
export function iterFaces(shape: Shape3D): Generator<Face>;
export function iterFaces<D extends Dimension>(shape: AnyShape<D>): Generator<Face<D>>;
export function* iterFaces<D extends Dimension>(shape: AnyShape<D>): Generator<Face<D>> {
  yield* iterOwned<Face<D>>(shape, 'face');
}

/** Lazily iterate wires of a shape, yielding branded Wire handles one at a time. */
export function iterWires(shape: Shape3D): Generator<Wire>;
export function iterWires<D extends Dimension>(shape: AnyShape<D>): Generator<Wire<D>>;
export function* iterWires<D extends Dimension>(shape: AnyShape<D>): Generator<Wire<D>> {
  yield* iterOwned<Wire<D>>(shape, 'wire');
}

/** Lazily iterate vertices of a shape, yielding branded Vertex handles one at a time. */
export function iterVertices(shape: Shape3D): Generator<Vertex>;
export function iterVertices<D extends Dimension>(shape: AnyShape<D>): Generator<Vertex<D>>;
export function* iterVertices<D extends Dimension>(shape: AnyShape<D>): Generator<Vertex<D>> {
  yield* iterOwned<Vertex<D>>(shape, 'vertex');
}

/** Lazily iterate solids of a shape, yielding branded Solid handles one at a time. */
export function* iterSolids(shape: AnyShape<Dimension>): Generator<Solid> {
  yield* iterOwned<Solid>(shape, 'solid');
}

/** Lazily iterate shells of a shape, yielding branded Shell handles one at a time. */
export function* iterShells(shape: AnyShape<Dimension>): Generator<Shell> {
  yield* iterOwned<Shell>(shape, 'shell');
}

/** Lazily iterate compsolids of a shape, yielding branded CompSolid handles one at a time. */
export function* iterCompSolids(shape: AnyShape<Dimension>): Generator<CompSolid> {
  yield* iterOwned<CompSolid>(shape, 'compsolid');
}

// ---------------------------------------------------------------------------
// Bounding box
// ---------------------------------------------------------------------------

/** Bounding box as a plain object. */
export interface Bounds3D {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly zMin: number;
  readonly zMax: number;
}

/** Get the axis-aligned bounding box of a shape. Cached per shape. */
export function getBounds(shape: AnyShape<Dimension>): Bounds3D {
  const cache = getOrCreateCache(shape);
  if (cache.bounds) return cache.bounds;
  const { min, max } = getKernel().boundingBox(shape.wrapped);
  const bounds: Bounds3D = {
    xMin: min[0],
    xMax: max[0],
    yMin: min[1],
    yMax: max[1],
    zMin: min[2],
    zMax: max[2],
  };
  cache.bounds = bounds;
  return bounds;
}

// ---------------------------------------------------------------------------
// Cached shape kind
// ---------------------------------------------------------------------------

/** Get the topological kind of a shape. Cached per shape via shapeTypeCache. */
export function getCachedShapeKind(shape: AnyShape<Dimension>): ShapeKind {
  return getOrQueryType(getKernel(), shape.wrapped);
}

/** Get the kernel surface type of a face. Cached per face (shapes are immutable). */
export function getCachedSurfaceType(face: Face<Dimension>): SurfaceType {
  const cache = getOrCreateCache(face);
  if (cache.surfaceType !== undefined) return cache.surfaceType;
  const surfType = getKernel().surfaceType(face.wrapped);
  cache.surfaceType = surfType;
  return surfType;
}

/** Get whether a shape is valid. Cached per shape (shapes are immutable). */
export function getCachedIsValid(shape: AnyShape<Dimension>): boolean {
  const cache = getOrCreateCache(shape);
  if (cache.isValid !== undefined) return cache.isValid;
  const valid = getKernel().isValid(shape.wrapped);
  cache.isValid = valid;
  return valid;
}

// ---------------------------------------------------------------------------
// Shape description
// ---------------------------------------------------------------------------

/** A summary of a shape's topology, geometry, and validity. */
export interface ShapeDescription {
  readonly kind: ShapeKind;
  readonly faceCount: number;
  readonly edgeCount: number;
  readonly wireCount: number;
  readonly vertexCount: number;
  readonly valid: boolean;
  readonly bounds: Bounds3D;
}

/** Get a quick summary of a shape for debugging and inspection. */
export function describe(shape: AnyShape<Dimension>): ShapeDescription {
  return {
    kind: getCachedShapeKind(shape),
    // Count-only: subShapeCount avoids allocating (and caching) a handle per
    // sub-shape just to read `.length`.
    faceCount: subShapeCount(shape, 'face'),
    edgeCount: subShapeCount(shape, 'edge'),
    wireCount: subShapeCount(shape, 'wire'),
    vertexCount: subShapeCount(shape, 'vertex'),
    valid: getCachedIsValid(shape),
    bounds: getBounds(shape),
  };
}

// ---------------------------------------------------------------------------
// Vertex position
// ---------------------------------------------------------------------------

/** Get the position of a vertex as a Vec3 tuple. */
export function vertexPosition(vertex: Vertex): Vec3 {
  return getKernel().vertexPosition(vertex.wrapped);
}
