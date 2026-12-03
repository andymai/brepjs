---
title: The BIM Layer
description: 'brepjs-bim authors IFC4-aligned parametric building elements and a focused IFC4X3 civil bridge profile on brepjs geometry.'
---

# The BIM Layer

`brepjs-bim` turns brepjs geometry into building information. You describe elements as typed parametric specs (a wall is a length, height, thickness, placement, and material, not a mesh); the model assembles them into a building or focused civil spatial structure, layers on property sets, materials, quantities, and classifications, and serializes the result to a valid **IFC-SPF** file. A matching importer reads IFC back in.

```bash
npm install brepjs-bim brepjs web-ifc
```

Two ways in:

- **Through families** (recommended for new models): author a declarative element tree with [brepjs-families](/families/overview) and project it with `familiesToBim`. Identity, openings, and containment come from the tree; GlobalIds derive from key paths and survive reorders. Start at [IFC Export](/families/ifc-export).
- **Direct authoring** with `authoring(document)` when you already know exactly what to build, or when you need elements the families projection does not cover yet.

```typescript
import { authoring } from 'brepjs-bim/authoring';
import { BimDocument } from 'brepjs-bim';
import { toIfc } from 'brepjs-bim/ifc';
import { unwrap } from 'brepjs';

using model = new BimDocument();
const create = authoring(model);
model.init({ name: 'Example' });

const siteId = unwrap(create.addSite({ name: 'Site' }));
const buildingId = unwrap(create.addBuilding({ name: 'Building' }, { placementParent: siteId }));
const storeyId = unwrap(
  create.addStorey({ name: 'Level 1', elevation: 0 }, { placementParent: buildingId })
);
const project = model.getProject();
if (project) model.aggregate(project.localId, siteId);
model.aggregate(siteId, buildingId);
model.aggregate(buildingId, storeyId);

const wall = create.addWall({
  length: 4000,
  height: 3000,
  thickness: 200,
  origin: [0, 0, 0],
  axisX: [1, 0, 0],
  axisZ: [0, 0, 1],
  materialName: 'Concrete',
});
if (wall.ok) {
  unwrap(model.placeIn(wall.value, storeyId));
  unwrap(model.reparent(wall.value, storeyId, 'KEEP_LOCAL'));
}

const ifc = await toIfc(model, { applicationName: 'example-app', applicationVersion: '1' });
// ifc.ok && ifc.value instanceof Uint8Array
```

Three design decisions carry the package:

1. **Typed specs anchor the model.** Every `add*` call validates its spec (zod schemas; the `parse*Spec` functions are exported for standalone use) and stores a typed element. Parametric physical specs build analytical solids, with IFC encoding determined by the element type. Civil spatial elements are body-less, while explicitly arbitrary bodies such as Earthworks Fill serialize as tessellation. Families-projected civil walls and railings always retain the evaluated authored items as an `AUTHORITATIVE` Product Body and export every item as tessellation.
2. **Geometry is unplaced template geometry.** Element solids live in local coordinates; `origin` / `axisX` / `axisZ` are applied by the IFC layer via `IfcLocalPlacement`. `model.placedSolids(ref, 'WORLD')` resolves the entire placement chain.
3. **Document queries and edits.** Use `model.record(ref)` for a fallible lookup. Direct accessors such as `getElement(ref)` require a live reference from the same document.

Dimensions are millimeters everywhere; IFC export emits SI metres. Reading element geometry needs only the brepjs kernel; `toIfc` / `fromIfc` additionally load the `web-ifc` peer dependency.

## Focused civil bridge profile

For IFC4X3, the public Families path supports Project → Site → Bridge → recursively nested Bridge Part, exact Earthworks Fill bodies, and nearest-part product containment. Civil Product semantics route the infrastructure fixture's existing Beam (`beam`, `cross-girder`, `girder`), Column (`pier-stem`), Footing (`pad`), Railing (`guardrail`), Slab (`deck`), and Wall (`wall`) categories to their normal typed BIM elements. Semantic material is used when the element does not separately provide `materialName`.

A physical Family can declare `semantics: { kind: 'occurrence', category: 'MEMBER' }`. Pass a `bodyEvaluator` to copy its evaluated geometry into the document. Use `body.items` for ordered multi-item geometry and `body.frame` to distinguish Local and World inputs. An explicit recipe archetype uses its parametrized geometry. Civil Wall and Railing retain their evaluated Bodies. The Wall route registers authored openings without cutting the Body again. Geometry helpers contribute no physical record. For a proxy, declare category `PROXY`.

Continue with the [element catalog](/bim/elements), [IFC export & import](/bim/ifc), [validation](/bim/validation), and [interop](/bim/interop).

IfcOpenShell 0.8.5 currently reports a tessellation `Normals` schema error for the existing IFC4X3 writer, including single Proxy and retained Families Body items. The verified fixtures still produce the expected shapes and world placement. IFC4X3 schema conformance is not established by those geometry checks.

## Examples

These playground examples build BIM models and export them to IFC.

<RelatedExamples ids="office-building bim-steel-frame bim-curtain-wall bim-datacenter" />
