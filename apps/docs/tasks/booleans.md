---
title: Boolean Operations
description: 'Fuse, cut, intersect: the three operations that combine primitives into real parts, plus their multi-shape variants and failure modes.'
---

# Boolean Operations

The three boolean operations, fuse, cut, intersect, are how you combine primitives into real parts. They are also the operation most likely to fail in practice. This chapter covers all three, the multi-shape variants, and the failure modes you will hit eventually.

## The three operations

| Function          | Operation    | Meaning                  |
| ----------------- | ------------ | ------------------------ |
| `fuse(a, b)`      | Union        | Glue two shapes into one |
| `cut(a, b)`       | Subtraction  | Remove `b` from `a`      |
| `intersect(a, b)` | Intersection | Volume common to both    |

```typescript
import { box, cylinder, fuse, cut, intersect, measureVolume, unwrap } from 'brepjs/quick';

const a = box(20, 20, 20);
const b = cylinder(8, 30, { at: [10, 10, -5] });

const glued = unwrap(fuse(a, b));
const drilled = unwrap(cut(a, b));
const overlap = unwrap(intersect(a, b));

console.log({
  glued: unwrap(measureVolume(glued)).toFixed(2),
  drilled: unwrap(measureVolume(drilled)).toFixed(2),
  overlap: unwrap(measureVolume(overlap)).toFixed(2),
});

export default drilled;
```

All three return `Result<Shape3D, BrepError>`.

## Multi-shape variants

For more than two operands, prefer the `*All` variants. They are faster than chaining and avoid a class of intermediate-result invalidity:

```typescript
import { box, sphere, cylinder, fuseAll, cutAll, unwrap } from 'brepjs/quick';

const base = box(40, 40, 5);

const fused = unwrap(fuseAll([box(10, 10, 10), sphere(5), cylinder(3, 8)]));
void fused;

const drilled = unwrap(
  cutAll(base, [
    cylinder(2, 8, { at: [10, 10, -1] }),
    cylinder(2, 8, { at: [30, 10, -1] }),
    cylinder(2, 8, { at: [10, 30, -1] }),
    cylinder(2, 8, { at: [30, 30, -1] }),
  ])
);
console.log('Drilled four holes');

export default drilled;
```

`cutAll(base, tools)` cuts every tool from base in one operation. `fuseAll(shapes)` fuses everything in the list.

If a fused result passes validity checks but fails to export STEP (a rare BOPAlgo corruption on some disjoint inputs, [#1126](https://github.com/andymai/brepjs/issues/1126)), retry with `fuseAll(shapes, { strategy: 'pairwise' })`. The pairwise path uses a different OCCT algorithm that is not affected.

## With the fluent wrapper

```typescript
import { shape, box, cylinder } from 'brepjs/quick';

const part = shape(box(20, 20, 20))
  .cut(cylinder(5, 25, { at: [10, 10, -3] }))
  .fuse(cylinder(2, 30, { at: [10, 10, 0] })).val;

export default part;
```

Each `.cut`, `.fuse`, `.intersect` chains; failures throw `BrepWrapperError`.

## Failure modes

A boolean that doesn't produce a 3D shape returns `FUSE_NOT_3D`, `CUT_NOT_3D`, or `INTERSECT_NOT_3D` (`FUSE_ALL_NOT_3D` / `CUT_ALL_NOT_3D` for the `*All` variants); a null operand returns `NULL_SHAPE_INPUT`. If the kernel throws, `fuse` and `fuseAll` return `FUSE_FAILED`, `cut` and `cutAll` return `CUT_FAILED`, and `intersect` returns `INTERSECT_FAILED`. Five situations cover most boolean failures:

### No overlap

The two operands don't share volume.

```typescript
import { box, cut, isOk } from 'brepjs/quick';

const a = box(10, 10, 10);
const b = box(10, 10, 10, { at: [100, 0, 0] }); // far away
const result = cut(a, b);
console.log('Overlap?', isOk(result)); // true - cut returns a unchanged
```

`cut` with no overlap actually succeeds and returns `a` untouched in OpenCascade's semantics. On the OCCT kernels, `intersect` with no overlap returns an empty compound, and `fuse` with no overlap returns a compound containing both shapes. On brepkit, that `fuse` returns a solid containing both shapes. What "no overlap" means for your specific code depends on which operation you used.

When you want to _require_ overlap, check the result:

```typescript
import { box, cut, isOk, measureVolume, unwrap } from 'brepjs/quick';

const a = box(10, 10, 10);
const b = box(10, 10, 10, { at: [100, 0, 0] });
const result = cut(a, b);

if (
  isOk(result) &&
  Math.abs(unwrap(measureVolume(result.value)) - unwrap(measureVolume(a))) < 1e-6
) {
  console.warn('Cut had no effect - operands did not overlap');
}
```

### Invalid input

One of the operands fails the validity check. Do not wait for an error code: on the OCCT kernels, a boolean with an invalid operand can return `Ok` with a wrong result. For example, two solids that overlap can stay separate, or the result can be empty.

Call `isValid` on each operand before the boolean, and heal only an operand that fails:

<!-- @run-test -->

```typescript
import { andThen, box, cylinder, fuse, healSolid, isOk, isValid, ok } from 'brepjs/quick';

const a = box(10, 10, 10);
const b = cylinder(5, 15);

// healSolid returns an Err if the solid is still invalid after the repair.
const readyA = isValid(a) ? ok(a) : healSolid(a);
const readyB = isValid(b) ? ok(b) : healSolid(b);

const result = andThen(readyA, (base) => andThen(readyB, (tool) => fuse(base, tool)));
if (!isOk(result)) {
  console.error(result.error.code, result.error.message);
}
```

`healSolid` takes one solid, and returns `NOT_A_SOLID` for a compound. The result of an earlier boolean is a compound on the OCCT kernels. If it is invalid, heal each solid from `getSolids(shape)`.

### Near-coincident geometry

The two operands have geometry that is _almost_ but not exactly coincident. The boolean produces slivers: tiny degenerate faces. Workarounds:

- **Add overshoot**: extend the cutting tool slightly past the boundary so coincidence becomes unambiguous overlap (the `cylinder(5, 12, { at: [..., -1] })` pattern).
- **Set `fuzzyValue`** a little larger than the misalignment: `cut(a, b, { fuzzyValue: 1e-4 })`. Keep it smaller than the smallest real detail, because the kernel can remove a gap or a wall that is thinner than the value. Only the OCCT kernels (`occt-wasm` and `occt`) use this option. `autoHeal` does not help here, because it returns a valid operand unchanged, even with a `sewTolerance`.
- **Restate the problem**: instead of `cut(a, b)` where `b` is exactly flush, use a pattern that makes the cut definitely interior.

### Ambiguous result

The operation has multiple geometrically valid outcomes. Rare. Usually a sign that two operands touch each other tangentially (a sphere kissing a face). Restate by changing tolerances or adding overshoot.

### Kernel failure

OpenCascade's `BRepAlgoAPI` died with an unrecoverable error. Treat as a programmer error in the inputs. Usually the inputs were degenerate (zero volume, self-intersecting, etc.). File a bug if the inputs are clearly valid.

[Error Codes](../reference/errors) lists the common codes with recovery patterns.

## Performance

Boolean cost roughly tracks (face count of A) × (face count of B). A box-on-box boolean is microseconds; a heavily-filleted swept assembly boolean can be seconds. Two heuristics:

- **Use the `All` variants** for multi-shape operations. Internally they batch the kernel calls and reduce redundant tolerance recomputation.
- **Order matters**: `cut(a, b)` traverses `b`'s topology against `a`'s. If `a` has 10 faces and `b` has 1000, prefer `cut(b_inverted, a_inverted)` if you can flip the semantics. Often you cannot, but it's worth knowing the order has cost implications.

## Common patterns

### Drill many holes: cut once

```typescript
import { box, cylinder, cut, fuseAll, unwrap } from 'brepjs/quick';

const block = box(40, 40, 10);
const tools = unwrap(
  fuseAll([
    cylinder(2, 12, { at: [10, 10, -1] }),
    cylinder(2, 12, { at: [30, 10, -1] }),
    cylinder(2, 12, { at: [10, 30, -1] }),
    cylinder(2, 12, { at: [30, 30, -1] }),
  ])
);
const part = unwrap(cut(block, tools));
console.log('Drilled four holes in one boolean');

export default part;
```

Three potential boolean failures become one. If the holes don't overlap each other (the typical case) the cost is the same as four sequential cuts but in one kernel invocation.

### Mortise and tenon

<!-- @run-test -->

```typescript
import { box, cut, fuse, unwrap } from 'brepjs/quick';

// Through, four-shouldered T-joint between a rail and a stile - the
// canonical furniture joint (chair stretcher into a leg). Rendered
// exploded along the rail axis so the tenon is visible in mid-air.

const stileD = 40; // stile depth  (X, along rail axis)
const stileW = 60; // stile width  (Y)
const stileH = 200; // stile height (Z)

const railL = 150; // rail length    (X)
const railW = 50; // rail width     (Y)
const railT = 30; // rail thickness (Z)

const tenonH = 30; // tenon height in Y     (~60% of railW → 10 mm shoulder each side)
const tenonT = 10; // tenon thickness in Z  (~1/3 of railT → 10 mm shoulder each face)
const clearance = 0.2; // sliding-fit oversize on the mortise
const gap = 50; // exploded view: rail body end to stile face (tenon tip sits stileD closer)

// `box`'s `at` option places the box CENTER at the given point.
// Both pieces share Y/Z center on the stile face.
const cy = stileW / 2;
const cz = stileH / 2;

// Stile with through-mortise. The cutter spans the full stile depth plus
// clearance overhang on both X faces, so the slot punches all the way through.
const stile = unwrap(
  cut(
    box(stileD, stileW, stileH),
    box(stileD + clearance, tenonH + clearance, tenonT + clearance, {
      at: [stileD / 2, cy, cz],
    })
  )
);

// Rail body sits at X < 0, ending at -gap; tenon protrudes another stileD
// toward the (empty) mortise space.
const rail = unwrap(
  fuse(
    box(railL, railW, railT, { at: [-gap - railL / 2, cy, cz] }),
    box(stileD, tenonH, tenonT, { at: [-gap + stileD / 2, cy, cz] })
  )
);

export default [rail, stile];
```

`fuse` adds the tenon as a boss on the rail; `cut` removes the mortise from the stile. Sizing the tenon to about ⅓ the rail thickness leaves enough wood on either side of the mortise that the stile doesn't split, the same rule a hand-tool woodworker would follow. The `clearance` (0.2 mm here) is the sliding fit that lets the joint actually go together; without it, kernel rounding can produce coincident faces and a failed boolean.

### Carve a label

```typescript
import { box, sketchCircle, cut, unwrap } from 'brepjs/quick';

const plate = box(40, 30, 5);
const labelSlot = sketchCircle(8).extrude(0.5); // 0.5mm deep
// position it:
// const positioned = translate(labelSlot, [20, 15, 4.5]);
// const engraved = unwrap(cut(plate, positioned));
void plate;
```

Shallow, broad cuts are how engraving works in B-Rep. The depth controls how deep the label sits.

## What never works in B-Rep booleans

These will fail or produce nonsense regardless of how you frame them:

- **Booleans across different units**: if `a` is in mm and `b` is in metres, the kernel treats them as the same scale. Make sure both inputs are in the same unit space.
- **Booleans on shapes with self-intersections**: `isValid` finds a wire that crosses itself, but not a surface that crosses itself. For example, `torus(3, 5)` passes on the OCCT kernels, and `autoHeal` returns it unchanged.
- **Booleans on faces** (without converting to solids first): `fuse(face, face)` doesn't make geometric sense. Convert to solids by extruding or building shells.
- **Booleans on shapes with very different tolerances**: the kernel uses the larger of the two and may treat distant geometry as coincident. Normalize first.

## Examples

These playground examples get their shape from cuts, fuses and intersections.

<RelatedExamples ids="drilled-bracket mortise-tenon dovetail-joint pipe-saddle-p-clamp" />

## Next steps

- [Fillets & Chamfers](./fillets): refining the edges that appear after booleans
- [Healing & Sewing](../advanced/healing): fixing inputs and outputs that don't pass `BRepCheck`
- [Error Codes](../reference/errors): the common boolean errors and their recovery
