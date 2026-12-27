# Kernel memory models: what `.delete()` actually frees

The disposal machinery in `src/core/disposal.ts` is uniform, but the WASM-side
effect of disposing a handle depends on which kernel is active. This matters
when hunting a leak: the same `using` statement frees memory under one kernel
and is a no-op under another. Disposal discipline is still mandatory everywhere
— it is the one contract that is correct on every kernel, and it is the only
deterministic free on occt-wasm, brepjs-opencascade, and manifold.

## The two models

`using` on a branded shape calls `kernel.dispose(raw)` on every kernel. The table
shows the raw handle (`shape.wrapped`) and what that call does with it.

| Kernel                          | Raw handle                                                    | What `raw.delete()` does                 | What `kernel.dispose(raw)` does                           |
| ------------------------------- | ------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| **occt-wasm** (default)         | plain JS object `{ __occtWasm, type, id, delete: noop, ... }` | **nothing** — `delete` is `noop`         | `k.release(raw.id)` frees the arena slot                  |
| **brepjs-opencascade** (Embind) | raw `TopoDS_Shape` Embind proxy                               | genuinely frees the WASM object          | calls `raw.delete()`                                      |
| **manifold**                    | plain JS object `{ manifold, node }`                          | no such method                           | deletes the mesh and the cached B-rep of its op-node      |
| **brepkit**                     | plain JS object `{ __brepkit, type, id, delete: noop, ... }`  | nothing, except for a synthetic compound | **nothing** — only `BrepKernel.free()` releases the arena |

## occt-wasm arena details (the default)

`handle()` in `src/kernel/occtWasm/helpers.ts` builds the opaque handle. Its
`delete` field is the shared `noop` (`helpers.ts`). The entity lives in a WASM
linear-memory arena owned by the `occt-wasm` npm package's `OcctKernel`.

Freeing happens only through the adapter (`src/kernel/occtWasm/occtWasmAdapter.ts`):

```ts
dispose(h: { delete(): void }): void {
  if (isOcctWasmHandle(h)) {
    this.k.release(h.id);
  } else if (typeof h.delete === 'function') {
    h.delete();
  }
}
```

`createHandle` (`src/core/disposal.ts`) captures the kernel and calls
`kernel.dispose(ocShape)`, not `ocShape.delete()`. So `using`/`Symbol.dispose` on a
branded shape marks the JS wrapper disposed (use-after-dispose throws, stats
decrement) **and** releases the arena slot. The finalizer takes the same path.

A raw slot that no branded handle owns has no finalizer. Code that creates a raw
temporary must call `getKernel().dispose(raw)` on it, or the slot stays in the arena
until the whole `OcctKernel` is disposed or GC'd (a kernel-level
`FinalizationRegistry` inside the `occt-wasm` package).

## Embind details (brepjs-opencascade)

Here `.wrapped` is a real `TopoDS_Shape` Embind proxy. `kernel.dispose(ocShape)`
calls its `.delete()`, which frees the WASM object immediately. A missed `using` is a true leak that grows linear
memory — the `FinalizationRegistry` safety net in `disposal.ts` is the only
thing that eventually reclaims it, and only on a non-deterministic GC pass.

## Internal free of raw kernel temporaries

`*Fns.ts` code that allocates a raw kernel shape and then discards it frees it
directly with `getKernel().dispose(...)` (not `using`, because these are raw
`KernelShape`s, not branded handles). Real examples:

- `src/topology/booleanFns.ts` — discarded boolean results
- `src/operations/loftFns.ts` — temp vertices
- `src/core/validityTypes.ts` — temp validation shapes

## Embind vector temporaries always need real cleanup

`makeVecU32` / `makeVecInt` / `makeVecDouble` (`src/kernel/occtWasm/helpers.ts`)
return Embind vectors that **must** be released via `.delete()` in a `try/finally`
by the caller, on every kernel — these are not arena handles.

## Kernel-swap contract

`KernelShape` is opaque (`any`) — "a pointer into a WASM linear memory arena" or
an integer handle (`src/kernel/types.ts`; `docs/kernel-swap.md`). Layer 2+
code must never call methods on `.wrapped`; route everything through
`getKernel().method(shape.wrapped)`. See the `kernel-abstraction` skill.
