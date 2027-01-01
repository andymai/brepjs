---
title: Error Codes
description: 'The common BrepError codes: what each means, common causes, and how to recover. Switch on .code, never on .message.'
---

# Error Codes

Every fallible brepjs operation returns `Result<T, BrepError>`. The error's `code` is a stable identifier you can switch on; the `message` is human-readable; the `suggestion` (optional) is actionable advice. This chapter covers the codes you're most likely to hit and how to recover; most codes are listed in the `BrepErrorCode` constant exported from `brepjs`.

## How to read this chapter

```typescript
import { box, cylinder, cut, isOk } from 'brepjs/quick';

const result = cut(box(20, 20, 20), cylinder(5, 25));
if (!isOk(result)) {
  switch (result.error.code) {
    case 'CUT_NOT_3D':
      // see "CUT_NOT_3D" below
      break;
    case 'NULL_SHAPE_INPUT':
      // see "NULL_SHAPE_INPUT" below
      break;
    default:
      console.error('Unexpected:', result.error.code, result.error.message);
  }
} else {
  console.log('Cut succeeded');
}
```

The codes below are grouped by domain. Use Ctrl+F.

## Initialization

Kernel setup problems throw an `Error` instead of returning a `Result`, so they carry no code.

### `brepjs kernel not initialized`

You called a brepjs function before any kernel was registered. Either you forgot `await init()` / `registerKernel(...)`, or you're using `brepjs/quick` in an environment without top-level await support.

**Fix**: Use one of the three init paths in [Install & Initialize](../getting-started/install). For environments without top-level await, prefer `init()` and explicitly `await` it before any shape call.

### `brepjs: kernel '<id>' is not registered`

You called `withKernel('name', ...)` for a kernel that hasn't been registered. Either the import is missing or `registerKernel('name', adapter)` wasn't called.

**Fix**: Verify the kernel package is installed and registered. For brepkit: `import { BrepKernel } from 'brepkit-wasm'; const bk = new BrepKernel(); registerKernel('brepkit', new BrepkitAdapter(bk));`.

## Boolean operations

### `CUT_NOT_3D`

The boolean ran but its result isn't a 3D shape; the message names what came back. `FUSE_NOT_3D`, `INTERSECT_NOT_3D`, `FUSE_ALL_NOT_3D`, and `CUT_ALL_NOT_3D` are the same failure for the other booleans. Common causes: an operand is a shell or open surface rather than a solid, overlapping coplanar faces, or zero-thickness geometry. Operands that do not overlap are not an error: `cut` returns the base unchanged, and `intersect` returns an empty shape.

**Fix**: Use solids as operands. Run `autoHeal(input)` on each imported shape, and on any other operand when `isValid(input)` returns `false`. Then make sure that `report.isValid` is `true`. `autoHeal` returns a valid operand unchanged, so it does not help when faces nearly coincide: set `fuzzyValue` on the boolean instead (OCCT kernels only). Add overshoot to cutting tools (`cylinder(5, 12, { at: [..., -1] })` for a 10mm-thick block) so faces aren't coincident. See [Healing & Sewing](../advanced/healing).

### `NULL_SHAPE_INPUT`

An operand is a null shape. Booleans and measurements check for this before they call the kernel.

**Fix**: Check that the step that produced the operand returned `Ok` and a real shape.

### `FUSE_ALL_EMPTY`

`fuseAll` was called with an empty list.

**Fix**: Pass at least one shape.

## Refinement

### `FILLET_FAILED`

The kernel couldn't build the fillet. Usually the radius is bigger than the local edge geometry can support: a 6 mm fillet on a 10 mm-thick part doesn't fit. When the kernel names the edges it couldn't build, they are in `error.metadata.failedEdges`. `CHAMFER_FAILED` is the same failure for `chamfer`.

**Fix**: Smaller radius, or leave the failing edges out of the selection.

### `INVALID_FILLET_RADIUS`

The radius is zero, negative, or not finite. A `[r1, r2]` pair gives this error when one value is negative or not finite, or when both are zero. A callback gives this error only for `NaN`, `Infinity`, or a pair with a value that is not finite. A return value of `null`, `0`, or less leaves that edge out. A pair with one zero passes this check, but `fillet` on `occt-wasm` returns `UNSUPPORTED_CAPABILITY` for it. On `brepkit`, use `brepkit-wasm` 4.12.8 or later for such a pair, because some earlier versions cannot build it.

`INVALID_CHAMFER_DISTANCE` is the chamfer equivalent, but both values of a `[d1, d2]` pair must be greater than zero. This code also comes back when a chamfer callback returns plain distances for some edges and `{ distance, angle }` for others, since one chamfer can't mix the two. For `{ distance, angle }`, the codes are `CHAMFER_ANGLE_BAD_DISTANCE` and `CHAMFER_ANGLE_BAD_ANGLE`. Different distances give `UNSUPPORTED_CAPABILITY` on `occt-wasm` before 5.9, and on `brepkit` when they are for different edges.

**Fix**: Pass a positive, finite radius or distance. For a mixed callback, chamfer the two groups of edges in separate calls.

### `FILLET_NO_EDGES`

The edge selection is empty: the edge list or finder matched nothing. `CHAMFER_NO_EDGES` is the chamfer equivalent.

**Fix**: Check the finder against the current shape, or pass the edges explicitly.

### `INVALID_EDGE_SELECTION`

`fillet(shape, edges, radius)` or `chamfer(shape, edges, distance)` got a number where the edges belong; the arguments look swapped.

**Fix**: Call `fillet(shape, edges, radius)`, or `fillet(shape, radius)` to round every edge.

### `FILLET_NOT_3D`

The fillet produced something other than a 3D shape. `CHAMFER_NOT_3D` is the chamfer equivalent. The radius or distance is usually too large for the selected edges.

**Fix**: Smaller radius or distance.

### `SHELL_NO_EFFECT`

`shell(solid, faces, t)` left the solid unchanged: the wall is too thick for the body. `SHELL_INVALID_RESULT` means the shell produced no usable solid for the same reason, or because the wall is larger than the tightest convex radius.

**Fix**: Use a wall thinner than half the narrowest part of the shape.

### `INVALID_THICKNESS`

The shell thickness is zero, negative, or not finite. `NO_FACES` means no faces to remove were passed.

**Fix**: Pass a positive, finite thickness and at least one face.

### `FACE_NOT_IN_SHAPE`

You passed a face to `removeFaces` that isn't part of the input shape. This usually means the face handle came from a different or earlier shape.

**Fix**: Find faces on the _current_ shape, not on a predecessor.

### `CHAMFER_ANGLE_FACE_NOT_ADJACENT`

A `chamfer` callback returned `{ distance, angle, face }` with a face the edge doesn't join. The distance is set back on that face and the angle measured from it, so it has to be one of the edge's two faces. `metadata.edge` and `metadata.face` hold the pair.

**Fix**: Pick the face from `facesOfEdge(shape, edge)` on the shape you're chamfering.

## Sketching / construction

### `WIRE_NOT_CLOSED`

`wireLoop` assembled a wire whose start and end points don't coincide, or a face got an open outline. `done()` adds no line, so the sketch is open when the last curve does not end at the start point. Then `face()`, `extrude()`, `revolve()` and `loftWith()` give this error. `sweepSketch()` accepts an open sketch as the path. These calls also accept an open sketch: `revolve()` when both ends lie on the axis, `extrude()` with a twist or a taper, and `loftWith()` when it makes a shell.

**Fix**: Close the loop: add the missing edge, check the endpoints match, or end the sketch with `close()`. For a gap of 1e-6 or less, `close()` adds no line, but moves the end of the last curve to the start point.

### `POLYGON_MIN_POINTS`

A polygon needs at least 3 points.

**Fix**: Pass 3 or more points.

### `EXTRUDE_ZERO_VECTOR`

`extrude` got a zero-length extrusion vector. `ZERO_LENGTH_EXTRUSION` is the same mistake in the sweep-based extrusions (`twistExtrude`, `complexExtrude`).

**Fix**: Pass a non-zero height or vector.

### `EXTRUDE_INVALID_VECTOR`

The height or the vector of an extrusion is `NaN` or infinite. These codes are the same mistake for another value or in another operation: `EXTRUDE_INVALID_END_FACTOR`, `TWIST_INVALID_ANGLE`, `REVOLVE_INVALID_ANGLE`, `REVOLVE_INVALID_AXIS`, `DRILL_INVALID_AXIS`, `PATTERN_INVALID_DIRECTION`, `PATTERN_INVALID_SPACING`, `PATTERN_INVALID_AXIS`, `PATTERN_INVALID_ANGLE`, `THREAD_INVALID_TOOTH_WIDTH`, `THREAD_INVALID_SECTIONS`, `OFFSET_INVALID_DISTANCE` and `THICKEN_INVALID_THICKNESS`. An `AXIS` code is for the direction of the axis or for the point that it goes through. `DRILL_INVALID_DEPTH` is the same mistake for a depth of `NaN` or `-Infinity`. To drill all the way through, leave the depth out. A depth of `Infinity` drills from `at` to the end of the shape.

**Fix**: Look for a division by zero or a missing value in the calculation of the size.

### `EXTRUDE_VECTOR_IN_PLANE`

`extrude` got a vector that lies in the plane of the face, so the solid would have no volume. A number height extrudes along Z, which is in the plane of a profile drawn on XZ or YZ. `EXTRUDE_ALL_VECTOR_IN_PLANE` is the same mistake in `extrudeAll`.

**Fix**: Pass a vector with a component along the face normal, such as `[0, 20, 0]` for a profile on the XZ plane.

### `SWEEP_WITHOUT_VOLUME`

`shape(face).extrude()` or `shape(face).revolve()` got a curved face that sweeps over itself, so the solid would have no volume. The full side of a cylinder does this in every direction.

**Fix**: Sweep a planar face, or a part of the curved face that faces the sweep direction.

### `FACE_BUILD_FAILED`

The kernel couldn't build a face from the given wire; the wire may not be planar. `FACE_NOT_PLANAR` means a face was built but isn't planar.

**Fix**: Check the wire with `isClosedWire(w)` and `isPlanarWire(w)`; if either fails, fix the source edges.

### `THREAD_TOO_MANY_SECTIONS`

`thread` lofts `height / pitch * sectionsPerTurn` sections, and this number reaches the limit of the kernel:

| Kernel      | Sharp crest | Flat `crest` |
| ----------- | ----------- | ------------ |
| `occt-wasm` | 19,000      | 14,500       |
| `occt`      | 19,500      | 14,500       |
| `manifold`  | 400,000     | 325,000      |
| Others      | 500,000     | 400,000      |

Just below a limit, a thread can still run out of memory: the limits are measured in steps, and other shapes use the same memory.

**Fix**: Use a larger `pitch`, a smaller `height` or fewer `sectionsPerTurn`. All sizes are in millimeters: if a size is in meters, multiply it by 1,000.

### `LOFT_EMPTY`

`loft` got no wires and no start or end point.

**Fix**: Pass two profiles, or one profile with a `startPoint` or an `endPoint`.

### `LOFT_INSUFFICIENT_SECTIONS`

`loft` got only one section. The wires, the start point, and the end point each count as a section.

**Fix**: Pass two profiles, or one profile with a `startPoint` or an `endPoint`.

### `LOFT_FAILED`

The kernel couldn't loft the profiles. Profiles may be incompatible or have different orientations.

**Fix**: Give every profile the same number of edges and a consistent orientation. Try reordering profiles.

### `SWEEP_NOT_3D`

The sweep didn't produce a 3D shape. `REVOLUTION_NOT_3D` and `LOFT_NOT_3D` are the same failure for `revolve` and `loft`.

**Fix**: Make sure the profile is a closed wire or face and the spine has no sharp corners or self-intersections. Smooth the path with tangent arcs at corners, or split the sweep into segments along piecewise-tangent sub-paths.

## Healing

### `HEAL_NO_EFFECT`

`healSolid` ran but the solid is still invalid.

**Fix**: Try `autoHeal(s, { sewTolerance: 0.05 })`, which adds a sewing pass. Run `isValid(s)` to confirm the result.

### `FIX_SHAPE_FAILED`

The kernel's shape fixer threw while repairing the shape.

**Fix**: Heal the pieces individually first, or rebuild the shape from cleaner input.

### `SOLID_FROM_SHELL_FAILED`

`solidFromShell` couldn't turn the shell into a solid. The shell is usually open.

**Fix**: Sew the faces first (`sewShells`, or `autoHeal` with a `sewTolerance`), then retry.

## IO

### `STEP_IMPORT_FAILED`

The STEP file couldn't be loaded, or it contains no valid geometry. `IGES_IMPORT_FAILED`, `STL_IMPORT_FAILED`, `OBJ_IMPORT_FAILED`, `THREEMF_IMPORT_FAILED`, `GLB_IMPORT_FAILED`, and `DXF_IMPORT_FAILED` cover the other formats.

**Fix**: Re-export the file from the source CAD tool with up-to-date settings. For STEP, prefer AP214 or AP242. If the file was downloaded or uploaded, check it isn't truncated.

### `STEP_EXPORT_FAILED`

The kernel couldn't write the STEP file. `STL_EXPORT_FAILED` and `IGES_EXPORT_FAILED` cover the other formats.

**Fix**: Heal the input first and check it is valid (`isValid(shape)`).

### `MESH_FAILED`

A CSG evaluator couldn't mesh a node.

**Fix**: Heal the input first. Adjust tolerance. Too small (1e-9) can fail; too large (1.0) can also fail for fine geometry.

## Validity / type checks

The smart constructors (`closedWire`, `orientedFace`, `manifoldShell`, `validSolid`) return `Result<T, string>`: their error is a plain message, not a `BrepError` with a code.

- `closedWire(w)`: "Wire is not closed: start and end points do not coincide". For `Sketcher` chains, call `.close()`.
- `orientedFace(f)`: "Face orientation is inconsistent or face is invalid". For raw imported faces, run `autoHeal` first.
- `manifoldShell(s)`: "Shell is not manifold: has free edges or is invalid".
- `validSolid(s)`: "Solid is not valid". Heal the input; if it's deliberately invalid (e.g. an in-progress construction), don't call the smart constructor yet.

## Memory / disposal

Using a shape after it was disposed throws `Error('Shape handle has been disposed')`. This is common after `using` blocks or disposing a `DisposalScope`.

**Fix**: Move the operation inside the scope. Or copy the data you need (numbers from measurements) before disposal.

## Part parameters

`resolveParams` returns these when caller input does not fit the declaration from `defineParams`.

### `PARAM_UNKNOWN`

The input has a key that the part does not declare. The `suggestion` field lists the declared names.

**Fix**: Use a declared name. Check the spelling against the keys of the object passed to `defineParams`.

### `PARAM_INVALID_VALUE`

The value has the wrong type: text for a number, a fraction for an `integer` parameter, or a string that is not one of the `options` of a choice.

**Fix**: Pass a value of the declared type. A string such as `'80'` or `'true'` is accepted for a number or a boolean parameter.

### `PARAM_OUT_OF_RANGE`

The value is below `min`, above `max`, or longer than `maxLength`. A default that breaks its own limits gives this error too.

**Fix**: Pass a value inside the limits, or change the limits in the declaration.

## Custom-kernel-related

### `UNSUPPORTED_CAPABILITY`

The active kernel does not implement this operation, for example `removeFaces` (defeaturing) on a kernel without it. Custom kernels can implement only a subset of `KernelAdapter`. Operations that don't return a `Result` throw instead (`occt-wasm: <method> is not yet implemented`).

**Fix**: Switch to a kernel that supports the operation (`withKernel('occt-wasm', ...)`). Or implement the missing method in your custom adapter.

## A pattern for unknown errors

When you see a code you don't recognize:

```typescript
import { isOk } from 'brepjs/quick';

declare const result: import('brepjs').Result<unknown>;

if (!isOk(result)) {
  console.error({
    code: result.error.code,
    message: result.error.message,
    suggestion: result.error.suggestion,
    cause: result.error.cause,
  });
}
```

The `cause` field carries the underlying kernel error (often a string from the OpenCascade kernel). Search the brepjs issues for the code; if it's not documented, file a bug.

## Stability of error codes

- **Codes are stable** across patch and minor versions.
- **Suggestions can improve** in any version (the wording, not the code).
- **New codes can be added** in minor versions. Don't write `default: throw` unless you really mean it.
- **Codes are removed** only in major versions, with deprecation warnings in advance.

## Families and BIM identity

### `FAMILIES_UNKEYED_ELEMENT`

`familiesToBim` refused to mint IFC identity for an element without an explicit key. Index-fallback key paths are order-dependent, so a GlobalId derived from one silently changes when siblings reorder.

**Fix**: Give the element (or its void slot) an explicit `key`. See [Elements, Key Paths & Identity](../families/identity).

### `FAMILIES_NO_STOREY`

A physical element has no `Storey` ancestor. This applies to an archetype element such as a wall or slab, and to a direct occurrence with no `container` that is not an aggregated part (`decomposition: { kind: 'aggregate' }`). IFC requires spatial containment for building elements. A container family is recognised by `archetype: 'storey'`, not by being called `Storey`, so a renamed container that declares none reads as an ordinary group.

**Fix**: Nest geometry-bearing elements under a keyed storey container, and declare `archetype: 'storey'` on it. To contain an occurrence in a different spatial structure, set its `container` to the key path of that structure.

### `FAMILIES_AGGREGATED_PART_CONTAINED`

An occurrence with `decomposition: { kind: 'aggregate' }` also names a `container`. buildingSMART rule SPS007 forbids a spatial container on an aggregated part, because the part gets its containment through its whole.

**Fix**: Remove `container` from the part. If the part needs a container of its own, use `decomposition: { kind: 'nest' }`.

### `FAMILIES_UNSUPPORTED_TYPE`

An element declares an `archetype` or `semantics` that no projection branch handles, for example an archetype with no spec route. Some cases have their own codes: an occurrence intent the adapter cannot project reports `FAMILIES_UNSUPPORTED_INTENT`, and unsupported civil semantics report `FAMILIES_UNSUPPORTED_CIVIL_SEMANTICS`. A family that declares neither is a geometry helper: it adds no record to the file and does not raise this error.

**Fix**: Declare a mapped `archetype`: `storey`, `wall`, `slab`, `column`, `beam`, `roof`, `stair`, `footing`, `pile`, `railing`, `ramp`, `covering`, `curtainWall` or `space`, or `door`/`window` on a fill-role family. For other physical geometry, declare an occurrence such as `semantics: { kind: 'occurrence', category: 'MEMBER' }` and pass `bodyEvaluator` to `familiesToBim`. Use `category: 'PROXY'` for an `IfcBuildingElementProxy`.

### `FAMILIES_UNSUPPORTED_FILL` / `FAMILIES_OPENING_OUTSIDE_WALL`

A fill-role element whose archetype is neither `door` nor `window` was placed in `voids`, or an opening was synthesized under a host whose archetype is not `wall` (for example a slab). Wall openings are the mapped case. A `PROXY` occurrence keeps the cut of a fill that has no archetype and no semantics. A Door, a Window or another declared element in its `voids` reports `FAMILIES_UNSUPPORTED_FILL`.

**Fix**: Declare `archetype: 'door'` or `'window'` on the filler and `archetype: 'wall'` on the host; use plain voids for anonymous cuts elsewhere.

### `FAMILIES_INVALID_IDENTITY` / `FAMILIES_CONFLICTING_TYPE`

`familiesToBim` rejected malformed identity attributes (`appearance`, `definition`, `definitionKey`, `tag`, `description`, `objectType`, `classification`) on a resolved element, or a `definition.key` that disagreed with `definitionKey` or with `OccurrenceIntent` type declarations.

**Fix**: Pass normalized 0–1 RGB values for `appearance`, non-empty trimmed strings for metadata and keys, and matching keys/definitions when combining `definition`, `definitionKey`, and `OccurrenceIntent`.

### `FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY` / `FAMILIES_UNSUPPORTED_METADATA` / `FAMILIES_UNSUPPORTED_TYPE_DEFINITION` / `FAMILIES_UNSUPPORTED_APPEARANCE`

An element carried identity props that its projected IFC target cannot represent:

- `FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY`: a spatial container (`storey`, civil spatial node) or unrouted geometry helper (including an anonymous fill in a `PROXY`'s `voids`) carried type, appearance, tag, objectType, or unsupported description props. An unrouted helper also rejects a classification.
- `FAMILIES_UNSUPPORTED_METADATA`: a `SPACE` element carried a `tag` (`IfcSpace` has no `Tag` attribute).
- `FAMILIES_UNSUPPORTED_TYPE_DEFINITION`: a category that does not support shared BIM type definitions (such as `EARTHWORKS_FILL`) declared `definition` or `definitionKey`.
- `FAMILIES_UNSUPPORTED_APPEARANCE`: a bodyless `ELEMENT_ASSEMBLY` declared `appearance`.

**Fix**: Move unsupported props onto geometry-bearing product occurrences (for example, style assembly children instead of the `ELEMENT_ASSEMBLY` parent, and omit `tag` on `SPACE` elements).

### `DUPLICATE_STABLE_KEY`

Two elements resolved to the same stable key: one GlobalId claimed twice, which would be an IFC validity break. The check runs before any geometry is built.

**Fix**: Ensure key paths are unique; duplicate sibling keys already throw at `resolve()`, so this usually means two adapters or manual `add*` calls reused a key.

## Next steps

- [Result and Errors](../concepts/result): the type and patterns above
- [Healing & Sewing](../advanced/healing): for the recovery paths
- [Boolean Operations](../tasks/booleans): the most common error source
