Add a new method to the kernel abstraction layer.

## Workflow

1. Ask the user what kernel capability is needed and why
2. Read `src/kernel/interfaces/index.ts` (it composes `KernelAdapter`), the interface file for the domain in the same directory, the relevant `*Ops.ts`, and the four adapters: `occt/defaultAdapter.ts`, `occtWasm/occtWasmAdapter.ts`, `brepkit/brepkitAdapter.ts`, and `manifold/manifoldAdapter.ts`
3. Read `.claude/skills/kernel-abstraction/references/adapter-wiring.md`. It shows one method in all four adapters

## Implementation Steps

1. **Declare the method** in the matching file in `src/kernel/interfaces/`, or in `src/kernel/kernel2dTypes.ts` for a 2D method. Do not add it to `src/kernel/types.ts`, which only exports `KernelAdapter` again
   - Use `KernelShape` for shape handles and `KernelType` for other kernel objects (both from `src/kernel/types.ts`). Branded types are Layer 1, so the kernel cannot import them
   - Return a handle or a plain JS value; Layer 2 wraps in `Result`
   - Make the method optional (`?`) only if its caller has a fallback, as `gridPattern` in `src/operations/patternFns.ts` has
2. **Implement in `*Ops.ts`** in the directory of each adapter
   - Receives the raw kernel instance as a parameter (not via `getKernel()`)
   - All kernel methods are synchronous
   - Handle OCCT enum values: `typeof val === 'number' ? val : Number(val?.value ?? val)`
3. **Wire in the occt, brepkit, and manifold adapters**: add the method to the object that a `make*Ops()` factory returns. In occt and brepkit, also add its name to the type list of the factory (`satisfies Pick<KernelAdapter, ...>`). For a 2D method in manifold, add its name to `KERNEL_2D_METHODS` in `manifold/kernel2dOps.ts`
   - For a manifold method that makes a shape, record an op-graph node with `makeNode('<op>', params, inputs)`. Put in `params` each value that the replay needs
   - If `<op>` is a new name and OCCT can make the same shape exactly, add the name in two places:
     - `REPLAYABLE_OPS` in `manifold/helpers.ts`. Without it, the shape and each shape that is built from it are not replayable. Their STEP export is a faceted approximation
     - `HANDLERS` in `manifold/replay.ts`, with a handler that makes the shape on the OCCT kernel. Without it, the replay throws
   - Do not add an operation that has no exact B-rep equivalent, such as a mesh import. The note above `REPLAYABLE_OPS` names these operations
4. **Wire in `occtWasmAdapter.ts`**: add a class method that calls the `*Ops` function
5. **Add a stub** for each kernel that does not support a required method. The stub throws `UnsupportedKernelOperationError` (`src/kernel/unsupported.ts`), because Layer 2 looks for that error. Never return an incorrect result
   - occt: `makeBrepkitOnlyStubs()` in `occt/defaultAdapter.ts` throws it
   - occt-wasm: `notImplemented('<name>')` in `occtWasmAdapter.ts` throws it
   - brepkit and manifold: throw it in the method. Do not use `notImplemented()` from `manifold/helpers.ts`, which throws a plain `Error`
6. **Search for the method name in `src/kernel/`**. For a required method, do not continue until the search finds it in the directories of all four adapters
7. **Use in Layer 2+** via `getKernel().methodName()`; never import `*Ops` directly outside kernel

Tests go through Layer 2 functional API, not by testing `*Ops` directly.
