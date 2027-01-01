---
title: 'Openings & Voids'
description: 'How voids desugar into boolean cuts, when a cut becomes a first-class Opening with identity and relationships, and how host transforms carry openings along.'
---

# Openings & Voids

A hole in a wall is two different things depending on who is asking. To the geometry kernel it is a boolean cut, done and forgotten. To a building model it is an **opening**: an element with identity, related to the wall it voids and the door that fills it. Families keeps both meanings, and the `role` of the voiding element decides which one you get.

## Plain voids: geometry only

Any element placed in a host's `voids` becomes a cut tool:

<!-- @setup -->

```typescript
import { family, el, tTranslate, type Element } from 'brepjs-families';

const Wall = family<{ readonly length: number }>('Wall', (p) =>
  el('Box', {
    size: [p.length, 200, 2700],
    voids: [
      // An anonymous service penetration: cut it, track nothing.
      el('Box', { size: [200, 300, 200], transform: [tTranslate([500, -50, 2200])] }),
    ],
  })
);
```

The tool is projected to IR, cut from the host, and that is the end of it: no key path, no relationships, nothing for an export to see. This is the right shape for holes nobody manages: penetrations, chamfers, sculpting cuts. Tools may overshoot their host freely (the 300 mm depth against a 200 mm wall above); only the intersection is removed.

## Fill-role voids: an Opening is synthesized

Declare a family with `role: 'fill'` and place an _instance of it_ in `voids`, and resolution builds more than a cut:

<!-- @setup -->

```typescript
const Door = family<{
  readonly width: number;
  readonly height: number;
  readonly at: readonly [number, number];
}>(
  'Door',
  (p) =>
    el('Box', {
      size: [p.width, 300, p.height],
      transform: [tTranslate([p.at[0], 0, p.at[1]])],
    }),
  { role: 'fill' }
);

const VoidedWall = family<{ readonly voids: readonly Element[] }>('Wall', (p) =>
  el('Box', { size: [4000, 200, 2700], voids: p.voids })
);

const wall = VoidedWall({
  key: 'south',
  voids: [Door({ key: 'entry', width: 1000, height: 2100, at: [1500, 0] })],
});
```

Resolution synthesizes an `Opening` element between host and filler, with the full relationship triangle:

```mermaid
graph LR
  W["Wall · south"] -->|Voids| O["Opening · south/voids:entry"]
  O -->|Fills| D["Door · south/voids:entry/fill"]
  W -->|Contains| D2["(children as usual)"]
```

- The **opening adopts the void slot's identity**: its path is `south/voids:entry`, built from the _host's_ slot, so it survives the host being moved or renamed elsewhere in the tree. The `:` in the segment is reserved, which makes synthesized paths structurally collision-free against any child key you could write.
- The **filler sits at `/fill`** under the opening and keeps its own props: `width`, `height`, materials, ratings.
- Slot keys follow the same rules as child keys: explicit key if given, index fallback if not, duplicates throw, and an unkeyed slot marks the opening `keyed: false`, which an [IFC export](/families/ifc-export) will refuse.

## Independent opening cutters

By default, a `role: 'fill'` family cuts its host with its own rendered geometry. When the structural hole should differ from the fill solid — for example, a thinner window frame centred inside a thicker wall, or a rough opening larger than the frame — pass an `opening(props)` cutter renderer alongside `role: 'fill'`:

<!-- @run-test -->

```typescript
const RoughWindow = family<{
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly wallThickness: number;
  readonly margin: number;
  readonly at: readonly [number, number];
}>(
  'RoughWindow',
  (p) =>
    el('Box', {
      size: [p.width, p.depth, p.height],
      transform: [tTranslate([p.at[0], (p.wallThickness - p.depth) / 2, p.at[1]])],
    }),
  {
    role: 'fill',
    archetype: 'window',
    opening: (p) =>
      el('Box', {
        size: [p.width + 2 * p.margin, p.wallThickness, p.height + 2 * p.margin],
        transform: [tTranslate([p.at[0] - p.margin, 0, p.at[1] - p.margin])],
      }),
  }
);

const insulatedWall = VoidedWall({
  key: 'insulated',
  voids: [
    RoughWindow({
      key: 'w1',
      width: 1000,
      height: 1000,
      depth: 120,
      wallThickness: 200,
      margin: 100,
      at: [1500, 900],
    }),
  ],
});
```

Like the fill itself, the cutter is authored in the host's local frame and must resolve to a single geometric intrinsic (or an empty `Group` for no cut). Resolution cuts the host and builds the synthesized `Opening` from the cutter while keeping the fill's own geometry untouched on `/fill`.

In `brepjs-bim`, `familiesToBim` derives the exported `IfcOpeningElement` (and cuts recipe walls) directly from that cutter while keeping the filler at its authored position — so the viewport, recipe-wall IFC, and retained-wall IFC stay aligned, including when the rough opening is larger or offset from the frame. Because IFC wall openings are rectangular through-cuts, `familiesToBim` requires a wall-aligned, full-thickness rectangular box as the cutter. Make it with a `Box` element, or with a `Geometry` element whose `node` is a `csg.extrude` of a rectangle that has no holes. An empty `Group` and partial-depth, non-rectangular, or tilted cutters return a clear export error instead of silently diverging. The cutter may overshoot the wall on any side: the export clips the opening to the wall.

## Transforms carry openings

Desugaring order is voids first, then `fuse`, then the host `transform`. Openings and fills are cut in the host's **local frame** and then carried by the host's transform, so this wall and its doorway move as one:

<!-- @run-test -->

```typescript
const MovedWall = family<{ readonly voids: readonly Element[] }>('Wall', (p) =>
  el('Box', {
    size: [4000, 200, 2700],
    voids: p.voids,
    transform: [tTranslate([12000, 0, 0])],
  })
);

const moved = MovedWall({
  key: 'south',
  voids: [Door({ key: 'entry', width: 1000, height: 2100, at: [1500, 0] })],
});
// The door's world position is 12000 + 1500 along X. Its identity is unchanged.
```

Position is geometry; the key path is identity. Relocating a host changes where the opening _is_, never _which opening it is_.

## Orientation on rotated hosts

Walls that run along Y instead of X orient their box accordingly, and their fills do the same (the registry's starter `door` and `window` take an `alongY` flag for exactly this). At export time, the along-wall offset is recovered by projecting the void's frame onto the wall's axis, so a door 1.5 m along a Y-running wall lands 1.5 m along it in IFC too, and a door that would overhang the wall's end fails wall-bounds validation instead of silently clipping.

## What this buys downstream

The synthesized triangle is precisely what IFC wants: `IfcOpeningElement` related to the wall via `IfcRelVoidsElement`, filled via `IfcRelFillsElement`. Because the identity existed from resolution onward, the [export](/families/ifc-export) derives all three GlobalIds from key paths, and a reordered `voids` array with explicit slot keys changes nothing in the file.

## Next steps

- **[IFC Export](/families/ifc-export)**: the full projection, including containment rules and the validated sample building.
- **[Props & Validation](/families/props-and-validation)**: schema-checking fill props like widths and sills before they reach geometry.
