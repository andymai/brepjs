# Sketching

Layer 3 fluent builder API for 2D/3D sketching.

```mermaid
graph LR
    A[DrawingPen] -->|done/close| B[Drawing]
    C[Sketcher] -->|done/close| D[Sketch]
    B -->|sketchOnPlane| D
    D -->|extrude| E[Shape3D]
    D -->|revolve| E
    D -->|loftWith| E
    D -->|sweepSketch| E
```

## Key Files

The table names the main exports. The files hold the full list.

| File                     | Description                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sketcher.ts`            | **Sketcher** class for 3D sketching on planes. Constructor takes `Plane` or `PlaneName` with optional origin. Finish: `done()`, `close()`, `closeWithMirror()`. The drawing methods (`lineTo/line/hLine/vLine/polarLine/tangentLine`, `threePointsArcTo/tangentArcTo/sagittaArcTo/bulgeArcTo`, `ellipseTo/halfEllipseTo`, `bezierCurveTo/smoothSplineTo`) come from `BaseSketcher2d` in `src/2d/blueprints/baseSketcher2d.ts`. |
| `faceSketcher.ts`        | **FaceSketcher** for drawing on curved 3D faces (UV coordinates). The pure 2D **BlueprintSketcher** is in `src/2d/blueprints/blueprintSketcher.ts`.                                                                                                                                                                                                                                                                            |
| `sketch.ts`              | **Sketch** class representing a wire with default origin/direction. Methods: `extrude(distance)`, `revolve(axis?)`, `loftWith(others)`, `sweepSketch(fn, config)`, `face()`, `wires()`. Used for creating 3D shapes from 2D sketches.                                                                                                                                                                                          |
| `compoundSketch.ts`      | **CompoundSketch** class representing a sketch with holes (main sketch + cutouts).                                                                                                                                                                                                                                                                                                                                             |
| `sketches.ts`            | **Sketches** collection class for managing multiple sketch instances.                                                                                                                                                                                                                                                                                                                                                          |
| `sketchFns.ts`           | The implementation of the `Sketch` and `CompoundSketch` operations: `sketchExtrude()`, `sketchRevolve()`, `sketchLoft()`, `sketchSweep()`, `compoundSketchExtrude()`. The class methods delegate to it.                                                                                                                                                                                                                        |
| `cannedSketches.ts`      | Preset sketches on a plane: `sketchCircle()`, `sketchEllipse()`, `sketchRectangle()`, `sketchRoundedRectangle()`, `sketchPolysides()`, `sketchFaceOffset()`, `sketchParametricFunction()`, `sketchHelix()`.                                                                                                                                                                                                                    |
| `drawing.ts`             | **Drawing** class: `sketchOnPlane`, `sketchOnFace`, `fuse/cut/intersect` (2D booleans), `fillet/chamfer`, `offset`, `toSVG`, `serialize`. Also `deserializeDrawing()`.                                                                                                                                                                                                                                                         |
| `drawingPen.ts`          | **DrawingPen** class and `draw(pt?)`, which returns one. It has the same drawing methods as `Sketcher`.                                                                                                                                                                                                                                                                                                                        |
| `drawingFactories.ts`    | Preset drawings: `drawRectangle()`, `drawRoundedRectangle()`, `drawCircle()`, `drawEllipse()`, `drawPolysides()`, `drawText()`, `drawPointsInterpolation()`, `drawParametricFunction()`.                                                                                                                                                                                                                                       |
| `drawFns.ts`             | Functional form of the `Drawing` methods: `drawingFuse()`, `drawingCut()`, `drawingFillet()`, `translateDrawing()`.                                                                                                                                                                                                                                                                                                            |
| `draw3d.ts`              | Drawings from 3D shapes: `drawProjection()`, `drawFaceOutline()`.                                                                                                                                                                                                                                                                                                                                                              |
| `blueprintContourFns.ts` | `blueprintToContour()`, which converts a `Blueprint` to the plain-data `Contour` of the CSG IR.                                                                                                                                                                                                                                                                                                                                |
| `shortcuts.ts`           | `makeBaseBox()`, a box centered on the XY plane.                                                                                                                                                                                                                                                                                                                                                                               |

## Gotchas

1. **Sketch consumption**: Sketch operations (`extrude()`, `revolve()`, etc.) "consume" the sketch by calling `.delete()` internally. The sketch instance cannot be reused after.
2. **Drawing immutability**: Drawings are non-destructive; operations return new Drawing instances.
3. **Relative vs absolute coordinates**: Use `.line(dx, dy)` for relative movement, `.lineTo([x, y])` for absolute positioning.
4. **Mirror symmetry**: `closeWithMirror()` mirrors the drawn path around the start-to-end axis to create symmetric shapes.
5. **UV coordinates**: `FaceSketcher` works on curved 3D surfaces using UV parametric coordinates, not Cartesian.
6. **API differences**: `draw()` returns `DrawingPen` (2D, immutable), `new Sketcher(plane)` creates a 3D plane sketcher (mutable, consumable).
7. **Drawing disposal**: `Drawing` implements `delete()` / `Symbol.dispose`, cascading to its blueprints, their curves, and every cached bounding box. Since operations return new instances, each intermediate in a chain is its own drawing to dispose. A `boundingBox` read from a drawing is borrowed and dies with it.
