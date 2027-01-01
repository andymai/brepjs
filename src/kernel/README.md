# Kernel

Kernel abstraction layer: all geometry operations go through `KernelAdapter`, making the library kernel-agnostic. Four adapters are provided: occt-wasm (via `occt-wasm`, the default), OpenCascade WASM (via `brepjs-opencascade`, deprecated), brepkit WASM (via `brepkit-wasm`), and Manifold (via `manifold-3d`, a mesh kernel). Additional kernels can be registered at runtime.

```mermaid
graph TD
    A[init / initFromOC / registerKernel] -->|creates| B[KernelAdapter]
    B -->|stored in| C[kernel registry]
    C -->|accessed via| D[getKernel]
    D -->|used by| E[Layer 2+ code]
    B -->|delegates to| F[*Ops.ts modules]
    F -->|calls| G[WASM bindings]

    style A fill:#e1f5ff
    style B fill:#fff3cd
    style D fill:#d4edda
```

## Architecture

Layer 2+ code **never** calls methods on kernel shape handles. It only:

1. Passes handles to `getKernel().method(shape)` calls
2. Stores handles in branded types' `.wrapped` property

This is enforced by an ESLint `no-restricted-syntax` rule that bans `x.wrapped.method()` calls outside `src/kernel/`.

## Key Files

| File                          | Purpose                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                    | Kernel registry: `init()`, `getKernel()`, `getKernel2D()`, `registerKernel()`, `withKernel()`, `initFromOC()`                                |
| `interfaces/`                 | One interface for each domain. `interfaces/index.ts` combines them and `Kernel2DCapability` into `KernelAdapter`                             |
| `types.ts`                    | Shared types: `KernelShape`/`KernelType` opaque handles, `ShapeType`, `BooleanOptions`, `MeshOptions`. It also exports `KernelAdapter` again |
| `kernel2dTypes.ts`            | `Kernel2DCapability` interface for 2D curve/sketch operations. It is a part of `KernelAdapter`                                               |
| `occt/defaultAdapter.ts`      | opencascade.js adapter (`DefaultAdapter`, id `'occt'`, deprecated). It combines the `make*Ops()` factories of the modules in `occt/`         |
| `brepkit/brepkitAdapter.ts`   | brepkit WASM adapter (`BrepkitAdapter`): alternative kernel with growing operation coverage                                                  |
| `occtWasm/occtWasmAdapter.ts` | occt-wasm adapter (`OcctWasmAdapter`), the default kernel: arena-based OCCT V8 kernel with handle-based memory model                         |
| `manifold/manifoldAdapter.ts` | Manifold adapter (`ManifoldAdapter`): mesh CSG kernel that replays shapes on an OCCT kernel for exact results                                |
| `geometry2d.ts`               | Pure-TypeScript 2D geometry engine: kernel-agnostic, used by the occt, occt-wasm, and brepkit adapters                                       |
| `brepkit/brepkitWasmTypes.ts` | TypeScript type definitions for the brepkit WASM module. `npm run sync:brepkit-types` generates this file                                    |

### Operation Modules (kernel-specific)

The `occt` adapter calls the raw OpenCascade API in these files in `occt/`. Each other adapter has its own `*Ops.ts` files in its directory.

| File                        | Purpose                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constructorOps.ts`         | `makeVertex`, `makeEdge`, `makeWire`, `makeFace`, `makeBox`, `makeCylinder`, `makeSphere`                                                             |
| `extendedConstructorOps.ts` | `makeLineEdge`, `makeCircleEdge`, `makeBezierEdge`, `makeHelixWire`, `makeCompound`, `solidFromShell`, `toBREP`, `fromBREP`, `dispose`                |
| `sweepOps.ts`               | `extrude`, `revolve`, `loft`, `sweep`, `simplePipe`                                                                                                   |
| `modifierOps.ts`            | `fillet`, `chamfer`, `shell`, `thicken`, `offset`, `offsetWire2D`                                                                                     |
| `booleanOps.ts`             | `fuse`, `cut`, `intersect`, `section`, `fuseAll`, `cutAll`, `split`                                                                                   |
| `booleanBatchOps.ts`        | `cppFuseAll`, `cppCutAll`: the fast path of `fuseAll` and `cutAll` when the WASM build has `BooleanBatch`                                             |
| `booleanPipelineOps.ts`     | `booleanPipeline`, only when the WASM build has `BooleanPipeline`                                                                                     |
| `transformOps.ts`           | `translate`, `rotate`, `mirror`, `scale`, `generalTransform`, `simplify`                                                                              |
| `measureOps.ts`             | `volume`, `area`, `length`, `centerOfMass`, `boundingBox`, `distance`, `classifyPointOnFace`                                                          |
| `geometryQueryOps.ts`       | `hashCode`, `isNull`, `surfaceType`, `vertexPosition`, `curvePointAtParam`, `curveIsClosed`, `curveType`, `reverseShape`, `getSurfaceCylinderData`    |
| `nurbsQueryOps.ts`          | `getNurbsCurveData`, `getNurbsSurfaceData`                                                                                                            |
| `meshOps.ts`                | `mesh`, `meshEdges` (C++ bulk extraction via MeshExtractor/EdgeMeshExtractor)                                                                         |
| `flatFaceMesh.ts`           | `addMissingFlatFaces`: triangles for the flat faces that BRepMesh leaves out, or makes only in part. It reads the outline of the face from the kernel |
| `triangulateFlat.ts`        | `triangulateFlat`: ear clipping for a flat area with holes. `completeFlat`: fills the narrow parts that have no triangles. They call no kernel        |
| `topologyOps.ts`            | `iterShapes`, `iterShapeList`, `shapeType`, `isSame`, `isEqual`, `isValid`, `sew`                                                                     |
| `ioOps.ts`                  | `exportSTEP`, `exportSTL`, `importSTEP`, `importSTL`, `exportIGES`, `importIGES`                                                                      |
| `historyOps.ts`             | `*WithHistory` variants for all transforms and booleans (face hash tracking)                                                                          |
| `advancedOps.ts`            | Patterns, XCAF documents, projection, surface construction, curvature                                                                                 |
| `healingOps.ts`             | `healSolid`, `healFace`, `healWire`                                                                                                                   |
| `curveOps.ts`               | `interpolatePoints`, `approximatePoints`                                                                                                              |
| `evolutionOps.ts`           | `buildEvolution`, `transformWithEvolution`, `booleanWithEvolution`, `modifierWithEvolution`: face-tracking evolution for topology history             |
| `hullOps.ts`                | `hull`, `hullFromPoints`, `buildSolidFromFaces`                                                                                                       |
| `kernel2dOps.ts`            | All 2D curve operations: creation, evaluation, transforms, bounding boxes, circle/ellipse/bezier data extraction                                      |

## Kernel Registration

```typescript
// Auto-detect and initialize the best available kernel
import { init } from 'brepjs';
const kernelId = await init(); // 'occt-wasm', 'occt', or 'brepkit'

// Or initialize a specific kernel manually:

// occt-wasm (the default kernel, external occt-wasm package)
import { OcctKernel } from 'occt-wasm';
import { registerKernel, OcctWasmAdapter } from 'brepjs';
// fromKernel pins the OcctKernel wrapper so its FinalizationRegistry can't free
// the raw kernel out from under the adapter. See docs/kernel-swap.md.
const kernel = await OcctKernel.init();
registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));

// OpenCascade WASM (legacy brepjs-opencascade package)
import opencascade from 'brepjs-opencascade';
import { initFromOC } from 'brepjs';
const oc = await opencascade();
initFromOC(oc);

// brepkit WASM (external brepkit-wasm package)
import { BrepkitAdapter } from 'brepjs';
import { BrepKernel } from 'brepkit-wasm';
registerKernel('brepkit', new BrepkitAdapter(new BrepKernel()));

// Custom kernel
registerKernel('rust', new RustAdapter(wasm));

// Temporary kernel switch (sync-only)
import { withKernel, box } from 'brepjs';
withKernel('brepkit', () => box(10, 10, 10));
```

See [Custom Kernel Guide](../../docs/kernel-swap.md) for writing your own kernel.

## Gotchas

1. **Must initialize first**: `getKernel()` throws if no kernel has been registered
2. **Manual memory management**: All intermediate kernel objects need `.delete()` inside ops modules; only final shapes are returned
3. **WASM enum values**: Emscripten returns enum objects with `.value` property, not raw numbers. Use `typeof val === 'number' ? val : Number(val?.value ?? val)` pattern
4. **C++ mesh extraction**: `meshOps.ts` uses `MeshExtractor`/`EdgeMeshExtractor` for all mesh operations (normals, UVs, face groups computed in C++)
5. **Virtual filesystem**: File I/O uses Emscripten virtual filesystem, not real disk paths
6. **Degree conversion**: `rotate()` takes degrees, converts internally to radians
7. **withKernel is sync-only**: The kernel override is restored in `finally`, so async functions would observe the wrong kernel after `await`
