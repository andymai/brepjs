# Booleans

Combine solids with CSG. All three return `Result<T>`; unwrap or thread the result through to the default export.

| Function    | Signature         | Meaning              |
| ----------- | ----------------- | -------------------- |
| `fuse`      | `fuse(a, b)`      | union (a ∪ b)        |
| `cut`       | `cut(a, b)`       | subtract (a − b)     |
| `intersect` | `intersect(a, b)` | intersection (a ∩ b) |

```ts
// slotted.brep.ts
import { box, cylinder, cut } from 'brepjs';
export default () => {
  const body = box(40, 20, 10, { centered: true });
  const bore = cylinder(4, 12, { at: [0, 0, -6] });
  return cut(body, bore); // Result<Solid>, fine to return directly
};
```

## Many bodies: `fuseAll` vs `compound`

- `fuseAll(solids)` welds N solids into ONE watertight solid. The default strategy gives all N solids to the kernel in one call, and only `strategy: 'pairwise'` runs N−1 booleans. The kernel must still compute where the solids intersect. `compound` does not, so it is faster. Use `fuseAll` only when you genuinely need a single manifold solid. `fuseAll` from `'brepjs'` takes a mixed `Shape3D[]` (e.g. results of `cut`) with no option. TypeScript asks for `{ unsafe: true }` on an operand of type `Shape3D` only in `fuseAllBisect`, in `cutAllBisect`, and in the `fuseAll` and `cutAll` of `'brepjs/topology'` and of the `booleans` namespace. The option changes only the types.
- `compound(shapes)` groups bodies into one shape with ZERO boolean cost (returns a `Compound`, not a `Result`). This is the right tool for **assemblies**: furniture, kits, anything that is naturally many distinct parts. STEP/GLB store the assembly tree natively, and each part stays addressable.

```ts
// assembly.brep.ts: 50 slats + posts + legs, no booleans
import { box, compound } from 'brepjs';
export default () => compound([...posts, ...slats, ...legs]); // Compound, fast
```

Rule of thumb: need one solid (for a downstream fillet/shell, or a watertight print)? `fuseAll`. Modeling a multi-part object? `compound`.

## Coloring an assembly (GLB preview)

A part may `export const materials` to paint its GLB preview (STEP stays geometry-only). It is a per-face selector run at export: return a material per face, or `undefined` for the default:

```ts
import type { MaterialFn } from 'brepjs';
export const materials: MaterialFn = ({ center }) =>
  center[2] < 168 // Z-up, mm
    ? { name: 'wood', baseColor: [0.78, 0.63, 0.41, 1], roughness: 0.5 }
    : { name: 'white', baseColor: [0.95, 0.94, 0.92, 1], roughness: 0.72 };
```

A plain `GltfMaterial` object (not a function) paints the whole part one color. The GLB is exported **Y-up** by default so it stands upright in standard glTF viewers; vertices stay Z-up to match the STEP.

Keep the color literal **inline** (as above) or type any color you factor into a `const` as `GltfMaterial`: a bare `const steel = { baseColor: [0.6, 0.6, 0.6, 1], … }` widens `baseColor` to `number[]` and fails its RGBA 4-tuple (`TS2322: number[] is not assignable to [number, number, number, number]`).

## Pitfalls

- **Always `unwrap()` the final returned shape.** A bare `Result` default export (`export default cut(...)`) passes `--check` — the verifier auto-unwraps it and reports an `Err` on failure — but on success it renders **nothing** in a viewer/mesh path. `verify` green is not enough; unwrap the last shape explicitly.
- Booleans on touching-but-not-overlapping solids can yield empty/invalid results; give operands a small overlap. (A `compound` does NOT need overlap; bodies stay distinct.)
- **A round body that rests TANGENT on a flat plane does not weld.** The two bodies touch, but they share no volume. If the lowest point of a cylinder, a sphere, or a ring exactly touches a flat face (e.g. a C-ring on a foot at the tangent z), `fuse` and `fuseAll` give `ok:true` and the bodies stay separate. There is no error, so count with `getSolids`. Sink the round body into the flat (a real volumetric overlap, e.g. 1mm). Do not seat it exactly tangent.
- **`fuse` of solids that do not overlap can silently return separate bodies** — `ok:true`, but the bodies are NOT welded. Two solids that share a face weld. Two solids that meet at an edge, a corner, or a tangent line do not. Two faces with a gap of 1e-6 mm do not weld without a `fuzzyValue`. On the OCCT kernels, a `fuzzyValue` larger than the gap welds them: `fuse(a, b, { fuzzyValue: 1e-5 })`. The same value does not weld an edge, a corner, or a tangent line. For one watertight solid, give the operands a real overlap, and confirm the weld with `getSolids(part).length === 1`. The report's `manifold` flag does not show a failed weld: it is `true` for two separate closed bodies. `{ unsafe: true }` has no effect on the weld or on a validity check. If it's an assembly, separate bodies are correct — just don't mistake them for a weld.
- **A `Compound` result after a fully-overlapping boolean is usually fine — don't chase a `Solid`, and don't gate your guards on `isSolid()`.** On the OCCT kernels, even genuinely-overlapping operands (a `cut`/`fuse` of an extruded `Shape3D`, or a complex toothed/multi-feature body) report `shapeType:'Compound'` and `isSolid() === false` while being a perfectly valid single body (`ok:true`, `isValidSolid`, positive volume, correct bounds). `shapeType` is report-only/non-authorable, so don't iterate trying to force a `Solid`, and don't write `if (!isSolid(x)) throw` — it false-trips on this; check `isValidSolid` / positive volume and let `verify` judge validity. **But distinguish a Compound-_typed_ single body from a genuinely disjoint one: `getSolids(part).length === 1` is the harmless report artifact above; `> 1` means the bodies are actually SEPARATE — a disjoint compound passes `ok:true` (each solid is valid) but DETACHES on STEP/GLB export.** If you intend ONE welded part, check `getSolids(part).length === 1`, not just `ok:true`. It only matters when a **downstream `fillet`/`shell`/`offset`** demands a `ValidSolid`, or you need a single exportable body; only then push for the weld.

See also: docs/function-lookup.md → brepjs/topology.
