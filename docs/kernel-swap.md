# Custom Kernel Guide

brepjs is kernel-agnostic. All geometry operations go through a `KernelAdapter` interface. Four adapters are provided:

- **occt-wasm** (via `occt-wasm`), the default kernel: arena-based OCCT V8 compiled to WASM with a handle-based memory model
- **brepkit WASM** (via `brepkit-wasm`), alternative kernel in beta: [`tests/knownFailures/brepkit.json`](../tests/knownFailures/brepkit.json) lists the brepjs tests that still fail on it
- **opencascade.js** (via `brepjs-opencascade`), deprecated: the older OCCT build. `init()` and `initFromOC()` register it as `'occt'`
- **Manifold** (via `manifold-3d` 3 or 4), mesh kernel for previews: register an OCCT kernel first, because exact operations such as STEP export run on it. Then call `setup()` on the loaded module, and `initFromManifold(module)` registers it as `'manifold'`. Use it with `withKernel('manifold', fn)`. `init()` does not load it

You can also register your own kernel at runtime.

## Quick Start

```typescript
// Easiest: auto-detect and initialize the best available kernel
import { init, box } from 'brepjs';
await init(); // tries occt-wasm (default), then brepjs-opencascade, then brepkit-wasm
const myBox = box(10, 10, 10);
```

### Manual initialization

```typescript
import { OcctKernel } from 'occt-wasm';
import { registerKernel, withKernel, OcctWasmAdapter, BrepkitAdapter, box } from 'brepjs';

// Initialize the default occt-wasm kernel
const kernel = await OcctKernel.init();
registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));

// Register the brepkit kernel as an alternative (external brepkit-wasm package)
import { BrepKernel } from 'brepkit-wasm';
registerKernel('brepkit', new BrepkitAdapter(new BrepKernel()));

// Run a specific kernel temporarily
const result = withKernel('brepkit', () => {
  return box(10, 10, 10); // uses brepkit kernel
});

// Or register a fully custom kernel
registerKernel('rust', new RustAdapter(wasm));
```

## API

### `registerKernel(id, adapter)`

Register a `KernelAdapter` under a unique string ID. The first kernel registered becomes the default for all `getKernel()` calls.

### `init()`

Auto-detect and initialize the best available kernel. Tries `occt-wasm` (the default kernel) first, then `brepjs-opencascade`, then `brepkit-wasm`. Returns a `Promise<string>` with the ID of the default kernel: `'occt-wasm'`, `'occt'`, or `'brepkit'`, or the ID of a kernel that you registered first. Idempotent: when no load is in progress, a call after a kernel is registered returns the current kernel ID immediately. Calls that overlap share one load, and a call after a failed load tries again.

A mesh kernel (such as Manifold) that you register during a load does not stop that load. The mesh kernel stays the default, and `init()` registers an OCCT kernel next to it if `occt-wasm` or `brepjs-opencascade` loads. If you register the mesh kernel before you call `init()`, `init()` loads nothing.

### `BrepkitAdapter`

Adapter for the external `brepkit-wasm` WASM package. Create with `new BrepkitAdapter(brepkitWasm)` and register via `registerKernel('brepkit', adapter)`. Coverage is growing - some advanced operations may throw "not implemented".

### `OcctWasmAdapter`

Adapter for the external `occt-wasm` WASM package. This is an arena-based OCCT V8 kernel compiled to WASM: all geometry is identified by `u32` handles into the arena.

When you use occt-wasm's high-level `OcctKernel` wrapper, build the adapter with `OcctWasmAdapter.fromKernel(kernel)`:

```typescript
import { OcctKernel } from 'occt-wasm';
import { OcctWasmAdapter } from 'brepjs/kernel/occtWasm/occtWasmAdapter';

const kernel = await OcctKernel.init();
registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
```

> **Lifetime coupling.** `OcctKernel` registers itself with a `FinalizationRegistry` that deletes its raw kernel on garbage collection. An adapter that only borrows the raw kernel (`new OcctWasmAdapter(kernel.getRawModule(), kernel.getRawKernel())`) can be left pointing at freed memory once the wrapper is collected, surfacing as `BindingError: Cannot pass deleted object as a pointer of type OcctKernel*`. `fromKernel` pins the wrapper for the adapter's lifetime, so prefer it over the raw constructor whenever a wrapper exists.

The raw `new OcctWasmAdapter(Module, kernel)` constructor remains for callers that own a raw Embind kernel directly (`new Module.OcctKernel()`), which the adapter already retains.

`occt-wasm` is the default kernel and is auto-detected by `init()`; its `OcctKernel.init()` resolves its own WASM binary, so no build-tool configuration is needed. The manual `registerKernel('occt-wasm', ...)` path above is for callers that want explicit control over init timing or error handling.

`OcctWasmAdapter` is exported from the `brepjs` root:

```typescript
import { OcctWasmAdapter } from 'brepjs';
```

> **Migration note (occt-wasm default flip).** The re-exported `OcctKernelOwner`
> interface now types its `getRawModule()` / `getRawKernel()` accessors as
> `unknown` instead of the concrete `OcctWasmModule` / `OcctKernelWasm`. This
> mirrors occt-wasm's published `.d.ts`, which under-declares the raw Embind
> surface. The runtime objects are unchanged. Callers that only pass an
> `OcctKernel` wrapper into `OcctWasmAdapter.fromKernel(kernel)` need no changes
> (and any existing `kernel as unknown as Parameters<typeof OcctWasmAdapter.fromKernel>[0]`
> workaround can be removed). Callers that read the raw module or kernel through
> the interface directly must add their own cast to the concrete type.

### `withKernel(id, fn)`

Run a **synchronous** function with a different kernel as the default, then restore the previous default. Do not pass async functions - the kernel override is restored in `finally`.

### `getKernel(id?)`

Returns the kernel adapter for the given ID, or the default kernel. Used internally by all brepjs operations. You rarely need to call this directly.

## Writing a KernelAdapter

`KernelAdapter` (`src/kernel/interfaces/index.ts`) combines the interfaces in `src/kernel/interfaces/` with `Kernel2DCapability` (`src/kernel/kernel2dTypes.ts`):

| Category               | File                  | Examples                                                  |
| ---------------------- | --------------------- | --------------------------------------------------------- |
| Identity and lifecycle | `core.ts`             | `oc`, `kernelId`, `capabilities`, `dispose`, `checkpoint` |
| Primitives             | `primitiveOps.ts`     | `makeBox`, `makeCylinder`, `makeSphere`                   |
| Shape construction     | `builderOps.ts`       | `makeVertex`, `makeEdge`, `makeWire`, `makeFace`          |
| Boolean operations     | `booleanOps.ts`       | `fuse`, `cut`, `intersect`, `section`                     |
| Sweeps                 | `sweepOps.ts`         | `extrude`, `revolve`, `loft`, `sweep`                     |
| Modifiers              | `modifierOps.ts`      | `fillet`, `chamfer`, `shell`, `offset`                    |
| Transforms             | `transformOps.ts`     | `translate`, `rotate`, `mirror`, `scale`                  |
| History tracking       | `evolutionOps.ts`     | `fuseWithHistory`, `translateWithHistory`                 |
| Meshing                | `meshOps.ts`          | `mesh`, `meshEdges`                                       |
| File I/O               | `ioOps.ts`            | `exportSTEP`, `importSTL`, `toBREP`, `fromBREP`           |
| Measurement            | `measureOps.ts`       | `volume`, `area`, `length`, `boundingBox`                 |
| Topology queries       | `topologyOps.ts`      | `iterShapes`, `shapeType`, `hashCode`, `isNull`, `isSame` |
| Curve queries          | `curveOps.ts`         | `curveType`, `curvePointAtParam`, `curveIsClosed`         |
| Surface queries        | `surfaceOps.ts`       | `surfaceType`, `surfaceNormal`, `uvBounds`                |
| Validation and repair  | `repairOps.ts`        | `isValid`, `healSolid`, `fixShape`                        |
| 2D geometry            | `../kernel2dTypes.ts` | `makeLine2d`, `trimCurve2d`, `intersectCurves2d`          |

A member with `?` in its declaration is optional. TypeScript requires each other member, and that includes the 2D methods. If your kernel cannot do an operation, throw an error from that method. Do not return an incorrect result.

### Minimal Skeleton

```typescript
import { EXACT_BREP_CAPABILITIES } from 'brepjs';
import type { KernelAdapter, ShapeType } from 'brepjs';

type KernelShape = Parameters<KernelAdapter['volume']>[0]; // not exported from the brepjs root

class MyKernel implements KernelAdapter {
  readonly oc = null; // raw WASM instance (used internally by some adapters, can be null)
  readonly kernelId = 'my-kernel';
  readonly capabilities = EXACT_BREP_CAPABILITIES; // for an exact B-rep kernel; a mesh kernel declares its own

  // --- Shape construction ---
  makeBox(width: number, height: number, depth: number): KernelShape {
    return this.rustWasm.make_box(width, height, depth);
  }

  // --- Topology queries ---
  shapeType(shape: KernelShape): ShapeType {
    return this.rustWasm.shape_type(shape); // return 'solid', 'face', etc.
  }

  hashCode(shape: KernelShape, upperBound: number): number {
    return this.rustWasm.hash_code(shape, upperBound);
  }

  isNull(shape: KernelShape): boolean {
    return this.rustWasm.is_null(shape);
  }

  isSame(a: KernelShape, b: KernelShape): boolean {
    return this.rustWasm.is_same(a, b);
  }

  // --- Measurement ---
  volume(shape: KernelShape): number {
    return this.rustWasm.volume(shape);
  }

  // --- Lifecycle ---
  dispose(handle: { delete(): void }): void {
    handle.delete();
  }

  // ... implement remaining methods from KernelAdapter interface
}
```

### Shape Handle Contract

`KernelShape` is typed as `any` - your kernel decides what a "shape" is internally. It could be:

- A pointer into a WASM linear memory arena
- An integer handle/index into a shape table
- A serialized blob
- A JavaScript object wrapping native data

The only contract: **Layer 2+ code never calls methods on shape handles**. It only passes them back to `getKernel()` methods. This is enforced by an ESLint rule (`no-restricted-syntax`) that bans `x.wrapped.method()` calls outside `src/kernel/`.

### What Must Each Method Return?

All kernel methods return **plain JavaScript values** - never raw kernel objects:

- Points → `[number, number, number]` tuples
- Booleans → `boolean`
- Measurements → `number`
- Shape queries → string unions (`'solid' | 'face' | ...`)
- New shapes → opaque `KernelShape` handles

This ensures Layer 2+ code is completely kernel-agnostic.

## Testing a Custom Kernel

Run the existing test suite against your kernel:

```typescript
import { registerKernel } from 'brepjs';

// Replace the default kernel before tests run
registerKernel('test', myKernelAdapter);

// Run: npx vitest run
// The full suite should pass with your kernel
```

## Multi-Kernel Testing

brepjs tests can run against each adapter (occt-wasm, opencascade.js, brepkit, and Manifold); CI runs the occt-wasm, brepkit and Manifold projects. The vitest projects come from the kernel list in `tests/helpers/kernelRegistry.ts`:

```typescript
// vitest.config.ts (simplified)
import { kernelConfigs } from './tests/helpers/kernelRegistry.js';

export default defineConfig({
  test: {
    // One project for each kernel ID: occt, brepkit, occt-wasm, manifold
    projects: kernelConfigs.map((k) => ({
      extends: true,
      test: { name: k.id, env: { TEST_KERNEL: k.id } },
    })),
  },
});
```

The test setup reads `TEST_KERNEL` and initializes the correct adapter. See `tests/helpers/kernelInit.ts` for the full implementation covering all four adapters.

### Running tests against a specific kernel

```bash
# Run changed tests on the default occt-wasm project
npm run test

# Run a single kernel
npx vitest run --project occt
npx vitest run --project brepkit
npx vitest run --project occt-wasm
npx vitest run --project manifold

# Run a single test file on all kernels
npx vitest run tests/booleanFns.test.ts
```

Some tests are kernel-specific (e.g., tests for OCCT-only or brepkit-only features). These are listed in `tests/helpers/kernelRegistry.ts` under each kernel's `excludeTests`. See the [Kernel Conformance Matrix](./kernel-conformance.md) for a detailed breakdown of feature parity across all four adapters.

### Testing your custom kernel

To test a custom kernel, add an entry to `tests/helpers/kernelRegistry.ts` (which generates the vitest project and its `TEST_KERNEL`), then add a branch for it in `tests/helpers/kernelInit.ts`.

## Architecture Reference

See [Architecture](./architecture.md) for the full layer diagram and how the kernel fits into the boundary system.
