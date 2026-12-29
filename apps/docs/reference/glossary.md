---
title: Glossary
description: 'Terms used throughout brepjs documentation, alphabetical: branded type, conformance, edge finder, healing, kernel, tolerance, validity brand.'
---

# Glossary

Terms used throughout brepjs documentation, in alphabetical order. Where a term has a chapter dedicated to it, the chapter is linked.

## A

**`autoHeal`**: operation that runs OpenCascade's `ShapeFix` solid, face, and wire fixers to repair gaps, fix orientations, and propagate tolerances. It sews faces only if you set `sewTolerance`. Always call on imported shapes before further operations. See [Healing & Sewing](../advanced/healing).

**Adapter** (kernel adapter): a class implementing `KernelAdapter` that bridges brepjs to a specific geometry kernel. Four ship, for three kernels: OpenCascade has two (occt-wasm, the default, and the deprecated opencascade.js adapter), and brepkit and Manifold have one each. See [Writing a Custom Kernel](../extending/custom-kernel).

**Archetype**: `archetype: 'wall'` on a family. The domain-neutral kind a BIM export routes on, so a copied registry family keeps its IFC mapping after being renamed. Undeclared families fall back to matching their display name. See [IFC Export](../families/ifc-export).

## B

**B-Rep** (Boundary Representation): a 3D shape representation as a set of mathematical surfaces (faces) bounded by curves (edges) connected at points (vertices). Contrast with mesh (triangles). See [B-Rep vs Mesh](../concepts/brep-vs-mesh).

**`box`**: primitive function returning a `ValidSolid` rectangular volume. `box(width, depth, height)`.

**Boolean operation**: `fuse` (union), `cut` (subtraction), `intersect` (intersection). The primary composition tool. See [Boolean Operations](../tasks/booleans).

**Branded type**: a TypeScript phantom property attached to a base type to enforce nominal typing. `Edge`, `Wire`, `Face` are all the same JavaScript object shape but cannot be substituted for each other. See [Types That Stop the Wrong Shape](../concepts/types).

**`BRepCheck`**: OpenCascade's validity checker. `isValid` and `validSolid` run it on the OCCT kernels. See [Tolerance and Validity](../concepts/tolerance).

**`BrepError`**: the error type carried by `Result.error`. Has `code` (stable string), `message` (human-readable), `suggestion` (optional recovery hint), `cause` (optional underlying error).

**`BrepWrapperError`**: thrown by the fluent `shape()` wrapper when an underlying operation fails. Carries the same fields as `BrepError`.

**brepkit**: Rust-based geometry kernel, in active development as a faster alternative to OpenCascade. Used via `brepkit-wasm` package and `BrepkitAdapter`. See [Kernels](../concepts/kernels).

## C

**Chamfer**: beveled edge replacement. `chamfer(shape, edges, distance)`. See [Fillets & Chamfers](../tasks/fillets).

**`ClosedWire`**: validity-branded wire that has been proven to form a closed loop. Required by `face()`. See [Types](../concepts/types).

**Compound**: a collection of shapes that aren't necessarily connected. The catch-all type for operations that may return multiple disconnected pieces.

**CompSolid**: a compound containing only solids.

**Conformance suite**: the test suite that runs against every supported kernel to verify behaviour parity. See [Kernel Conformance Suite](../extending/conformance).

**Curvature**: a number describing how sharply a curve or surface bends. For a circle of radius r, curvature is 1/r. For faces, returned by `measureCurvatureAt` and `measureCurvatureAtMid`.

## D

**Drawing** (`Drawing<'2D'>`): a 2D shape used in the Drawing API. Built with `drawCircle`, `drawRectangle`, etc. Operates on with `drawingFuse`, `drawingCut`, `drawingFillet`. Projected to a `Sketch` via `drawingToSketchOnPlane`.

**`DisposalScope`**: manual scope for tracking and disposing handles. `scope.track(shape)` registers; disposing the scope (`using scope = new DisposalScope()`, or `scope[Symbol.dispose]()`) releases in LIFO order. See [Memory Management](../advanced/memory).

## E

**Edge**: a curve segment between two vertices. Curve types: `LINE`, `CIRCLE`, `ELLIPSE`, `HYPERBOLA`, `PARABOLA`, `BEZIER_CURVE`, `BSPLINE_CURVE`, `OFFSET_CURVE`. See [The Topology Hierarchy](../concepts/topology).

**`edgeFinder`**: query builder for selecting edges. Filters chain (`inDirection`, `ofLength`, `ofCurveType`, etc.). See [Finders & Queries](../tasks/finders).

**Element** (families): a node in a `brepjs-families` description tree, carrying an optional key, props, and children. Built by calling a family or `el()`; projected onto the CSG IR by `resolve()`. See [Why a Family Layer](../families/overview).

**`extrude`**: operation that pushes a face along its normal to make a solid. `extrude(face, height)`. See [Lofts, Sweeps, Revolves](../tasks/lofts-sweeps).

## F

**Face**: a bounded region of a mathematical surface. The most common surface types: `PLANE`, `CYLINDRE` (OpenCascade's spelling), `CONE`, `SPHERE`, `TORUS`, `BSPLINE_SURFACE`. See [Topology](../concepts/topology).

**`faceFinder`**: query builder for selecting faces. Filters chain (`inDirection`, `ofArea`, `ofSurfaceType`, etc.).

**Family**: a plain function from props to an element tree, created with `family(name, render, options)`. The component reference is the identity; optional Zod schema validates props at construction. See [Why a Family Layer](../families/overview).

**Fill role**: `role: 'fill'` on a family (doors, windows). Placed in a host's `voids`, a fill-role instance synthesizes an `Opening` element with identity and relationships instead of an anonymous cut. See [Openings & Voids](../families/openings).

**Fillet**: circular-arc edge rounding. `fillet(shape, edges, radius)`. See [Fillets & Chamfers](../tasks/fillets).

**Fluent wrapper**: the `shape()` API that returns chainable wrappers (`Wrapped3D`, `WrappedFace`, etc.). Auto-unwraps `Result` and throws `BrepWrapperError` on failure.

**Functional API**: the canonical API: standalone functions in `*Fns.ts` files that take and return branded types. Returns `Result<T,E>` for fallible operations.

## G

**glTF / GLB**: web-friendly mesh format. Exported via `exportGltf`. See [Import & Export](../tasks/import-export).

## H

**Handle**: a brepjs shape value at runtime; a TypeScript object wrapping a kernel WASM resource. Wraps `.wrapped` (the kernel object).

**Healing**: repairing minor invalidities in shapes (gaps, mis-orientations, tolerance issues). The primary operation is `autoHeal`. See [Healing & Sewing](../advanced/healing).

**Helix**: a 3D curve resembling a spring. Built with `helix(pitch, height, radius)`. Use as a sweep path for threads.

## I

**`init()`**: auto-detect kernel initializer. Resolves with the kernel ID picked.

**`initFromOC(oc)`**: legacy initializer for a pre-loaded opencascade.js module. New code uses `init()` or `OcctKernel.init()` with `registerKernel`.

**Intersect**: boolean returning the volume common to two shapes.

**`isOk` / `isErr`**: type guards on `Result<T,E>` that narrow `result.value` or `result.error`.

## K

**Kernel**: the WASM-based geometry library underlying brepjs. brepjs supports three, through four adapters: OpenCascade (production, two adapters), brepkit (development), and Manifold (mesh previews). See [Kernels](../concepts/kernels).

**`KernelAdapter`**: the abstract interface every kernel adapter implements. Defined under `src/kernel/interfaces/` and re-exported from `src/kernel/types.ts`.

**Key path** (families): an element's ancestor chain of keys joined with `/` (`ground/w1`). The identity axis of a families model: stable under sibling reordering, the seed of IFC GlobalIds. See [Elements, Key Paths & Identity](../families/identity).

## L

**Layer** (architecture): brepjs is layered 0–3 with downward-only imports. See [Architecture](../extending/architecture).

**Loft**: operation interpolating between two or more profiles. `loft([profile1, profile2, ...])`. See [Lofts, Sweeps, Revolves](../tasks/lofts-sweeps).

## M

**`ManifoldShell`**: validity-branded shell where every edge is shared by exactly two faces. The shell bounds a solid.

**`match`**: pattern-match operation on `Result<T,E>` that takes `{ ok, err }` handlers and returns a value.

**Manifold** (in geometry): a shape whose surface is locally flat at every point. Manifold shells are watertight.

**Mesh**: triangle representation. Produced from B-Rep via `shape(s).mesh({ tolerance })`. The integration point with Three.js. See [Three.js Integration](../integration/threejs).

**Minkowski sum**: operation in OpenSCAD often used as a workaround for fillets. brepjs ships `minkowski(shape, tool)`: an offset when the tool is a sphere, otherwise the convex hull of pairwise vertex sums (an approximation, exact only for convex polyhedra). For rounding and hollowing, `fillet`, `chamfer`, and `shell` are usually the better fit.

## O

**OCCT** (OpenCascade Technology): the C++ geometry kernel underlying `occt-wasm`.

**`OrientedFace`**: validity-branded face with a determined normal direction. Required by `extrude`, `revolve`.

## P

**Pattern checker**: `npm run check:patterns`. AST-based linter for architectural invariants. See [Pattern Checker Rules](../extending/pattern-checker).

**Pattern operation** (geometric): `linearPattern`, `circularPattern`. Distribute copies of a shape on a grid or around an axis.

**Phantom type / phantom property**: a type-level marker with no runtime presence. brepjs uses phantoms for shape brand, dimension, and validity.

**Plane**: a 2D coordinate system in 3D space. Sketches are built on planes. Built-in names: `'XY'`, `'YZ'`, `'XZ'`. Custom planes via `Plane` value (origin + normal).

## R

**Registry** (families): a static `manifest.json` plus family source files, consumed by `brepjs add` / `brepjs diff`. Self-hostable: any static host or directory works. See [Copy-In Distribution](../families/copy-in).

**Replicad**: a peer code-CAD library wrapping OpenCascade. brepjs's closest comparison. See [Coming from Replicad](../migration/replicad).

**`Result<T, E>`**: discriminated-union type for fallible operations. `{ ok: true, value }` or `{ ok: false, error }`. See [Result and Errors](../concepts/result).

**Revolve**: operation rotating a 2D profile around an axis. `revolve(face)` (default 360°), `revolve(face, { angle, axis })`.

## S

**Shell**: a connected set of faces. Closed shells bound solids. Open shells are intermediate construction results.

**Shell operation**: `shell(solid, openFaces, thickness)`. Hollows a solid, removing the listed faces and adding a wall.

**`shape()`**: the fluent wrapper. `shape(b).cut(c).fillet(2).val`.

**Sketch**: a wire with a default origin and direction for the next operation. The wire is on a plane, except for a helix from `sketchHelix()` or a sketch on a curved face. `Sketcher.close()` and canned shapes such as `sketchCircle()` give a closed sketch. `sketchHelix()` gives an open sketch, and `Sketcher.done()` and `sketchParametricFunction()` can also give one. `face()` makes a face from a closed sketch.

**`Sketcher`**: the 2D builder class. `new Sketcher('XY').movePointerTo([0,0]).lineTo([10,0]).close().extrude(5)`. See [2D Sketching](../tasks/sketching).

**Smart constructor**: function that performs a runtime check and returns a validity-branded type if the check passes. Examples: `closedWire(w)`, `manifoldShell(s)`.

**Solid**: a 3D volume bounded by one or more closed shells. The output of most CAD operations.

**Stable key**: a caller-supplied identity key (a families key path) that replaces positional GlobalId derivation in `brepjs-bim`, making element identity survive reordering. Single-use per model. See [IFC Export](../families/ifc-export).

**STEP**: ISO 10303 file format for B-Rep shapes. Round-trips with desktop CAD. Exported via `exportSTEP`, imported via `importSTEP`.

**STL**: triangle-mesh file format for 3D printing. Exported via `exportSTL`, imported via `importSTL` (lossy).

**Sweep**: operation dragging a profile along a path. `sweep(profile, path)`. See [Lofts, Sweeps, Revolves](../tasks/lofts-sweeps).

## T

**Tolerance**: a small distance below which the kernel treats two points as the same. Default `1e-7` for OpenCascade. See [Tolerance and Validity](../concepts/tolerance).

**Topology** (in B-Rep): the connectivity structure of a shape: which edges meet at which vertices, which wires bound which faces, which faces compose which shells. See [The Topology Hierarchy](../concepts/topology).

**Type guard**: function returning a typed boolean (`isClosedWire(w): w is ClosedWire`). Narrows the input type in conditionals.

## U

**`unwrap`**: extracts `result.value` or throws on error. Use in scripts and tests; not in production code that needs recovery.

**`using`** (TypeScript keyword): invokes `Symbol.dispose` when the variable goes out of scope. brepjs handles support `using` for automatic cleanup.

## V

**`ValidSolid`**: validity-branded solid. `validSolid` runs the validity check before it sets the brand. The primitive constructors (`box`, `cylinder`, `sphere`) only set the brand. See [What `ValidSolid` means](../concepts/tolerance#what-validsolid-means).

**Validity brand**: phantom property encoding a topological invariant (`ClosedWire`, `OrientedFace`, `ManifoldShell`, `ValidSolid`).

**Vertex**: a point in 3D space. The lowest level of the topology hierarchy.

**`vertexFinder`**: query builder for selecting vertices.

## W

**Wire**: a connected chain of edges. Closed wires (every endpoint shared between two edges) form face boundaries.

**`wireFinder`**: query builder for selecting wires.

**`withScope`**: `withScope((scope) => { scope.track(...); ... })`. Constructs a `DisposalScope`, runs the callback, disposes everything tracked, even on exception.

**`withKernel`**: `withKernel(id, fn)`. Runs `fn` synchronously with the named kernel active. Don't pass async callbacks. See [Kernels](../concepts/kernels).

**Workbench**: Replicad's name for its in-browser playground. brepjs has <a href="/playground" target="_blank" rel="noopener">a similar playground</a>.

## Next steps

- [Cheat Sheet](../getting-started/cheat-sheet): code reference for every concept above
- [Function Lookup](./function-lookup): alphabetical index of every brepjs export
- [API Reference](https://andymai.github.io/brepjs/): searchable TypeDoc
