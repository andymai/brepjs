---
name: brepjs-implement
description: Use when authoring or editing a brepjs `.brep.ts` part — writing the geometry with the functional API (box, cylinder, fuse, cut, fillet, sketch→extrude…), declaring an `expected` block, and following the hard rules (import every function, unwrap Results, select edges, coordinate semantics). Also covers buildings/BIM/IFC via the declarative family layer (references/families-bim.md). This is the authoring step; pair it with brepjs-verify to check the result.
version: 0.1.0
---

# Author a brepjs part

You write a `.brep.ts` part; the `brep` CLI runs it on a geometry kernel and reports what it
measured. Judge the part by the report (see `brepjs-verify`), not by how the code reads. This skill
is **self-contained** — everything needed to author correctly is here or in `references/`.

The CLI ships in the `brepjs-cad` package as `brep`. Installed: `brep verify part.brep.ts …`.
Otherwise: `npx -y -p brepjs-cad brep verify …`.

## Authoring contract

- `export default () => <shape>` (or `async () => {…}` to `await loadFont`/`importSTEP`).
- Short functional API (`box`, `cylinder`, `fuse`, `cut`, `fillet`, …), named consts at the top.
- Scaffold with `brep init <name>`. **Edit source, never generated artifacts** (STEP/STL/GLB derive
  from the `.brep.ts`).

## Realize the designed object — not just a valid one

`--check` passing means **buildable**, not **correct**. The bar is the part the brief names, recognisable
as _that_ designed object — and the way that fails is **simplification**: a valid, generic version that
drops the one feature that makes it itself.

1. Decompose the brief into named features, then mark the **ONE defining feature** — the geometry without
   which it's a generic blob. `GT2 pulley` → the belt-tooth profile (a smooth groove is not a GT2 pulley);
   `fluted knob` → full-height flutes around the **whole** perimeter (scattered scallops are not flutes);
   `twisted impeller`/`swept fan` → a **cambered** airfoil section extruded **radially** with a pitch twist
   (`references/airfoils.md`), not flat blades or `twistAngle` on a paddle; `scroll chuck` →
   the spiral face groove; `involute gear` → the tooth flank (`references/gears.md`).
2. Build that feature **to spec**, not an eyeballed approximation. Each of the above passes `--check` while
   missing its headline feature — a blob that verifies. If the feature needs real math (gear/thread/involute/
   scroll), use the reference recipe; don't substitute a smooth or sparse stand-in.
3. Before finishing, re-read the brief noun by noun and confirm each named feature is actually in the
   geometry — including count (e.g. _four_ mount holes, _N_ teeth), not just present-ish.

## Choose the operation (reliability tiers)

Prefer ops that succeed first-try; lean on the report and small steps for advanced ops. Full table:
**`references/operation-tiers.md`**. In short: primitives, booleans, `compound`, sketch→extrude,
`fillet`, `shell`/`offset`, transforms are reliable; sweeps/lofts/revolves/`fuseAll`/text are
advanced; `chamfer` is the fragile exception (prefer `fillet`).

## Declare intent — the `expected` block

Add `export const expected = { … }` from the brief; the CLI asserts it, catching valid-but-wrong
sizing. The **only** authorable keys are `volume`, `area`, `bounds`, `tolerancePct` (each optional;
`tolerancePct` sets the match window) — `TOP_LEVEL_KEYS` in `src/verify/expected.ts`. Bounds
shape is exactly `{ xMin, xMax, yMin, yMax, zMin, zMax }` (any subset) — **not** `{ min, max }` or
`{ x, y, z }` (a wrong shape reports `EXPECTED_UNKNOWN_KEY`). **`shapeType` is report-only, not
authorable**: the report tells you whether the part measured as a `solid`/`compound`/etc., but
putting `shapeType` (or any other field) in `expected` also reports `EXPECTED_UNKNOWN_KEY` — assert
the body count or shape via `volume`/`bounds`, never a `shapeType` key.

**Prefer `bounds`** over a hand-computed `volume` (a wrong number fails a _correct_ part). Predict
only extents you **place directly** — a footprint, where each body sits, the flat face of a body you
placed there — these read off your datums and catch a dropped/misplaced body. An extent **governed by a
rotation, a part's orientation, a proud sub-feature, a half-space clip, or the outer top/bottom of a
deep multi-body stack** is not a datum: bound it generously or measure-first (run once, copy the
report's measured value). That last one is the #1 failed `expected` assertion on assemblies — a
stack's extreme z is usually crowned by a rounded/proud feature (a carrier hub, a ball cap) and sums
every body's placement error, so **measure it; don't hand-add the stack**. A flat lid-on-base height
you place is fine; the moment a curved or proud sub-feature defines the extreme, it's governed. This
was the #1 first-try failure across the corpus (rotated handles, articulated yokes, flange discs,
clipped balls): when an operand is **rotated**, a **disc/sphere** crowns an axis, or a cut **clips** an
extreme, measure that one axis — don't predict it.

A **`chamfer`/`fillet` only REMOVES material** — it never grows the bounding box. A beveled or rounded
outer corner keeps the original face plane as its bound, so the extent stays at the un-chamfered face:
predict `xMin = 0` for a corner chamfered at `x = 0`, never `xMin = -chamfer`.

An extent is a datum only if you place that **face** directly. A **derived** extent is not — and these
are the other half of the failed `expected` assertions: a body **translated** beside another (its far
edge is `offset ± its own half-extent`, not the offset), a face/foot **widened to overlap** a neighbour
for fusing (its outer edge is the widened size, not the nominal feature length), or a `cylinder`/`cone`
given a non-default **`axis`** (its far end is `base + axis·length`, e.g. base `x=-15`, axis `-X`,
length `14` → `xMin=-29`). Compute these from the SAME const that places the geometry, or measure-first.

## Hard rules

- **Import every function you call.** No globals — every op is a named export from `'brepjs'`. A
  used-but-unimported symbol is `TS2304: Cannot find name` and fails `--check` before geometry runs
  (the #1 first-attempt failure). Re-scan the body before finishing.
- **Transforms are free functions, shape-first** — `translate(shape, [x,y,z])`, `rotate(shape, deg, { axis })`,
  `mirror`, `scale` (angles in **degrees**), the same shape-first form as booleans. They are NOT methods:
  `shape.translate(...)` is `TS2339: Property 'translate' does not exist`. Placing assembly parts needs
  these even when the brief doesn't shout "transform". (`references/transforms.md`.)
- **Unwrap Results.** Booleans and `measureVolume`/`measureArea` return `Result`: `unwrap(cut(...))`
  and check the `Err` branch before chaining. `TS2322: Result<X> is not assignable to X` (on an
  assignment/return) — or **`TS2345`** when you feed an un-unwrapped `Result` straight into another
  op's argument (e.g. `fuse(a, cut(b, c))`) — means an op (`cut`/`fuse`/`fillet`/`chamfer`/`shell`/…)
  was used without `unwrap()`. Unwrap at every step, **including the final return** — a `Result`
  default export (`export default cut(...)`) slips past `verify` (it auto-unwraps a `Result` default
  export, so `--check` is green) but renders **nothing** in a viewer/mesh path. Always `unwrap()` the
  returned shape.
- **`fuse` welds only where solids overlap or share a face.** Give the operands a real overlap: solids
  that meet at an edge, a corner, or a tangent line stay separate (`ok:true`). Two faces with a gap of
  1e-6 mm also stay separate without a `fuzzyValue`. On the OCCT kernels,
  `fuse(a, b, { fuzzyValue: 1e-5 })` welds that gap, but not an edge, a corner, or a tangent line. Always
  count: `getSolids(part).length === 1` is one welded part. The same rule applies to `fuseAll(shapes)`
  for **MANY operands** (a grille, a stud grid, a space frame). If the operands overlap and the count is
  still more than 1, use `fuseAll(shapes, { strategy: 'pairwise' })`. `{ unsafe: true }` does not
  weld: it changes only the TypeScript types, and `fuse`/`fuseAll` from `'brepjs'` take any `Shape3D`
  without it. Use `compound` for a distinct-bodies assembly. (`references/booleans.md`.) **But a
  `Compound` result is NOT a failure to chase:** on the OCCT kernels, genuinely overlapping operands
  also fuse to `shapeType:Compound` (`ok:true`, correct geometry) rather than a single `Solid` — and that's fine, because `shapeType`
  is report-only/non-authorable and bounds/volume/validity still pass. Don't burn attempts trying to force a `Solid`: `fillet`, `shell`,
  and `offset` also take a one-body `Compound`. For their TypeScript type, see the next two rules.
  The report's `notes` flags a **multi-body Compound and its solid count** — if a part you meant as
  ONE piece comes back as N bodies, the weld failed (overlap the operands); a count matching a
  deliberate assembly is fine.
- **`fillet`/`chamfer`/`shell`/`offset` need the type `ValidSolid`.** Primitives return it. `fuse`,
  `cut`, `intersect`, and `cutAll` keep the type of their first operand, so a primitive-rooted chain of
  them feeds these ops directly. `fuseAll` takes the element type of its array: a mixed `Shape3D[]`
  gives `Shape3D`, also when the first element is a primitive. Lift that result with the next rule. The
  type does not prove that a validity check ran; the verify report does. A shape from a 2D-sketch
  `.extrude()`/`.revolve()` (or `loft`/`sweep`) is typed `Shape3D`; passing it to these ops is
  `TS2345`. Lift in two steps: `if (!isSolid(x)) throw …; const solid = unwrap(validSolid(x));`. Or
  build the prism from a primitive when you know you'll `fillet`/`shell` it. (`references/modifiers.md`.)
- **Lift a boolean of type `Shape3D` through its one body.** On the OCCT kernels (`verify` runs
  `occt-wasm`), `isSolid(x)` is `false` for each boolean of two or more shapes, also when the weld is
  good, because the result is a `Compound` (`isSolid` in `src/core/shapeTypes.ts`). On brepkit, `fuse`,
  `cut`, and `intersect` usually give a `Solid`, also when the bodies are separate. So do not test the
  weld with `isSolid`. Take the body out, on each kernel:
  `const [body, ...rest] = getSolids(x); if (!body || rest.length > 0) throw …; const solid = unwrap(validSolid(body));`.
  If there is more than one body, **fix the boolean, don't lift**: make the operands overlap and
  `fuse` again. On separate bodies, `shell` returns `SHELL_FAILED` and `offset` returns
  `OFFSET_FAILED`. (`references/booleans.md`.)
- **Select edges/faces; don't fillet/chamfer everything.** `fillet(solid, radius)` with no edge
  list rounds EVERY edge and frequently `FILLET_FAILED`s. Pass `edgeFinder().inDirection('Z').findAll(solid)`.
  `inDirection` matches BOTH ± orientations; discriminate by position with
  `.when(f => getBounds(f).zMax > t)` (`getBounds` is its own import). Finders take a **direction**
  (`'X'`/`'Y'`/`'Z'`/`Vec3`), never a plane: a top face is `faceFinder().inDirection('Z')`;
  **`parallelTo('XY')` fails `--check`** — use `'Z'`. (`references/modifiers.md`.)
- **`chamfer` is kernel-fragile.** `CHAMFER_FAILED` is common even with a correct edge list. Prefer
  `fillet`, model the bevel additively (`cut` with an angled tool), or drop it. Re-running the same
  chamfer rarely helps.
- **A _through_ hole/slot/mortise needs a tool proud of BOTH faces.** Size the cutting
  `cylinder`/`box` LONGER than the body and place it so it pokes out each end (e.g. height = wall + 2,
  positioned past both faces) — a tool flush with or short of a face leaves a **blind pocket**, not a
  through feature, and `--check` can't catch it (the part is still valid). The brief word "through"
  (or "bore", "passage") is the cue. Confirm it actually passes through with the `section`/xray view,
  not just the exterior.
- **`revolve` angle is RADIANS** (`Math.PI * 2` = full turn). Build a revolve profile with
  `polygon(points3D)`, not `draw().close().sketchOnPlane('XZ').face()` (fails `--check`).
  (`references/sketching-2d.md`.)
- **`box(width, depth, height)`** — depth is Y, height is Z, mm. **`at` sets the geometric CENTER**:
  bare `box(w,d,h)` is corner-at-origin, `{ centered: true }` centers on origin, `{ at:[x,y,z] }`
  centers there. `cylinder`/`cone` `at` is the **base** center; `sphere` `at` is its center.
- **No half-sphere primitive:** clip a full `sphere` to a half-space with `intersect` (a `box` over
  the half you want). Fusing a whole sphere bulges past a cap face. See the `dome-cap` example.
- **Pattern angles are DEGREES** (`circularPattern`/`rectangularPattern` `fullAngle`), _unlike_
  `revolve` (radians). Check the unit per op.
- **Text needs no font file under `brep`**: `sketchText`/`drawText` fall back to a bundled Inter
  Bold. Call `await loadFont(bytes, family)` only for a specific typeface, passing the file's bytes
  as an `ArrayBuffer`: a string argument is fetched as a URL, so a filesystem path fails in Node.
- **Parts may be `async`**: `export default async () => {…}` is awaited — `await loadFont(...)` or
  `await importSTEP(...)`. `--check` type-checks Node built-ins, so a part may
  `import { readFile } from 'node:fs/promises'`.
- Author in ESM (the tool's default) so the kernel loads.
- **Dispose shapes in code that runs inside an app or a long-running process.** Shapes live in
  WASM memory, and the garbage collector does not free them. Each op returns a new shape and keeps
  its inputs, so declare each input and intermediate with `using` (an inner `box` in
  `translate(box(...), v)` leaks a slot). Do not `using` the shape you return, because it is
  disposed when the scope ends. A one-shot `.brep.ts` part that `brep` runs does not need this. See
  "Memory Management" in `llms-full.txt`.

## Reference index (load only what the task needs)

`references/getting-started.md` · `primitives.md` · `sketching-2d.md` · `booleans.md` ·
`modifiers.md` · `transforms.md` · `measurement-validation.md` · `assemblies-motion.md` ·
`operation-tiers.md`. Maker recipes: `fdm-conventions.md` · `mechanical-joints.md` ·
`gridfinity.md` · `gears.md` · `threads.md` · `airfoils.md` (fans/props/impellers/vanes).
Buildings/BIM/IFC: `families-bim.md` (declarative components → viewport meshes + IFC export).
**Backstop:** any symbol not covered → `llms-full.txt` (every export with signatures). The
`brepjs-cad` npm package bundles it at `node_modules/brepjs-cad/reference/llms-full.txt`. If the
package is not installed, read <https://raw.githubusercontent.com/andymai/brepjs/main/llms-full.txt>.

## Examples index (read the closest before authoring)

Each is a complete `examples/<name>.brep.ts` + `<name>.expected.json` baseline.

- **Primitives + booleans:** `mounting-bracket` · `flanged-coupler` · `transform-bracket` · `dome-cap`.
- **2D sketch → solid:** `extruded-bracket` · `revolved-pulley` · `swept-gasket`.
- **Modifiers:** `rounded-block` (fillet) · `chamfered-block` (API shape only; chamfer is fragile) ·
  `hollow-enclosure` (shelled).
- **Mechanical:** `spur-gear` (polygon→extrude, BOSL2-faithful) · `threaded-rod` (loft sections).
- **Gridfinity:** `gridfinity-baseplate` · `gridfinity-bin` · `gridfinity-divider`.
