---
title: Tolerance and Validity
description: 'Every B-Rep shape has a tolerance below which two points are the same point. What that means, where it shows up, when to autoHeal.'
---

# Tolerance and Validity

Every B-Rep shape has a **tolerance**: a small distance below which the kernel treats two points as the same point and two surfaces as touching. Tolerance is fundamental: pick it too large and your shape's edges stop meeting; pick it too small and floating-point noise produces invalidity. This chapter explains what the tolerance is, how brepjs surfaces it, what `BRepCheck` validates, and when to call `autoHeal`.

## What tolerance means

When the kernel builds a face from a wire, it doesn't require the wire to close _exactly_; it requires it to close within a tolerance ε. Two adjacent edges share a vertex if their endpoints are within ε. Two adjacent faces share an edge if the edge curves are within ε along their length. The kernel uses tolerance everywhere: every operation, every check.

The default tolerance for OpenCascade is `1e-7` (0.0000001 mm). For most parametric parts at millimetre scale this is fine; floating-point precision is around `1e-15` for double-precision numbers, so tolerance can be much smaller than your geometry without running out of headroom. Working in micrometres or below changes the calculus.

## Where tolerance shows up

You typically don't set tolerance; operations propagate it from inputs to outputs, and the kernel adjusts as needed. The places where tolerance is exposed:

### Mesh tolerance

```typescript
import { shape, box } from 'brepjs/quick';

const b = box(10, 10, 10);
const m = shape(b).mesh({ tolerance: 0.01 }); // smaller = more triangles
console.log('Triangles:', m.triangles.length / 3);
```

This is the **mesh** tolerance, not the geometric tolerance: how close the triangulation has to be to the exact surface. Smaller tolerance produces denser meshes. The default is reasonable for screen-size rendering; reduce it for closeup zoom or 3D printing.

### Boolean tolerance hints

The kernel will attempt to repair near-coincident geometry up to the larger of the two operand tolerances. If a boolean gives a wrong result because the shapes are slightly misaligned, set `fuzzyValue` on the boolean, for example `fuse(a, b, { fuzzyValue: 1e-4 })`. The kernel then merges vertices and edges that nearly coincide. Keep the value smaller than the smallest real detail, because the kernel can remove a gap or a wall that is thinner than the value. Only the OCCT kernels (`occt-wasm` and `occt`) use this option. `autoHeal` does not help here, because it returns a valid operand unchanged.

### Healing tolerance

```typescript
import { autoHeal, unwrap, importSTEP } from 'brepjs/quick';

declare const stepBlob: Blob;
const imported = unwrap(await importSTEP(stepBlob));
const healed = unwrap(autoHeal(imported, { sewTolerance: 0.01 })).shape;
void healed;
```

`autoHeal` runs OpenCascade's `ShapeFix` solid, face, and wire fixers to close gaps and fix orientation. The `sewTolerance` option adds a sewing step that stitches faces within that distance. Leave it unset for most CAD imports; set it for STL or low-precision formats.

## What `BRepCheck` validates

`BRepCheck` is OpenCascade's validity checker. On the OCCT kernels, `isValid(shape)` and `validSolid(solid)` run it. Concretely, `BRepCheck` verifies:

| Check                   | Failure means                                                            |
| ----------------------- | ------------------------------------------------------------------------ |
| Wire closure            | The wire doesn't form a closed loop                                      |
| Edge ordering           | Edges in a wire are connected end-to-end                                 |
| Face orientation        | The face's normal is consistent across its surface                       |
| Shell closure           | All edges are shared by exactly two faces (the shell is watertight)      |
| Solid validity          | The solid has at least one outer shell, optional inner shells (cavities) |
| Self-intersection       | No wire crosses itself on its face                                       |
| Tolerance compatibility | Sub-shape tolerances are propagated correctly to parents                 |

The check does not find a surface that crosses itself. For example, `torus(3, 5)` passes on the OCCT kernels.

### What `ValidSolid` means

brepjs's [validity types](./types) give names to these invariants: `ClosedWire`, `OrientedFace`, `ManifoldShell`, `ValidSolid`. A smart constructor (`closedWire(w)`, `manifoldShell(s)`, `validSolid(s)`) or a type guard (`isValidSolid(s)`) checks the invariant at runtime.

A function that returns `ValidSolid` does not always run the check:

- `healSolid`, `solidFromShell`, `shell`, `offset`, `draft`, and `removeFaces` run it on their result, and return an `Err` if it fails.
- The primitives, `solid`, `extrudeAll`, the booleans, `fillet`, `chamfer`, `moveFaces`, and `stretch` only set the type.

For example, `cylinder(0, 10)` on the OCCT kernels returns an invalid solid, and its type is `ValidSolid`. If you are not sure about a solid, run the check yourself:

<!-- @run-test -->

```typescript
import { cylinder, isOk, validSolid } from 'brepjs/quick';

const rod = cylinder(5, 10);
const checked = validSolid(rod); // Result<ValidSolid, string>
if (!isOk(checked)) {
  console.error(checked.error);
}
```

The type also does not tell you that the result is one solid. On the OCCT kernels, a boolean of two or more shapes returns a compound, so `isSolid(result)` is `false`. Count the solids with `getSolids(result).length`. The fluent wrapper takes the solid out of the compound when the result has only one: `shape(part).cut(tool).val` is then a solid.

## When shapes go invalid

Three common situations:

### 1. Imported shapes from third-party formats

STEP, IGES, BREP, and especially STL imports often arrive with minor invalidity: gaps between adjacent faces, edges with the wrong precision, vertices that don't quite match. Always run `autoHeal` on imported shapes before using them in operations:

```typescript
import { importSTEP, autoHeal, unwrap } from 'brepjs/quick';

declare const stepBlob: Blob;
const raw = unwrap(await importSTEP(stepBlob));
const ready = unwrap(autoHeal(raw)).shape;
void ready;
```

### 2. Operations near coincident geometry

When two faces are _almost_ coplanar but not quite, the boolean kernel can produce slivers: tiny faces that aren't really there. The result still passes `BRepCheck` but is geometrically suspect. `autoHeal` does not remove the slivers, because it [returns a valid shape unchanged](#autoheal-short-circuits-valid-shapes). Run the boolean again with a [`fuzzyValue`](#boolean-tolerance-hints) a little larger than the misalignment.

### 3. Bad parameter choices

A fillet larger than the local edge geometry can support produces an invalid surface. The fillet operation itself fails with `FILLET_FAILED`; if you persist (e.g. by trying via a different operation path), the result may pass `BRepCheck` while being subtly wrong. Always heed the `Result.error.code`.

## `autoHeal` short-circuits valid shapes

A subtle but important behaviour: if you call `autoHeal` on a shape that already passes `BRepCheck`, the function short-circuits and returns the input unchanged, with `report.alreadyValid = true`. **No sew, heal, or fix diagnostics run.** This is a performance optimisation (there's nothing to do), but it means you can't use `autoHeal` to "force a recheck" of a valid shape.

`isValid` keeps its result for each shape. To force a full re-validation, clear that result first with `invalidateShapeCache`. This call also disposes the handles that `getFaces`, `getEdges`, and the finders returned for the shape. Do not use those handles after the call: get them again. It also clears the face origins (`getFaceOrigins`), and brepjs does not restore them.

<!-- @no-test -->

```typescript
import { invalidateShapeCache, isValid, autoHeal, unwrap } from 'brepjs/quick';

declare const someShape: import('brepjs').Shape3D;
invalidateShapeCache(someShape);
if (!isValid(someShape)) {
  const healed = unwrap(autoHeal(someShape));
  void healed;
}
```

`isValid` runs `BRepCheck` and returns a boolean (cached per shape, since shapes are immutable).

## When tolerance bites

Two scenarios that show up in real apps:

- **Sub-millimetre scale**: working in micrometres with default tolerance `1e-7` (which is now `1e-7` micrometres = `1e-13` of your unit). The kernel may treat distinct points as identical. Switch units to millimetres at construction time and scale at export.
- **Very large parts**: working at kilometre scale stresses tolerance the other way. `1e-7` mm relative to a kilometre is `1e-13` relative precision, fine for IEEE-754, but boolean operations on large coordinate values do lose precision. Translate the part near the origin, operate, translate back.

When in doubt: keep your geometry within ~10⁰ to 10⁴ in your chosen units, and tolerance takes care of itself.

## Next steps

- [Healing & Sewing](../advanced/healing): `autoHeal`, `sewShells`, manual repair workflows
- [Error Codes](../reference/errors): what the healing and validation codes mean
- [Boolean Operations](../tasks/booleans): the operation most sensitive to tolerance
