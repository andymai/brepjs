/**
 * Resource disposal system using Symbol.dispose (TC39 Explicit Resource Management).
 *
 * All kernel handles are wrapped in disposable objects:
 *   using solid = createSolid(ocShape);
 *   // auto-disposed at end of scope
 *
 * FinalizationRegistry serves as a safety net for handles not explicitly disposed.
 */

import type { KernelShape } from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import { getKernel } from '@/kernel/index.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { BrepError } from './errors.js';
import type { Result } from './result.js';

// ---------------------------------------------------------------------------
// Symbol.dispose polyfill — Safari and older browsers lack the well-known
// symbol. esbuild's `using` transform falls back to Symbol.for("Symbol.dispose"),
// but [Symbol.dispose]() property keys use the raw symbol. This polyfill
// bridges the gap so both resolve to the same key.  (#326)
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- patching global Symbol
const S = Symbol as any;
S.dispose ??= Symbol.for('Symbol.dispose');
S.asyncDispose ??= Symbol.for('Symbol.asyncDispose');

// ---------------------------------------------------------------------------
// Deletable interface (same as before)
// ---------------------------------------------------------------------------

/** Any object that can be cleaned up by calling `delete()` (kernel WASM objects). */
export interface Deletable {
  delete: () => void;
}

// ---------------------------------------------------------------------------
// FinalizationRegistry safety net
// ---------------------------------------------------------------------------

interface GlobalWithRegistry {
  FinalizationRegistry?: typeof FinalizationRegistry;
}

const globalWithRegistry = globalThis as GlobalWithRegistry;

if (!globalWithRegistry.FinalizationRegistry) {
  console.warn('brepjs: FinalizationRegistry unavailable — garbage collection will not work');
  globalWithRegistry.FinalizationRegistry = class NoOpFinalizationRegistry {
    register(_target: object, _heldValue: unknown, _unregisterToken?: object): void {
      // no-op
    }

    unregister(_unregisterToken: object): boolean {
      return false;
    }
  } as unknown as typeof FinalizationRegistry;
}

// ---------------------------------------------------------------------------
// DisposalStats — lightweight resource tracking for debugging WASM leaks
// ---------------------------------------------------------------------------

/** Statistics about WASM handle lifecycle. Zero overhead when not queried. */
export interface DisposalStats {
  /** Number of handles currently alive (not disposed). */
  liveHandles: number;
  /** Peak number of simultaneously live handles. */
  peakHandles: number;
  /** Number of handles reclaimed by FinalizationRegistry (GC safety net). */
  gcCollected: number;
  /** Number of DisposalScope objects created. */
  scopeEnters: number;
  /** Number of DisposalScope `[Symbol.dispose]()` calls. */
  scopeExits: number;
}

const _stats: DisposalStats = {
  liveHandles: 0,
  peakHandles: 0,
  gcCollected: 0,
  scopeEnters: 0,
  scopeExits: 0,
};

/** Get a snapshot of current disposal statistics. */
export function getDisposalStats(): Readonly<DisposalStats> {
  return { ..._stats };
}

/** Reset all disposal statistics to zero. */
export function resetDisposalStats(): void {
  _stats.liveHandles = 0;
  _stats.peakHandles = 0;
  _stats.gcCollected = 0;
  _stats.scopeEnters = 0;
  _stats.scopeExits = 0;
}

function trackHandleCreated(): void {
  _stats.liveHandles++;
  if (_stats.liveHandles > _stats.peakHandles) {
    _stats.peakHandles = _stats.liveHandles;
  }
}

function trackHandleDisposed(): void {
  _stats.liveHandles--;
}

function trackGcCollected(): void {
  _stats.gcCollected++;
  _stats.liveHandles--;
}

const registry = new FinalizationRegistry<Deletable>((heldValue) => {
  trackGcCollected();
  try {
    heldValue.delete();
  } catch {
    // Already deleted or invalid — ignore
  }
});

// ---------------------------------------------------------------------------
// Shape wrapper
// ---------------------------------------------------------------------------

/** A shape wrapper with Symbol.dispose for auto-cleanup. */
export interface ShapeHandle {
  /** The raw kernel shape handle */
  readonly wrapped: KernelShape;

  /** Manually dispose the kernel handle */
  [Symbol.dispose](): void;

  /** Alias for Symbol.dispose — required for Deletable compatibility. */
  delete(): void;

  /** Check if this handle has been disposed */
  readonly disposed: boolean;

  /**
   * Register a callback to run when this handle is disposed, before its kernel
   * slot is released. Used to release dependent resources tied to this shape's
   * lifetime (e.g. its cached sub-shape handles). Callbacks are invoked once,
   * in registration order; a callback that throws is swallowed. Registering on
   * an already-disposed handle runs the callback immediately.
   */
  onDispose(callback: () => void): void;
}

/**
 * The number of owning handles for each kernel shape. `castShape(shape.wrapped)` makes a second
 * handle for one arena slot, and the slot must stay until the program lost both.
 */
const handleCounts = new WeakMap<KernelAdapter, Map<unknown, number>>();

function handleCountsOf(kernel: KernelAdapter): Map<unknown, number> {
  let counts = handleCounts.get(kernel);
  if (!counts) handleCounts.set(kernel, (counts = new Map()));
  return counts;
}

const slotOf = (ocShape: KernelShape): unknown =>
  (ocShape as { id?: unknown } | null)?.id ?? ocShape;

/**
 * The cleanup of a handle that the program lost. This function must stay outside `createHandle()`.
 * V8 keeps one context for all inner functions of a call, so a cleanup from there also holds
 * `handle`, and a handle that its own registry entry holds is never garbage.
 */
const cleanupOf = (kernel: KernelAdapter, ocShape: KernelShape): Deletable => ({
  delete: () => {
    const counts = handleCountsOf(kernel);
    const slot = slotOf(ocShape);
    const count = counts.get(slot);
    // Without a count, another handle already disposed the shape.
    if (count === undefined) return;
    if (count > 1) {
      counts.set(slot, count - 1);
      return;
    }
    counts.delete(slot);
    kernel.dispose(ocShape);
  },
});

/** The owner of the slot of each borrowed handle. It lives as long as the borrowed handle. */
const slotOwners = new WeakMap<ShapeHandle, ShapeHandle>();

/** The errors of kernel releases that handles ignored. */
const releaseErrors = new WeakMap<ShapeHandle, unknown>();

/** Dispose a handle, and throw when its one kernel release fails. */
export function disposeOrThrow(handle: ShapeHandle): void {
  handle[Symbol.dispose]();
  if (releaseErrors.has(handle)) throw releaseErrors.get(handle);
}

/** Create a disposable shape handle. */
export function createHandle(ocShape: KernelShape): ShapeHandle {
  // Capture the owning kernel now: on the occt-wasm arena kernel a shape's own
  // `delete()` is a no-op, so the slot is only reclaimed via `kernel.dispose()`
  // (→ `k.release(id)`). Routing disposal through the kernel makes `using` free
  // the shape on every kernel except brepkit, whose `dispose` is a no-op. On
  // manifold, a handle that holds an OCCT shape (such as a face of a polygon)
  // keeps that shape. Embind kernels keep their existing `.delete()` behaviour
  // (`kernel.dispose` falls through to it). `k.release` is idempotent, so overlap
  // with `disposeResultShape`/`disposeDowncastSource` is safe.
  const kernel = getKernel();
  const counts = handleCountsOf(kernel);
  const slot = slotOf(ocShape);
  let disposed = false;
  let onDisposeCallbacks: (() => void)[] | undefined;

  const runOnDispose = () => {
    if (!onDisposeCallbacks) return;
    for (const cb of onDisposeCallbacks) {
      try {
        cb();
      } catch {
        // A dependent-cleanup failure must not abort disposal.
      }
    }
    onDisposeCallbacks = undefined;
  };

  const dispose = () => {
    if (!disposed) {
      disposed = true;
      trackHandleDisposed();
      registry.unregister(handle);
      // Release dependents (e.g. cached sub-shapes) before this slot goes.
      runOnDispose();
      counts.delete(slot);
      try {
        kernel.dispose(ocShape);
      } catch (cause) {
        // Already deleted — ignore
        releaseErrors.set(handle, cause);
      }
    }
  };

  const handle: ShapeHandle = {
    get wrapped() {
      if (disposed) throw new Error('Shape handle has been disposed');
      return ocShape;
    },

    get disposed() {
      return disposed;
    },

    [Symbol.dispose]() {
      dispose();
    },

    delete() {
      dispose();
    },

    onDispose(callback: () => void) {
      if (disposed) {
        callback();
        return;
      }
      (onDisposeCallbacks ??= []).push(callback);
    },
  };

  trackHandleCreated();
  counts.set(slot, (counts.get(slot) ?? 0) + 1);
  // GC safety net: route the finalizer through the kernel too, else arena slots
  // survive collection on occt-wasm.
  registry.register(handle, cleanupOf(kernel, ocShape), handle);
  return handle;
}

/**
 * Wrap a raw kernel shape as a **non-owning** handle: `wrapped` exposes the same
 * arena slot as an owning handle would, but `dispose`/`delete` are no-ops and the
 * slot is never registered with the finalizer or the stats counters.
 *
 * Use for borrowed views into another owner's slot — e.g. the topology cache's
 * adjacency handles. On occt-wasm >= 3.7.0 an identity `downcast` returns the
 * *same* slot id (not a duplicate), so branding a cache slot as an owning handle
 * would let the borrower's dispose free a slot the cache still points at. A
 * borrowed handle keeps the slot's identity (`isSame`/`hashCode` still match the
 * cache) while leaving ownership — and disposal — with the cache. The view keeps
 * `owner` from garbage collection, but it is not valid after someone disposes the
 * owner; `clone()`/`copyShape` it to outlive that.
 */
export function createBorrowedHandle(ocShape: KernelShape, owner: ShapeHandle): ShapeHandle {
  const noop = () => {};
  const view: ShapeHandle = {
    get wrapped() {
      return ocShape;
    },
    get disposed() {
      return false;
    },
    [Symbol.dispose]: noop,
    delete: noop,
    // Intentionally a no-op: a borrowed view never disposes, so a callback would
    // never fire. Tie dependent lifetimes to the owning parent's handle instead.
    onDispose: noop,
  };
  slotOwners.set(view, owner);
  return view;
}

/**
 * Run `fn` between an arena checkpoint and restore, reclaiming every slot it
 * allocates — including kernel-internal query temporaries brepjs holds no handle
 * for (e.g. `distance`/`boundingBox` scratch) — in a single `restoreCheckpoint`.
 *
 * **SAFE ONLY when `fn` returns plain data** (numbers, points, arrays): restore
 * frees *every* slot allocated after the checkpoint, so a live shape handle in
 * the return value would dangle. Use for data-returning batch analysis over many
 * bodies; never to wrap a shape builder. Inputs allocated before the call are
 * untouched (restore only frees from the mark forward), but `fn` must not query
 * their cached topology (`getFaces`, `getSolids`, adjacency): the cache keeps the
 * sub-shape handles it allocates, and the restore would leave it holding freed
 * slots.
 *
 * No-op wrapper on kernels without arena checkpoints (occt/manifold): `fn` runs
 * directly and those kernels' own disposal applies.
 */
export function withArenaCheckpoint<T>(fn: () => T): T {
  const kernel = getKernel();
  let cp: number;
  try {
    cp = kernel.checkpoint();
  } catch (e) {
    if (!isUnsupportedKernelOperationError(e)) throw e;
    return fn();
  }
  let result: T;
  try {
    result = fn();
  } catch (e) {
    // fn's error is primary: still restore, but never let a restore failure mask
    // it (a plain `finally { restore() }` would swallow the original throw).
    try {
      kernel.restoreCheckpoint(cp);
    } catch {
      /* surface fn's error instead */
    }
    throw e;
  }
  // Success path: a restore failure here is a genuine bug — let it surface.
  kernel.restoreCheckpoint(cp);
  return result;
}

// ---------------------------------------------------------------------------
// Generic kernel object wrapper
// ---------------------------------------------------------------------------

/** A disposable wrapper for any kernel object. */
export interface KernelHandle<T extends Deletable> {
  readonly value: T;
  readonly disposed: boolean;
  [Symbol.dispose](): void;
}

/** Create a disposable handle for any kernel object. */
export function createKernelHandle<T extends Deletable>(ocObj: T): KernelHandle<T> {
  let disposed = false;

  const handle: KernelHandle<T> = {
    get value() {
      if (disposed) throw new Error('kernel handle has been disposed');
      return ocObj;
    },

    get disposed() {
      return disposed;
    },

    [Symbol.dispose]() {
      if (!disposed) {
        disposed = true;
        trackHandleDisposed();
        registry.unregister(handle);
        try {
          ocObj.delete();
        } catch {
          // Already deleted
        }
      }
    },
  };

  trackHandleCreated();
  registry.register(handle, ocObj, handle);
  return handle;
}

// ---------------------------------------------------------------------------
// Scoped resource management
// ---------------------------------------------------------------------------

/** Scope for tracking multiple disposable resources. */
export class DisposalScope implements Disposable {
  private readonly handles: (() => void)[] = [];

  constructor() {
    _stats.scopeEnters++;
  }

  /** Register a resource for disposal when scope ends. */
  register<T extends Deletable>(resource: T): T {
    this.handles.push(() => {
      try {
        // A shape handle's `.delete()` is a no-op on arena kernels (occt-wasm);
        // its slot is only reclaimed through `Symbol.dispose` → `kernel.dispose`.
        // Prefer that when present, so a shape registered here is actually freed;
        // raw WASM objects (no `Symbol.dispose`) fall back to `.delete()`.
        const disposer = (resource as Partial<Disposable>)[Symbol.dispose];
        if (typeof disposer === 'function') disposer.call(resource);
        else resource.delete();
      } catch {
        // Already deleted
      }
    });
    return resource;
  }

  /** Register a disposable for disposal when scope ends. */
  track<T extends Disposable>(disposable: T): T {
    this.handles.push(() => {
      try {
        disposable[Symbol.dispose]();
      } catch {
        // Already disposed or invalid — ignore
      }
    });
    return disposable;
  }

  [Symbol.dispose](): void {
    _stats.scopeExits++;
    // Dispose in reverse order (LIFO)
    for (let i = this.handles.length - 1; i >= 0; i--) {
      this.handles[i]?.();
    }
    this.handles.length = 0;
  }
}

/** Execute a function with a disposal scope. Resources registered with the scope
 *  are automatically cleaned up when the function returns. */
export function withScope<T>(fn: (scope: DisposalScope) => T): T {
  using scope = new DisposalScope();
  return fn(scope);
}

// ---------------------------------------------------------------------------
// FinalizationRegistry helpers for non-branded wrappers (e.g. Curve2D)
// ---------------------------------------------------------------------------

/** Register `deletable` for GC cleanup when `owner` is collected. */
export function registerForCleanup(owner: object, deletable: Deletable): void {
  registry.register(owner, deletable, deletable);
}

/** Unregister a previously-registered deletable (call before manual delete). */
export function unregisterFromCleanup(deletable: Deletable): void {
  registry.unregister(deletable);
}

// ---------------------------------------------------------------------------
// Result-aware scope helpers
// ---------------------------------------------------------------------------

/**
 * Run fn inside a DisposalScope. The scope is disposed on all exit paths:
 * Ok return, Err return, and throw. Use in any function that allocates
 * kernel objects and returns Result<T>.
 *
 * ```ts
 * return withScopeResult((scope) => {
 *   const axis = scope.register(makeKernelAx1(origin, dir));
 *   return ok(castResultShape(getKernel().makeSomething(axis)) as Solid);
 * });
 * ```
 */
export function withScopeResult<T, E = BrepError>(
  fn: (scope: DisposalScope) => Result<T, E>
): Result<T, E> {
  using scope = new DisposalScope();
  return fn(scope);
}

/**
 * Async variant of withScopeResult. The scope is disposed after the
 * returned promise settles (resolved or rejected).
 */
export async function withScopeResultAsync<T, E = BrepError>(
  fn: (scope: DisposalScope) => Promise<Result<T, E>>
): Promise<Result<T, E>> {
  using scope = new DisposalScope();
  return await fn(scope);
}

// ---------------------------------------------------------------------------
// Lifecycle guard
// ---------------------------------------------------------------------------

/**
 * Returns true if the handle has not been disposed.
 * Provides a named alternative to checking `.disposed` directly.
 *
 * ```ts
 * if (!isLive(handle)) return err(validationError('DISPOSED_HANDLE', '...'));
 * ```
 */
export function isLive(handle: ShapeHandle | KernelHandle<Deletable>): boolean {
  return !handle.disposed;
}
