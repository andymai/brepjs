# brepjs-families

> Experimental satellite package, published to npm. Early-stage; the API may change.

```bash
npm install brepjs-families brepjs
```

The declarative family layer for [brepjs](https://github.com/andymai/brepjs): element trees, key paths, and projection onto the content-addressed CSG IR. You describe a model as a tree of typed elements; resolution turns it into geometry plus durable identity that a BIM export can rely on.

Pipeline: **author families → element tree → `resolve()` (geometry + key paths + relationships) → `evaluateModel()` (meshes for the viewport) or `familiesToBim()` in [brepjs-bim](https://www.npmjs.com/package/brepjs-bim) (IFC export).**

## The model in one example

```typescript
import { csg } from 'brepjs';
import { family, el, resolve, evaluateModel, tTranslate, type Element } from 'brepjs-families';

const Door = family<{ width: number; height: number; at: readonly [number, number] }>(
  'Door',
  (p) =>
    el('Box', {
      size: [p.width, 300, p.height],
      transform: [tTranslate([p.at[0], 0, p.at[1]])],
    }),
  { role: 'fill' }
);

const Wall = family<{ length: number; height: number; voids?: readonly Element[] }>('Wall', (p) =>
  el('Box', { size: [p.length, 200, p.height], voids: p.voids ?? [] })
);

const Storey = family<{ items: readonly Element[] }>('Storey', (p) => el('Group', {}, p.items));

const tree = resolve(
  Storey({
    key: 'ground',
    items: [
      Wall({
        key: 'south',
        length: 4000,
        height: 2700,
        voids: [Door({ key: 'entry', width: 1000, height: 2100, at: [1500, 0] })],
      }),
    ],
  })
);

using ev = new csg.Evaluator();
const model = evaluateModel(tree, ev);
model.byKeyPath.get('ground/south'); // mesh + identity for the wall
```

What the pieces buy you:

- **Families** are typed, validated constructors (`family(name, render, { props })` takes a zod schema). Invalid props fail at construction, not at export.
- **Composition is structural**: a family receives its JSX (or `children:` prop) children in `props.children`, a parent's `transform` carries every descendant with it (translate + `tRotate`), and fragments inline without touching key paths. A composed family places as a unit while identical children keep sharing one materialization.
- **Identity props** (`name`, `psets`, `material`, `classification`, `appearance`, `definition`, `definitionKey`, `tag`, `description`, `objectType`) are reserved contract props accepted by every family invocation and ride past schema validation (including `z.strictObject` schemas) into `ResolvedElement.attributes` without affecting geometry `structuralHash`. Families can also declare static or prop-derived defaults via `FamilyOptions.identity` (callbacks receive validated props without `children`; outer JSX overrides inner JSX, which overrides outer then inner `FamilyOptions.identity`, while conflicting `definition` / `definitionKey` declarations across layers throw to match ADR-0008). A BIM projection maps them onto IFC metadata, shared type definitions (`IfcTypeProduct` / `IfcRelDefinesByType`), surface styles (`IfcSurfaceStyle` with normalized 0–1 RGB + optional transparency), classifications, property sets, and materials. **Breaking change (reserved identity prop names):** `tag`, `description`, `objectType`, `appearance`, `definition`, and `definitionKey` are now reserved across all families; a family declaring a non-string or empty/whitespace-default prop under one of these names fails typechecking on call sites and throws at element construction (even when omitted via default), while a custom string `tag` trims and projects onto IFC `Tag` (or fails `familiesToBim` on `space` and spatial archetypes). Rename custom props that do not represent IFC identity. **Breaking change (existing identity props):** a JSX `name` overrides `OccurrenceIntent.metadata.name`, each wrapper between the outermost call and the mapped family contributes its `name`, `psets`, `material`, and `classification`, and `familiesToBim` rejects a `classification` that is not `{ system, code }` or that is on a grouping family with no IFC object.
- **Key paths** (`ground/south/voids:entry`) are order-independent identity. Reorder siblings and every element keeps its identity; a BIM projection derives stable IFC GlobalIds from them.
- **The CSG IR** is content-addressed: two identical walls evaluate once and share one materialization, while each keeps its own identity.
- **Fill roles** make openings real: a `role: 'fill'` family inside a wall's `voids` synthesizes an `Opening` element with a `Fills` relationship, which a BIM export turns into `IfcOpeningElement` + `IfcRelFillsElement` rather than an anonymous boolean hole. Pass an optional `opening(props)` cutter renderer alongside `role: 'fill'` when the opening volume differs from the fill solid (for example, a thinner window centred inside a thicker wall or a larger rough opening); like the fill, the cutter is authored in the host's local frame and must resolve to a single geometric intrinsic (or an empty `Group` for no cut). In `brepjs-bim`, `familiesToBim` derives the exported `IfcOpeningElement` (and cuts recipe walls) directly from the cutter while keeping the filler at its authored position, so viewport, recipe IFC, and retained-body IFC stay aligned; IFC wall export requires a wall-aligned, full-thickness rectangular cutter (empty, partial-depth, or non-rectangular cutters fail export rather than silently diverging).
- **Archetypes** decouple routing from naming: `family('Level', render, { archetype: 'storey' })` still exports as `IfcBuildingStorey`. The value is an opaque string here (this layer never interprets one), which is what lets the registry's copy-in files be renamed without losing their BIM mapping.
- **JSX optional**: `jsxImportSource: "brepjs-families"` lets you write the same trees as JSX. The plain-function API is primary.
- **Source locations, on request**: after `captureSourceLocations(true)`, `sourceOf(element)` names the file and line of the family call, `el()` call or JSX tag that made an element, so a tool can point from an element back to the line to edit. It is off by default, since each element then costs a stack capture.

## Starter registry

A copy-in starter registry (storey, wall, slab, column, beam, roof, stair, door, window, and room families, spec-shaped props feeding the IFC specs in brepjs-bim 1:1) is distributed shadcn-style, not inside this package: the families become source files you own. `npm create brepjs` scaffolds a working project, then `npx brepjs add wall room` copies family sources into `src/families/`, resolving the registry from GitHub by default or from any static host via `--registry`. See [Copy-In Distribution](https://brepjs.dev/families/copy-in).

## BIM projection

`brepjs-bim`'s `familiesToBim()` projects a resolved tree into a `BimDocument`: storeys, walls, slabs, columns, beams, roofs, stairs, and wall openings, with property sets, materials, spatial containment, and reorder-stable GlobalIds, exportable to IFC with independent validation. See the [families docs](https://brepjs.dev/families/overview) and [for BIM professionals](https://brepjs.dev/families/for-bim-professionals).

## Docs

- [Families overview](https://brepjs.dev/families/overview)
- [Examples](https://brepjs.dev/examples/#families): complete programs that you can read and run in the browser
- [Your first building](https://brepjs.dev/families/first-building)
- [Identity and key paths](https://brepjs.dev/families/identity)
- [Openings](https://brepjs.dev/families/openings)
- [Props and validation](https://brepjs.dev/families/props-and-validation)
- [IFC export](https://brepjs.dev/families/ifc-export)

MIT
