---
title: 'IFC Export'
description: 'Project a families element tree onto an IFC4 model with brepjs-bim: key-path-derived GlobalIds that survive reordering, property sets, wall openings with IfcRelVoids, and independent IfcOpenShell validation.'
---

# IFC Export

Everything before this page kept identity abstract: key paths, `keyed` flags, relationships. IFC is where it cashes out. `familiesToBim` (from [brepjs-bim](https://www.npmjs.com/package/brepjs-bim)) projects a resolved element tree onto an IFC4 model in which every element's **GlobalId derives from its key path**, so the same wall keeps the same GlobalId across rebuilds, reorders, and re-exports. For anyone consuming the file downstream (clash detection, facility management, a model server tracking deltas), that stability is the difference between "the wall moved" and "a wall was deleted and another appeared".

<!-- @fragment -->

```typescript
import { resolve } from 'brepjs-families';
import { familiesToBim } from 'brepjs-bim/families';
import { toIfcValidated } from 'brepjs-bim/ifc';

const projected = familiesToBim(resolve(building()), {
  project: { name: 'Office Block A', projectId: 'office-a' },
  siteName: 'Riverside Plot',
});
if (!projected.ok) throw new Error(projected.error.message);
using model = projected.value.model;

const ifc = await toIfcValidated(model, {
  applicationName: 'my-app',
  applicationVersion: '1',
});
// ifc.value.bytes is the IFC4 file; ifc.value.report carries validation issues.
```

The adapter returns a `Result`; the model it produces owns kernel geometry, so hold it in a `using` scope. `idByKeyPath` on the result maps each families key path to its element in the model.

## Declare an occurrence

A physical Family can declare `semantics: { kind: 'occurrence', category: 'MEMBER' }`. Pass a `bodyEvaluator` to copy its evaluated geometry into the document. Use `body.items` for ordered multi-item geometry and `body.frame` to distinguish Local and World inputs. An explicit recipe archetype uses its parametrized geometry. Civil Wall and Railing retain their evaluated Bodies. The Wall route registers authored openings without cutting the Body again. Geometry helpers contribute no physical record. For a proxy, declare category `PROXY`.

An occurrence outside a storey fails with `FAMILIES_NO_STOREY`. To contain it in another spatial structure, name that structure's key path in `container`. An aggregated part (`decomposition: { kind: 'aggregate', parent }`) gets its containment through its assembly and has no container of its own, so a `container` on it fails with `FAMILIES_AGGREGATED_PART_CONTAINED`. A nested part needs its own container.

```typescript
const Brace = family('Diagonal', renderBrace, {
  semantics: (props) => ({
    kind: 'occurrence',
    category: 'MEMBER',
    role: 'BRACE',
    metadata: { tag: props.mark },
    definition: { key: 'brace-standard', name: 'Standard brace', role: 'BRACE' },
  }),
});
```

A geometry-only wrapper may render this Family under another display name. Its keyed invocation still identifies the Member. Declaring a recipe archetype and an occurrence on the same Family, or on wrappers in either order, fails at the invocation path. A reused definition key assigns the same BIM type. Omitting the type leaves the occurrence untyped.

## Placement and openings

The resolved transform sequence places the occurrence. `placementParent`, `container` and `decomposition.parent` address keyed invocations independently. An omitted container inherits the spatial ancestor, except on an aggregated part, which has no container. Ordered nesting follows declaration order. A Storey creates its default Site and Building on demand. A civil Site must sit directly under the Project.

Declare a Roof's already-cut geometry and its rectangular opening together using `opening: { slot, frame, sizeX, sizeY, depth }`. The frame is relative to the host. A fill-role Door or Window in a recipe Wall's voids creates the opening and its filler. A retained Wall already contains the cut.

## Property sets

For a direct occurrence, `psets` on the invocation and `semantics.propertySets` contribute to the same named sets. Both may supply the same property if the values agree. A conflict fails projection and identifies the invocation. To export a flat civil product property through this path, include its name and value in an explicitly named set.

Identity-side attributes flow into IFC property sets. A wall carrying `psets: { Pset_WallCommon: { FireRating: 'REI 120', IsExternal: true } }` emits those into `Pset_WallCommon`; spec-level fields (`materialName`, `loadBearing`, `thermalTransmittance` on windows) travel as props. Two walls sharing one cached solid still emit distinct psets, because attributes never touched the geometry path.

## The rules the adapter enforces

- **Explicit keys everywhere identity is minted.** Unkeyed storeys, walls, slabs, or void slots produce a `FAMILIES_UNKEYED_ELEMENT` error (see [the identity page](/families/identity) for why this is not negotiable).
- **Stable keys are single-use.** Two elements resolving to the same key path would be one GlobalId claimed twice; the adapter refuses before building any geometry.
- **Unsupported declarations fail projection.** The diagnostic identifies the invocation key.

## Proof, not promises

The repository carries this pipeline end to end: `packages/brepjs-bim/examples/sampleBuildingFamilies.ts` authors a two-storey building (four walls including Y-running ones, a door, a window, two slabs) as declarative source and writes `sample-building-families.ifc`. The committed fixture is validated by **IfcOpenShell**, an independent IFC implementation sharing no code with the writer:

```
[1] Parsed OK — schema IFC4
[2] Schema validation: PASS (no EXPRESS / where-rule violations)
[3] Spatial structure: 1 project, 1 site, 1 building, 2 storey(s)
[4] GlobalIds: 60 unique, 0 malformed
[5] Geometry: 10/10 products generated a shape
```

A CI gate additionally asserts the export is byte-identical across independent rebuilds and that every key-path-derived GlobalId lands in the file. If you change the projection, the fixture test tells you; if you break the schema, IfcOpenShell does.

## Next steps

- **[Openings & Voids](/families/openings)**: the synthesis model behind the door and window rows above.
- **[Props & Validation](/families/props-and-validation)**: schemas, defaults, and how validated props reach the spec path.
