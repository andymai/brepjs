---
title: Fillets & Chamfers
description: 'Round edges with arcs, bevel them with chamfers. Edge selection patterns, common failure modes, and how to recover from them.'
---

# Fillets & Chamfers

A **fillet** rounds an edge with a circular arc. A **chamfer** bevels it with a flat. Both are edge-refinement operations: pick the edges, pick the size, get a new shape. brepjs ships them as fallible operations because they are. Fillets fail more often than booleans, and the failure modes are surprising.

## The basic shape

```typescript
import { box, edgeFinder, fillet, chamfer, unwrap } from 'brepjs/quick';

const b = box(30, 20, 10);
const verticals = edgeFinder().inDirection('Z').findAll(b);

const filleted = unwrap(fillet(b, verticals, 2));
const beveled = unwrap(chamfer(b, verticals, 1));

console.log('Filleted vertical edges with 2 mm radius');
void beveled;

export default filleted;
```

`fillet(shape, edges, radius)` and `chamfer(shape, edges, distance)`. Both take a `ValidSolid` and return `Result<ValidSolid, BrepError>`.

## Selecting edges

You almost never want to fillet _every_ edge. Use a finder to pick the ones you mean:

```typescript
import { box, edgeFinder, fillet, curveLength, unwrap } from 'brepjs/quick';

const b = box(30, 20, 10);

// All vertical edges
const verticals = edgeFinder().inDirection('Z').findAll(b);

// All edges of a specific length
const longEdges = edgeFinder().ofLength(30).findAll(b);

// Specific curve type
const arcEdges = edgeFinder().ofCurveType('CIRCLE').findAll(b);

// Combine filters
const verticalsLongerThan10 = edgeFinder()
  .inDirection('Z')
  .when((e) => curveLength(e) >= 10)
  .findAll(b);

const filleted = unwrap(fillet(b, verticals, 2));
console.log('Filleted', verticals.length, 'edges');
console.log({
  longEdges: longEdges.length,
  arcEdges: arcEdges.length,
  verticalsLongerThan10: verticalsLongerThan10.length,
});
```

`edgeFinder()` filters chain; see [Finders & Queries](./finders) for the full vocabulary.

## With the fluent wrapper

The wrapper accepts a finder callback inline:

```typescript
import { shape, box } from 'brepjs/quick';

const filleted = shape(box(30, 20, 10))
  .fillet((e) => e.inDirection('Z'), 2)
  .chamfer((e) => e.inDirection('X'), 0.5).val;

export default filleted;
```

The callback receives an `EdgeFinderFn` you chain filters on. The wrapper internally calls `findAll` and passes the result to the kernel.

## Fillet all edges

When you really do want every edge filleted (a soft-blob aesthetic):

```typescript
import { shape, box } from 'brepjs/quick';

const blob = shape(box(20, 20, 20)).fillet(2).val;
console.log('All edges filleted');

export default blob;
```

`shape(s).fillet(radius)` (no finder) applies to every edge. The functional equivalent: `fillet(s, edgeFinder().findAll(s), radius)`.

## Variable-radius fillets

When you want different radii on different edges:

```typescript
import { box, edgeFinder, fillet, unwrap } from 'brepjs/quick';

let b: import('brepjs').ValidSolid = box(30, 20, 10);
const verticals = edgeFinder().inDirection('Z').findAll(b);
const horizontals = edgeFinder().inDirection('X').findAll(b);

b = unwrap(fillet(b, verticals, 3));
// Re-find on the new shape: old handles refer to the old shape.
const newHorizontals = edgeFinder().inDirection('X').findAll(b);
b = unwrap(fillet(b, newHorizontals, 1));

console.log('Verticals at r=3, horizontals at r=1');
```

Edge handles are bound to the shape they were found on. Filleting returns a new shape (the input is left as it was), so old handles don't apply to the result. Always re-find after each operation.

## Failure modes

A kernel failure comes back as `FILLET_FAILED` (`CHAMFER_FAILED` for chamfer). When the kernel reports which edges failed, they are in `error.metadata.failedEdges`. The usual causes:

### Radius too large

The radius is bigger than the geometry around the edge can support. A box 10mm thick cannot have a 6mm fillet on its corner: the fillet would leave no flat region. The kernel detects this:

```typescript
import { box, edgeFinder, fillet, isOk } from 'brepjs/quick';

const thin = box(10, 10, 1); // 1mm thick
const result = fillet(thin, edgeFinder().findAll(thin), 0.6); // ~larger than safe
if (!isOk(result) && result.error.code === 'FILLET_FAILED') {
  console.warn(result.error.message);
}
```

Fix: smaller radius, or fewer edges.

### Edge the algorithm can't handle

The selected edge has a curvature or geometry the fillet algorithm can't handle. Common with imported geometry: sharp creases, non-tangent meeting edges, edges shorter than the fillet radius.

Workarounds:

- Heal the input first (`autoHeal`)
- Skip that edge (refine the finder)
- Use a smaller radius

### Ambiguous propagation

When you fillet an edge that meets multiple other edges at a vertex, the fillet has to decide whether to propagate to those edges. Sometimes the answer is ambiguous and OpenCascade refuses. Workaround: select all the edges that should propagate explicitly, in the same `fillet()` call.

## Order matters

Two ways to fillet several groups of edges, only one works reliably:

```typescript
// WRONG: fillet operations interact in unobvious ways
import { box, edgeFinder, fillet, unwrap } from 'brepjs/quick';
let b: import('brepjs').ValidSolid = box(20, 20, 20);
b = unwrap(fillet(b, edgeFinder().inDirection('Z').findAll(b), 3));
// The edges in 'X' have moved/transformed, so re-find:
b = unwrap(fillet(b, edgeFinder().inDirection('X').findAll(b), 3));
console.log('Filleted in two passes');
```

The two-pass version works only because we re-find edges after the first pass. The simpler approach: fillet all the edges you want at once, with the same radius:

```typescript
import { box, edgeFinder, fillet, unwrap } from 'brepjs/quick';

const b = box(20, 20, 20);
const allTargetEdges = [
  ...edgeFinder().inDirection('Z').findAll(b),
  ...edgeFinder().inDirection('X').findAll(b),
];
const filleted = unwrap(fillet(b, allTargetEdges, 3));
console.log('One-pass fillet');

export default filleted;
```

For different radii, two passes are unavoidable; just re-find edges after each.

## Tip: if a fillet fails, use a smaller radius

`chamfer` is not a fallback for `fillet`, because it fails more often. We measured 3,600 cases with the same shapes, edges and sizes on `occt-wasm`. `chamfer` failed in 842 cases and `fillet` in 545. In only 1 of these 545 cases, `chamfer` worked.

A small size fails less often. For sizes of 0.1 and more, but less than 0.5, `fillet` failed in 65 of 1,800 cases. For sizes of 0.5 and more, but less than 4, it failed in 480 of 1,800.

```typescript
import { box, edgeFinder, fillet, isOk, unwrap } from 'brepjs/quick';

const part = box(20, 20, 20);
const edges = edgeFinder().inDirection('Z').findAll(part);

let refined = fillet(part, edges, 3);
for (const radius of [1.5, 0.5]) {
  if (isOk(refined)) break;
  refined = fillet(part, edges, radius);
}
console.log('Refined edges with the largest radius that works');

export default unwrap(refined);
```

## Common recipes

### Soften every external corner

```typescript
import { shape, box, cylinder } from 'brepjs/quick';

const drilled = shape(box(40, 30, 15))
  .cut(cylinder(5, 20, { at: [20, 15, -3] }))
  .fillet(1.5).val;

export default drilled;
```

A small uniform fillet (1–2 mm on a 30 mm part) reads as "manufactured to spec" without becoming the dominant visual feature.

### Round only the rim of a bowl

```typescript
import { shape, cylinder, faceCenter, getBounds } from 'brepjs/quick';

const bowl = cylinder(30, 40);
const rounded = shape(bowl)
  .shell((f) => f.inDirection('Z').when((face) => faceCenter(face)[2] > 39), 2) // hollow it, open at the top
  .fillet((e) => e.ofCurveType('CIRCLE').when((edge) => getBounds(edge).zMin > 39), 0.5).val;

export default rounded;
```

Find the top circular edges (outer and inner lip) with a curve-type and position filter; fillet only those.

### Add manufacturing draft

`chamfer` with very small distances simulates the slight bevel that injection-moulded parts get to release from the mould:

```typescript
import { shape, box } from 'brepjs/quick';

const part = shape(box(30, 20, 10)).chamfer((e) => e.inDirection('Z'), 0.3).val;

export default part;
```

## Examples

These playground examples select edges with a finder and round them.

<RelatedExamples ids="project-enclosure tx-enclosure stud-brick robot-arm" />

## Next steps

- [Finders & Queries](./finders): selecting the exact edges you want
- [Healing & Sewing](../advanced/healing): when fillets fail on imports
- [Boolean Operations](./booleans): the operation that creates the edges fillets refine
