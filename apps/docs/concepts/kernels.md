---
title: Kernels and withKernel
description: 'How brepjs swaps geometry kernels behind a single API. Pick OpenCascade or brepkit, switch with one line, run both side by side.'
---

# Kernels and withKernel

brepjs is not married to OpenCascade. The library sits behind a small abstraction (the `KernelAdapter` interface) that lets multiple WASM-based geometry kernels back the same API. Today there are three: OpenCascade (production), brepkit (beta, written in Rust), and Manifold (experimental, a mesh kernel for previews). This chapter explains how to pick one, how to swap, and what `withKernel(...)` does for advanced use cases.

## The kernels

| Kernel          | Status       | Backend               | Install        | Strengths                                                          |
| --------------- | ------------ | --------------------- | -------------- | ------------------------------------------------------------------ |
| **OpenCascade** | Production   | C++ via Emscripten    | `occt-wasm`    | Mature, complete operation set, STEP/IGES, decades of CAD heritage |
| **brepkit**     | Beta         | Rust via wasm-bindgen | `brepkit-wasm` | Smaller, faster, simpler API surface, no JS heritage               |
| **Manifold**    | Experimental | C++ via Emscripten    | `manifold-3d`  | Fast mesh booleans; exact results need an OpenCascade kernel       |

occt-wasm (OpenCascade compiled to WebAssembly) is the default kernel. `brepjs-opencascade` is an older OpenCascade build with the ID `'occt'`. It is deprecated. brepkit is a drop-in alternative for environments where binary size or performance matters more than the long tail of operations OpenCascade supports.

`init()` does not load Manifold. Mesh booleans run on Manifold, and exact operations such as STEP export run on an OpenCascade kernel, so you register both. Use this order:

1. Register an OpenCascade kernel, for example with `await init()` and `occt-wasm` installed. It becomes the default kernel, because it is the first one registered.
2. Load the `manifold-3d` module (version 3 or 4), call `setup()` on it, and then call `initFromManifold(module)`. Without `setup()`, the first shape operation throws.
3. Create and export the Manifold shapes inside `withKernel('manifold', ...)`.

If you register only Manifold, `exportSTEP` returns an error. A later `init()` call does not help, because it loads nothing after a kernel is registered.

## Selecting a kernel at init

There are three init paths from [Install & Initialize](../getting-started/install). Each picks a kernel:

| Init style                                                | Kernel chosen                                                            |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| `import 'brepjs/quick'`                                   | Whatever's installed; prefers `occt-wasm`                                |
| `await init()`                                            | Auto-detect: `occt-wasm`, then `brepjs-opencascade`, then `brepkit-wasm` |
| `OcctKernel.init(); registerKernel('occt-wasm', adapter)` | OpenCascade (occt-wasm) explicitly                                       |

For brepkit explicitly:

<!-- @no-test -->

```typescript
import { BrepKernel } from 'brepkit-wasm';
import { registerKernel, BrepkitAdapter, withKernel } from 'brepjs';

const bk = new BrepKernel();
registerKernel('brepkit', new BrepkitAdapter(bk));

withKernel('brepkit', () => {
  // brepjs operations here run against brepkit
});
```

After `registerKernel`, the kernel is available globally; `withKernel(id, fn)` switches the active kernel inside a synchronous block.

## `withKernel`: switching mid-program

If you've registered multiple kernels (the typical use case is testing or A/B comparison), `withKernel(id, fn)` runs `fn` with that kernel active:

<!-- @no-test -->

```typescript
import { withKernel, box, measureVolume } from 'brepjs';

const occtVolume = withKernel('occt-wasm', () => measureVolume(box(10, 10, 10)));
const brepkitVolume = withKernel('brepkit', () => measureVolume(box(10, 10, 10)));
console.log({ occtVolume, brepkitVolume });
```

The active kernel reverts when `fn` returns. Outside `withKernel`, the default kernel (the first one registered) is used.

### Sync only: the trap

`withKernel` is **synchronous**. An async callback runs against the requested kernel only until its first `await`; `withKernel` then throws because the callback returned a Promise, and the rest of the callback runs against the default kernel:

<!-- @no-test -->
<!-- @fragment -->

```typescript
// WRONG: second await runs against whichever kernel is "current",
// not necessarily 'brepkit'.
withKernel('brepkit', async () => {
  await someAsyncOp();
  await anotherAsyncOp(); // may use the wrong kernel
});

// CORRECT: for async work, use getKernel() directly.
import { getKernel } from 'brepjs';

const k = getKernel('brepkit');
await someAsyncOpWith(k);
await anotherAsyncOpWith(k);
```

This is a real footgun. The pattern checker (`npm run check:patterns`) flags `async withKernel(...)` callbacks. Production code that needs both kernels and async should use `getKernel(id)` directly and pass it through.

## Why have a kernel abstraction?

Three reasons:

1. **Future-proofing.** brepkit may eventually replace the OpenCascade-based default. The abstraction means user code doesn't change when that happens.
2. **Testing.** The same test suite runs against every kernel. CI runs it on `occt-wasm` and on brepkit, and most of it on Manifold. `npm test` runs `occt-wasm`; the other adapters run via `npm run test:occt`, `npm run test:brepkit`, and `npx vitest run --project manifold`. Bugs that show in one kernel and not the other surface when you compare the runs.
3. **Custom kernels.** If you have your own geometry library, you can implement `KernelAdapter` and plug it in. See [Writing a Custom Kernel](../extending/custom-kernel).

The kernel interface is intentionally minimal: only the methods brepjs actually calls. New methods are added when new operations are added; the interface is segregated by concern (booleans, mesh, IO, etc.) so partial-conformance kernels are possible.

## What "the active kernel" actually means

A handful of brepjs functions call `getKernel()` to dispatch:

```typescript
// Internal: not user-facing.
function measureVolume(s: Shape3D): Result<number> {
  return ok(getKernel().volume(s.wrapped));
}
```

`getKernel()` returns the current kernel (or throws if none is registered). User code never calls it directly; the dispatch is hidden inside the library. You only encounter the kernel system when you choose to switch (`withKernel`) or when you write a custom adapter.

## When you might not need this chapter

If you install `occt-wasm`, run `import 'brepjs/quick'`, and never think about kernels again, that's fine; that's the intended path for 90% of users. This chapter exists for the other 10%: people writing kernel adapters, dual-kernel test suites, or apps that need to compare results between kernels.

## Next steps

- [Tolerance and Validity](./tolerance): what `BRepCheck` validates and how tolerance interacts with kernels
- [Writing a Custom Kernel](../extending/custom-kernel): implementing `KernelAdapter` for your own backend
- [Kernel Conformance Suite](../extending/conformance): verifying a custom kernel against the brepjs test suite
