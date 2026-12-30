# 2D

**Layer 2**: 2D curves, blueprints, and 2D boolean operations.

```mermaid
graph TB
    C[lib/Curve2D] --> BP[blueprints/Blueprint]
    MK[lib/makeCurves.ts] --> C
    DEF[lib/definitions.ts] --> C
    VEC[lib/vectorOperations.ts] --> C
    BB[lib/BoundingBox2d.ts] --> C
    INT[lib/intersections.ts] --> C
    OFF[lib/offset.ts] --> C
    ST[lib/stitching.ts] --> C
    CC[lib/customCorners.ts] --> C
    SVG[lib/svgPath.ts] --> C

    BP --> CB[blueprints/CompoundBlueprint]
    BP --> BPS[blueprints/Blueprints]
    BOOL[blueprints/boolean2D.ts] --> BP
    CANNED[blueprints/cannedBlueprints.ts] --> BP
    BPOFF[blueprints/offset.ts] --> BP
    BPCC[blueprints/customCorners.ts] --> BP
    BPSVG[blueprints/svg.ts] --> BP

    BP --> CRV[curves.ts]
    CB --> CRV
    CRV -->|3D integration| SKETCH[Sketch/3D topology]
```

## Subdirectories

| Directory     | Purpose                                                                    |
| ------------- | -------------------------------------------------------------------------- |
| `lib/`        | Low-level 2D curve operations: factories, intersections, offset, stitching |
| `blueprints/` | High-level drawing abstractions (Blueprint, CompoundBlueprint, Blueprints) |

## Key Files (lib/)

| File                  | Purpose                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Curve2D.ts`          | Core `Curve2D` class: geomType, firstPoint/lastPoint, boundingBox, value(t), tangentAt, splitAt, distanceFrom, serialize/deserialize. Implements `Symbol.dispose`. |
| `makeCurves.ts`       | Curve factories: segment, 3-point arc, tangent arc, circle, ellipse, ellipse arc, Bezier, interpolated B-spline                                                    |
| `intersections.ts`    | `intersectCurves()`, `selfIntersections()`                                                                                                                         |
| `offset.ts`           | `make2dOffset(curve, offset)`                                                                                                                                      |
| `definitions.ts`      | `Point2D` type                                                                                                                                                     |
| `vectorOperations.ts` | 2D vector math utilities                                                                                                                                           |
| `BoundingBox2d.ts`    | 2D bounding box representation. Implements `Symbol.dispose`.                                                                                                       |
| `stitching.ts`        | `stitchCurves()` connects curves into continuous paths                                                                                                             |
| `customCorners.ts`    | `filletCurves()`, `chamferCurves()` for curve connections                                                                                                          |
| `svgPath.ts`          | SVG path conversion utilities                                                                                                                                      |

## Key Files (blueprints/)

| File                   | Purpose                                                                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Blueprint.ts`         | Single closed/open 2D path: `.curves`, `.boundingBox`, `.orientation`, `.sketchOnPlane()`, `.sketchOnFace()`, `.toSVG()`, `.isInside()`, transforms. Implements `Symbol.dispose`. |
| `CompoundBlueprint.ts` | Outer contour + inner holes representation                                                                                                                                        |
| `Blueprints.ts`        | Collection of independent blueprints                                                                                                                                              |
| `boolean2D.ts`         | `fuse2D()`, `cut2D()`, `intersect2D()`: 2D boolean operations                                                                                                                     |
| `fillNonzero.ts`       | `fillNonzero()`: the outlines of the area that a set of outlines fills (nonzero rule), for text that crosses. `combineOutlines()`: the same method for a 2D boolean               |
| `insideTest.ts`        | `isPointInside()`: the side of a point. It takes another test line when the first one touches a corner or a curve                                                                 |
| `cannedBlueprints.ts`  | Pre-built shapes: `roundedRectangleBlueprint()`, `polysidesBlueprint()`                                                                                                           |
| `offset.ts`            | Blueprint offsetting operations                                                                                                                                                   |
| `customCorners.ts`     | Fillet/chamfer operations on blueprints                                                                                                                                           |
| `svg.ts`               | SVG export for blueprints                                                                                                                                                         |

## Top-Level Files

| File        | Purpose                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `curves.ts` | 3D integration: `curvesAsEdgesOnPlane()`, `curvesAsEdgesOnFace()`, `edgeToCurve()`, `Transformation2D` class with factories |

## Gotchas

1. **Self-contained 2D module**: `Curve2D` and `Blueprint` don't depend on 3D topology; they're pure 2D abstractions
2. **Bridge to 3D**: `Blueprint.sketchOnPlane()` bridges 2D→3D by creating a `Sketch` on a plane; use this to convert 2D drawings to 3D geometry
3. **Compound blueprints**: `CompoundBlueprint` has outer + inner contours; inner contours become holes when extruded to 3D
4. **2D booleans**: `fuse2D()`/`cut2D()`/`intersect2D()` operate on blueprints, not 3D shapes; use before 3D conversion
5. **Serialization**: `Curve2D.serialize()` enables persistence; curves can be saved and restored
6. **Kernel-abstracted**: All 2D curve operations (evaluation, type queries, circle/ellipse data, Bezier poles, bounding boxes) go through `getKernel()` / `getKernel2D()` methods. No direct kernel API calls in this module.
7. **Disposable**: `Blueprint`, `Curve2D`, and `BoundingBox2d` implement `Symbol.dispose`, enabling `using` keyword for deterministic WASM cleanup: `using bp = new BlueprintSketcher().movePointerTo([0,0]).lineTo([10,0]).close();`
8. **`boundingBox` is borrowed**: `Curve2D.boundingBox` caches its `BoundingBox2d` and disposes it with the curve, so a box read from a curve must not outlive it. Clone the curve first if you need an independent box. The same holds for `Blueprint`, `Blueprints`, `CompoundBlueprint` and `Drawing`.
9. **Disposal cascades**: deleting a `Drawing`, `Blueprints` or `CompoundBlueprint` deletes its child blueprints and their curves. Containers built from another container's children (e.g. `new Blueprints(other.blueprints.slice(1))`) share those objects; `clone()` first if the two need independent lifetimes.
