# manifold kernel adapter

`manifold` is a fast mesh/CSG **preview** kernel built on
[`manifold-3d`](https://github.com/elalish/manifold). It excels at watertight
boolean CSG, transforms, measurement, and tessellation, all computed natively on
triangle meshes. It is not a B-rep kernel: a curved face is a set of flat faces
in the mesh. The faces, edges and vertices of a solid come from its mesh. A
profile edge has an analytic curve if it is a line, a conic, a Bezier curve or a
helix. The other exact answers (STEP/IGES/BREP export, NURBS data, the queries
that a mesh cannot answer) come from **replaying the recorded op-graph onto
OCCT**. Every constructive operation records an
`OpNode` (see [`opGraph.ts`](./opGraph.ts)) capturing its exact parameters, and
the replay engine ([`replay.ts`](./replay.ts)) rebuilds a true B-rep on demand.
It uses the registered kernel `occt`, or `occt-wasm` when there is no `occt`.
Shapes whose history has an op without a replay (an import, for example) cannot
be replayed; for those, B-rep export degrades to a **faceted approximation with
a `console.warn`**.

The adapter supports versions 3 and 4. `moduleCompat.ts` adds the functions of version 3 to
version 4. Use `withOwnId()` for a solid from `minkowskiSum`, and `meshWithFaces()` to read faces.

With version 4, `simplify()` uses one tolerance for the full solid. When the solid contains an import,
this tolerance is the precision of its 32-bit positions, about 1.2e-7 of its largest coordinate at the
import. A later move does not change it. Each part that is thinner goes away without an error, also a
part that is not from the import. For example, a plate of 0.01 goes away next to an import at
x = 100,000. Version 3 keeps such a part.

## Op-support matrix

| Category                                                                                                    | Strategy                                               | Notes                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primitives (box, cylinder, sphere, cone, torus, ellipsoid)                                                  | NATIVE                                                 | Built directly on `manifold-3d`.                                                                                                                     |
| Booleans (fuse, cut, common)                                                                                | NATIVE                                                 | Exact mesh CSG; recorded as replayable ops.                                                                                                          |
| Transforms (translate, rotate, scale, mirror, general, grid)                                                | NATIVE                                                 | Matrix transforms applied to the mesh.                                                                                                               |
| Measure (volume, area, center of mass, bbox, inertia)                                                       | NATIVE                                                 | Derived from the manifold solid.                                                                                                                     |
| Mesh tessellation                                                                                           | NATIVE                                                 | The kernel's native representation.                                                                                                                  |
| Fillet, chamfer, shell, thicken, loft, sweep, offset, draft, defeature, simplify                            | MESH APPROX (preview) / EXACT via OCCT replay (export) | Mesh-level approximation for fast preview; the recorded op-graph replays onto OCCT for exact results on B-rep export.                                |
| STEP / IGES / BREP / XCAF export                                                                            | REPLAY → OCCT                                          | Replays the op-graph to a true B-rep, then delegates to OCCT. Non-replayable origins export a faceted approximation with a `console.warn`.           |
| Curve queries (type, params, point, tangent)                                                                | NATIVE for mesh and analytic edges, else REPLAY → OCCT | A mesh edge has the type `LINE`, or `CIRCLE` if it is not straight. `curveDesc.ts` has the analytic edges. Without OCCT, a wire has straight edges.  |
| Closed / periodic curve queries                                                                             | NATIVE for analytic edges, else REPLAY → OCCT          | A profile wire also knows if it is closed.                                                                                                           |
| NURBS curves (knot/degree ops, split, adaptor, NURBS data)                                                  | REPLAY → OCCT                                          | Lazily replays the shape and answers from the real B-rep (memoized per op-node).                                                                     |
| Surface type, normal, UV bounds                                                                             | NATIVE for mesh faces, else REPLAY → OCCT              | A mesh face is a plane. A profile face answers its type and normal without a replay, but not its UV bounds.                                          |
| Other surface queries (classification, untrim, cylinder data, NURBS data, features)                         | REPLAY → OCCT                                          | Lazily, as for the NURBS curves.                                                                                                                     |
| Curve/surface constructors (interpolatePoints, approximatePoints, approximateSurfaceLspia, reverseSurfaceU) | DELEGATED → OCCT                                       | No mesh-solid input to replay; delegated straight to OCCT (result is an OCCT shape).                                                                 |
| Sub-shapes (iterShapes) and shapeType                                                                       | NATIVE for a solid, else REPLAY → OCCT                 | A profile has faces and edges only from a replay. Without OCCT, a wire gives straight edges, and the other profiles give none.                       |
| Topology introspection (hashCode, edgeToFaceMap, adjacentFaces, sharedEdges, iterShapeList)                 | REPLAY → OCCT                                          | The replayed B-rep is cached on the op-node.                                                                                                         |
| STL / OBJ / PLY export & import                                                                             | NATIVE                                                 | Encoded/decoded directly from the mesh. Imports are raw-mesh origins.                                                                                |
| GLB export & import                                                                                         | NATIVE                                                 | Minimal glTF 2.0 binary (one mesh, one primitive: POSITION + indices). Imports are raw-mesh origins.                                                 |
| 3MF export & import                                                                                         | UNSUPPORTED (throws)                                   | 3MF is an OPC (ZIP) container; no zip dependency is available. Export GLB/STL/OBJ or use a B-rep kernel.                                             |
| 2D ops                                                                                                      | NATIVE, else DELEGATED → OCCT                          | The construction path (draw, sketch, extrude) is native (`kernel2dNative.ts`). An op without a native form throws when no OCCT kernel is registered. |
| Constraint sketch                                                                                           | UNSUPPORTED (throws)                                   | No mesh semantics.                                                                                                                                   |
| Projection (projectEdges)                                                                                   | UNSUPPORTED (throws)                                   | No mesh semantics.                                                                                                                                   |
| B-rep builders for profiles (makeVertex, makeWire, makeFace, makeLineEdge, makeCircleEdge and others)       | NATIVE                                                 | They make a profile for a sweep. `makeEdge` throws.                                                                                                  |
| `sew`                                                                                                       | UNSUPPORTED (throws)                                   | Builds B-rep topology from faces; no mesh semantics.                                                                                                 |
| Arena checkpoint / executeBatch                                                                             | NO-OP / UNSUPPORTED                                    | manifold has no arena; nothing to checkpoint or batch.                                                                                               |

## Replayability

A shape's op-node is **replayable** only when every op in its history is a
constructive op (primitive, boolean, transform, sweep, modifier, or builder, see
`REPLAYABLE_OPS` in [`helpers.ts`](./helpers.ts)) and all of its inputs are
themselves replayable.

- **Replayable shapes** → exact STEP/IGES/BREP via OCCT replay, and exact NURBS /
  topology queries.
- **Non-replayable shapes** (made by an import, also of STEP, IGES or BREP, by
  `makeCompound`, `section` or `split`, or from such a shape) → B-rep export
  falls back to a **faceted approximation with a `console.warn`**, and exact
  geometry/topology queries throw a clear unsupported error.
