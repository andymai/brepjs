import type { KernelAdapter, KernelInstance } from './types.js';
import type { Kernel2DCapability } from './kernel2dTypes.js';
import { OCCT_KERNEL_IDS, type KernelCapabilities } from './capabilities.js';
import type { QualityLevel } from './quality.js';
import { currentQuality, setQualityState } from './quality.js';
import { supportsKernel2D } from './kernel2dTypes.js';
import { DefaultAdapter } from './occt/defaultAdapter.js';
import { BrepkitAdapter } from './brepkit/brepkitAdapter.js';
import { ManifoldAdapter } from './manifold/manifoldAdapter.js';
import { OcctWasmAdapter } from './occtWasm/occtWasmAdapter.js';
import { importOptionalBackend } from './optionalBackend.js';
import { resetMeasureDetectionCache } from './occt/measureOps.js';
import { resetTransformDetectionCache } from './occt/transformOps.js';
import { resetBooleanBatchDetectionCache } from './occt/booleanBatchOps.js';
import { resetLoftBatchDetectionCache, resetExtrudeBatchDetectionCache } from './occt/sweepOps.js';
import {
  resetShellBatchDetectionCache,
  resetFilletBatchDetectionCache,
} from './occt/modifierOps.js';
// resetPerformanceStats is exported but not called in initFromOC — users control their own stats lifecycle

// ---------------------------------------------------------------------------
// Kernel registry — supports multiple kernels for gradual migration
// ---------------------------------------------------------------------------

const _kernels = new Map<string, KernelAdapter>();
let _defaultKernelId: string | null = null;
let _cachedDefault: KernelAdapter | null = null;
let _loading: Promise<string> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- WASM module type gap
type ManifoldModule = any;

/** Initialise and register the manifold kernel from a loaded manifold-3d module. */
export function initFromManifold(module: ManifoldModule): void {
  const adapter = new ManifoldAdapter(module);
  registerKernel('manifold', adapter);
}

export function registerKernel(id: string, adapter: KernelAdapter): void {
  _kernels.set(id, adapter);
  if (!_defaultKernelId) _defaultKernelId = id;
  if (id === _defaultKernelId) _cachedDefault = adapter;
}

/**
 * Return a kernel adapter by id, or the default kernel if no id is given.
 *
 * @throws If no kernel has been registered via {@link registerKernel} or {@link initFromOC}.
 */
export function getKernel(id?: string): KernelAdapter {
  if (!id && _cachedDefault) return _cachedDefault;

  const targetId = id ?? _defaultKernelId;
  if (!targetId) {
    throw new Error(
      'brepjs kernel not initialized. Call initFromOC() or registerKernel() before using the library.'
    );
  }
  const kernel = _kernels.get(targetId);
  if (!kernel) {
    throw new Error(`brepjs: kernel '${targetId}' is not registered.`);
  }
  return kernel;
}

/**
 * Return the default kernel narrowed to {@link Kernel2DCapability}.
 *
 * @throws If the kernel does not support 2D operations.
 */
export function getKernel2D(id?: string): KernelAdapter & Kernel2DCapability {
  const kernel = getKernel(id);
  if (!supportsKernel2D(kernel)) {
    throw new Error('brepjs: current kernel does not support 2D operations.');
  }
  return kernel;
}

/**
 * Return the id of the currently active default kernel, or `null` if none is
 * registered yet. Useful for code that needs a stable identifier (e.g.
 * cache keys) but doesn't want to ship the actual adapter.
 */
export function getActiveKernelId(): string | null {
  return _defaultKernelId;
}

/**
 * Run a **synchronous** function with a specific kernel as the default,
 * then restore the previous default.
 *
 * **Warning**: Do NOT pass an async function — the kernel override is
 * restored synchronously in `finally`, so any `getKernel()` call after
 * the first `await` inside `fn` would observe the wrong kernel.
 */
export function withKernel<T extends Exclude<unknown, Promise<unknown>>>(
  id: string,
  fn: () => T
): T {
  const prev = _defaultKernelId;
  _defaultKernelId = id;
  _cachedDefault = _kernels.get(id) ?? null;
  try {
    const result = fn();
    if (result instanceof Promise) {
      throw new Error(
        'withKernel() callback returned a Promise. ' +
          'Async code must use getKernel(id) directly — ' +
          'the kernel override is restored synchronously in finally.'
      );
    }
    return result;
  } finally {
    _defaultKernelId = prev;
    // Re-lookup rather than restoring prevCached: a registerKernel() call
    // inside fn may have replaced the adapter for the original default id.
    _cachedDefault = prev ? (_kernels.get(prev) ?? null) : null;
  }
}

// ---------------------------------------------------------------------------
// Capabilities, quality tiers — route work by what a kernel *is*
// ---------------------------------------------------------------------------

/** Capabilities of a kernel (defaults to the active kernel). */
export function getKernelCapabilities(id?: string): KernelCapabilities {
  return getKernel(id).capabilities;
}

/**
 * Run `fn` at a tessellation quality level. For `build-time` kernels (Manifold)
 * the level is pushed to the kernel's global setting on enter and restored on
 * exit; for `extract-time` kernels (OCCT) it becomes the default deflection at
 * `mesh()`/export inside `fn`. Synchronous only (mirrors {@link withKernel}).
 */
export function withQuality<T extends Exclude<unknown, Promise<unknown>>>(
  level: QualityLevel,
  fn: () => T
): T {
  const prevLevel = currentQuality();
  try {
    // Inside the try so a throw from setQuality (or anywhere) still restores
    // the prior level in `finally` — no permanently-corrupted global state.
    setQualityState(level);
    getKernel().setQuality?.(level);
    const result = fn();
    if (result instanceof Promise) {
      throw new Error(
        'withQuality() callback returned a Promise. Async code must read currentQuality()/getKernel() directly.'
      );
    }
    return result;
  } finally {
    setQualityState(prevLevel);
    getKernel().setQuality?.(prevLevel);
  }
}

interface KernelTier {
  readonly kernel: string;
  readonly quality: QualityLevel;
}
const _tiers = new Map<string, KernelTier>();

/**
 * Bind a named tier to a (kernel, quality) pair — e.g. a `'preview'` tier on a
 * fast mesh kernel at `'draft'` quality, and an `'exact'` tier on an OCCT
 * kernel at `'fine'`. Lets call sites express intent (`withTier('preview', …)`)
 * instead of hard-coding a kernel id + quality knob.
 */
export function registerKernelTier(name: string, tier: KernelTier): void {
  _tiers.set(name, tier);
}

/** The (kernel, quality) a tier resolves to, or undefined if unregistered. */
export function getKernelTier(name: string): KernelTier | undefined {
  return _tiers.get(name);
}

/**
 * Run `fn` under a registered tier: switches to the tier's kernel and applies
 * its quality (both restored on exit). Composes {@link withKernel} and
 * {@link withQuality}. Throws if the tier is unregistered.
 */
export function withTier<T extends Exclude<unknown, Promise<unknown>>>(
  name: string,
  fn: () => T
): T {
  const tier = _tiers.get(name);
  if (!tier) {
    throw new Error(
      `withTier: no tier registered for "${name}". Call registerKernelTier("${name}", { kernel, quality }) first.`
    );
  }
  return withKernel(tier.kernel, () => withQuality(tier.quality, fn));
}

/** Initialise the brepjs kernel from a loaded WASM instance. */
export function initFromOC(oc: KernelInstance): void {
  _cachedDefault = registerOC(oc);
  _defaultKernelId = 'occt';
}

function registerOC(oc: KernelInstance): KernelAdapter {
  resetMeasureDetectionCache();
  resetTransformDetectionCache();
  resetBooleanBatchDetectionCache();
  resetLoftBatchDetectionCache();
  resetExtrudeBatchDetectionCache();
  resetShellBatchDetectionCache();
  resetFilletBatchDetectionCache();
  const adapter = new DefaultAdapter(oc);
  registerKernel('occt', adapter);
  return adapter;
}

/**
 * Trigger OCCT's deferred internal initialization by performing a trivial
 * geometry operation. The first OCCT call in a WASM session incurs a ~400-900ms
 * JIT penalty; calling `prewarm()` during idle time (e.g., after `init()` resolves
 * but before user interaction) moves this cost off the critical path.
 *
 * Safe to call multiple times — only the first call does work.
 *
 * @example
 * ```ts
 * await init();
 * prewarm(); // fire-and-forget during idle time
 * ```
 */
export function prewarm(): void {
  const kernel = getKernel();
  // A trivial box triggers OCCT's global constructors and JIT compilation
  // of the core geometry modules without producing visible side effects.
  const shape = kernel.makeBox(1, 1, 1);
  try {
    kernel.dispose(shape);
  } catch {
    // Swallow — prewarm is best-effort, never fail visibly
  }
}

/**
 * Auto-detect and initialise the best available kernel.
 *
 * Tries `occt-wasm` (the default kernel) first, then falls back to
 * `brepjs-opencascade`, then `brepkit-wasm`. `occt-wasm` loads via its
 * browser-safe `OcctKernel.init()` (auto-locates the `.wasm` via
 * `import.meta.url`), so no manual registration is required.
 *
 * Idempotent: if a kernel is registered and no load is in progress, a call loads
 * nothing and returns the ID of the default kernel. Calls that overlap share one
 * load. If the app registers a kernel during that load, a new call returns
 * immediately when the default kernel is exact or an OCCT kernel is registered.
 * Otherwise it waits for the load. A call after a failed load tries again.
 *
 * @returns The ID of the default kernel: `'occt-wasm'`, `'occt'`, `'brepkit'`, or
 *   the ID of a kernel that the app registered (for example `'manifold'`).
 * @throws If no kernel package loads and no kernel is registered.
 *
 * @example
 * ```ts
 * import { init, box } from 'brepjs';
 *
 * await init();
 * const myBox = box(10, 10, 10);
 * ```
 */
export async function init(): Promise<string> {
  const isReady = _loading === null || !needsExactKernel();
  if (_defaultKernelId && isReady) return _defaultKernelId;
  _loading ??= loadAvailableKernel().finally(() => {
    _loading = null;
  });
  return _loading;
}

function needsExactKernel(): boolean {
  if (OCCT_KERNEL_IDS.some((id) => _kernels.has(id))) return false;
  return !_defaultKernelId || !_kernels.get(_defaultKernelId)?.capabilities.exact;
}

// A shape handle is an id that only its own kernel can read. A kernel that the
// app registered during a load therefore stays the default. The loaded one is
// added next to a mesh kernel, which needs an OCCT one for exact results, and
// is dropped when the app does not need it.
async function loadAvailableKernel(): Promise<string> {
  const failures: Error[] = [];
  const recordFailure = (name: string, cause: unknown): void => {
    failures.push(new Error(`${name} did not load`, { cause }));
  };

  // Try occt-wasm first (the default kernel). Browser-safe: OcctKernel.init()
  // auto-locates its .wasm via import.meta.url.
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic import of optional peer
    const { OcctKernel } = (await importOptionalBackend('occt-wasm')) as any;
    const kernel = await OcctKernel.init();
    if (needsExactKernel()) registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
    else kernel[Symbol.dispose]();
    return _defaultKernelId ?? 'occt-wasm';
  } catch (e) {
    recordFailure('occt-wasm', e);
  }
  if (_defaultKernelId && !needsExactKernel()) return _defaultKernelId;

  // Fallback: brepjs-opencascade (legacy default kernel)
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic import of optional peer
    const mod = (await importOptionalBackend('brepjs-opencascade')) as any;
    const oc = await mod.default();
    if (needsExactKernel()) registerOC(oc);
    return _defaultKernelId ?? 'occt';
  } catch (e) {
    recordFailure('brepjs-opencascade', e);
  }
  if (_defaultKernelId) return _defaultKernelId;

  // Fallback: brepkit
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic import of optional peer
    const imported = (await importOptionalBackend('brepkit-wasm')) as any;
    const bk = imported.BrepKernel ? imported : imported.default;
    if (typeof bk.default === 'function') await bk.default();
    if (_defaultKernelId) return _defaultKernelId;
    registerKernel('brepkit', new BrepkitAdapter(new bk.BrepKernel()));
    return 'brepkit';
  } catch (e) {
    recordFailure('brepkit-wasm', e);
  }

  if (_defaultKernelId) return _defaultKernelId;

  throw new Error(
    'brepjs: no kernel package found. Install one of:\n' +
      '  npm install occt-wasm            (recommended, default)\n' +
      '  npm install brepjs-opencascade\n' +
      '  npm install brepkit-wasm',
    { cause: new AggregateError(failures, 'no kernel package loaded') }
  );
}

export type {
  KernelAdapter,
  KernelMeshResult,
  DistanceResult,
  KernelInstance,
  KernelInstance as OpenCascadeInstance,
  BooleanOptions,
  ShapeType,
  SurfaceType,
  ShapeOrientation,
  MeshOptions,
  KernelShape,
  KernelType,
  StepAssemblyPart,
  ShapeEvolution,
  OperationResult,
} from './types.js';

export { supportsProjection, supportsConstraintSketch } from './types.js';
export type { ProjectionCapability, ConstraintSketchCapability } from './types.js';

export type {
  ChamferDistAngleEdge,
  KernelBooleanOps,
  KernelBuilderOps,
  KernelCore,
  KernelCurveOps,
  KernelEvolutionOps,
  KernelIOOps,
  KernelMeasureOps,
  KernelMeshOps,
  KernelModifierOps,
  KernelPrimitiveOps,
  KernelRepairOps,
  KernelSurfaceOps,
  KernelSweepOps,
  KernelTopologyOps,
  KernelTransformOps,
} from './interfaces/index.js';

export { supportsKernel2D } from './kernel2dTypes.js';
export type { Kernel2DCapability, Curve2dHandle, BBox2dHandle } from './kernel2dTypes.js';

export { BrepkitAdapter } from './brepkit/brepkitAdapter.js';
export type { BrepkitHandle } from './brepkit/helpers.js';

export { OcctWasmAdapter };
export type { OcctWasmHandle } from './occtWasm/occtWasmTypes.js';
export type { OcctWasmModule, OcctKernelWasm } from './occtWasm/occtWasmTypes.js';

export { getPerformanceStats, resetPerformanceStats, perfTimer } from './perfStats.js';
export type { PerfCategory, PerformanceStats } from './perfStats.js';
