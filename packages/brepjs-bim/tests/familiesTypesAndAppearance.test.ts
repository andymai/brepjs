/**
 * Declarative shared BIM types (`definition`, `definitionKey`), occurrence
 * metadata (`tag`, `description`, `objectType`), and surface appearance
 * (`appearance`) across `resolve` -> `familiesToBim` -> `toIfc` -> `fromIfc`.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { csg, unwrap } from 'brepjs';
import {
  civilSemantics,
  el,
  family,
  resolve,
  tTranslate,
  type Element,
  type OccurrenceIntent,
  type ResolvedElement,
} from 'brepjs-families';
import { familiesToBim } from '../src/families.js';
import { toIfc, toIfcValidated } from '../src/serialize/toIfc.js';
import { fromIfc } from '../src/import/fromIfc.js';
import {
  disposeImportedModel,
  type ImportedElement,
  type ImportedModel,
} from '../src/import/importedModel.js';
import type { BimDocument } from '../src/model/bimDocument.js';
import type { RecordRef } from '../src/identity/recordRef.js';

beforeAll(async () => {
  await initKernel();
}, 30_000);

const PROJECT = { name: 'Types And Appearance', projectId: 'types-appearance-project' };
const META = { applicationName: 'types-appearance-test', applicationVersion: '1' };

const Storey = family<{ readonly children?: readonly Element[] | undefined }>(
  'Storey',
  (p) => el('Group', {}, p.children ?? []),
  { archetype: 'storey' }
);

const Wall = family<{
  readonly length: number;
  readonly height: number;
  readonly thickness: number;
  readonly voids?: readonly Element[] | undefined;
}>(
  'Wall',
  (p) =>
    el('Box', {
      size: [p.length, p.thickness, p.height],
      ...(p.voids ? { voids: p.voids } : {}),
    }),
  { archetype: 'wall' }
);

const Slab = family<{
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
  readonly predefinedType: 'FLOOR' | 'ROOF' | 'LANDING' | 'BASESLAB';
}>('Slab', (p) => el('Box', { size: [p.length, p.width, p.thickness] }), { archetype: 'slab' });

const Roof = family<{
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
  readonly predefinedType?: 'FLAT_ROOF' | 'GABLE_ROOF' | 'NOTDEFINED' | undefined;
  readonly pitch?: number | undefined;
}>('Roof', (p) => el('Box', { size: [p.length, p.width, p.thickness] }), { archetype: 'roof' });

const Footing = family<{
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
}>('Footing', (p) => el('Box', { size: [p.length, p.width, p.thickness] }), {
  archetype: 'footing',
});

const Pile = family<{
  readonly length: number;
  readonly profile: { readonly kind: 'CIRCULAR'; readonly radius: number };
}>('Pile', (p) => el('Cylinder', { radius: p.profile.radius, height: p.length }), {
  archetype: 'pile',
});

const CurtainWall = family<{
  readonly width: number;
  readonly height: number;
  readonly columns: number;
  readonly rows: number;
  readonly panelThickness: number;
  readonly mullionWidth: number;
  readonly mullionDepth: number;
}>('CurtainWall', (p) => el('Box', { size: [p.width, p.panelThickness, p.height] }), {
  archetype: 'curtainWall',
});

const Space = family<{
  readonly length: number;
  readonly width: number;
  readonly height: number;
}>('Space', (p) => el('Box', { size: [p.length, p.width, p.height] }), { archetype: 'space' });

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
  { archetype: 'door', role: 'fill' }
);

const Window = family<{
  readonly width: number;
  readonly height: number;
  readonly at: readonly [number, number];
}>(
  'Window',
  (p) =>
    el('Box', {
      size: [p.width, 300, p.height],
      transform: [tTranslate([p.at[0], 0, p.at[1]])],
    }),
  { archetype: 'window', role: 'fill' }
);

function styleSurfacesFor(imported: ImportedModel, element: ImportedElement) {
  const itemIds = new Set(
    element.geometry.items.map((item) => item.expressId).filter((id): id is number => id !== null)
  );
  return imported.styles.filter((s) => itemIds.has(s.itemExpressId)).flatMap((s) => s.surfaces);
}

function requireRef(idByKeyPath: ReadonlyMap<string, RecordRef>, keyPath: string): RecordRef {
  const ref = idByKeyPath.get(keyPath);
  if (ref === undefined) throw new Error(`Missing ref for '${keyPath}'`);
  return ref;
}

function requireType(imported: ImportedModel, element: ImportedElement) {
  if (element.typeExpressId === undefined) {
    throw new Error(`Missing typeExpressId on '${element.name}'`);
  }
  const type = imported.types.get(element.typeExpressId);
  if (type === undefined) {
    throw new Error(`Missing imported type ${element.typeExpressId} on '${element.name}'`);
  }
  return type;
}

function findByKeyPath(
  model: BimDocument,
  idByKeyPath: ReadonlyMap<string, RecordRef>,
  imported: ImportedModel,
  keyPath: string
): ImportedElement {
  const ref = requireRef(idByKeyPath, keyPath);
  const guid = model.getElement(ref).guid;
  const match = imported.elements.find((e) => e.guid === guid);
  if (match === undefined) throw new Error(`Missing imported element for '${keyPath}'`);
  return match;
}

describe('familiesToBim declarative types, metadata, and surface appearance', () => {
  it('round-trips recipe types (including forward references and role inheritance), merged metadata, and deterministic style names', async () => {
    const tree = resolve(
      Storey({
        key: 'level-1',
        children: [
          // Forward reference: w1 references wall-ext before w2 defines it.
          Wall({
            key: 'w1',
            name: 'North Wall',
            tag: 'W-01',
            description: 'Exterior north facade',
            objectType: 'MasonryWall',
            definitionKey: 'wall-ext',
            material: 'Brick',
            // Opaque without explicit name -> deterministic #rrggbb independent of material.
            appearance: { r: 1, g: 0.5, b: 0 },
            length: 4000,
            height: 2700,
            thickness: 200,
          }),
          Wall({
            key: 'w2',
            name: 'South Wall',
            tag: 'W-02',
            definition: {
              key: 'wall-ext',
              name: 'Exterior Wall 200',
              role: 'STANDARD',
              propertySets: { Pset_WallCommon: { ThermalTransmittance: 0.24 } },
            },
            material: 'Concrete',
            // Translucent without explicit name -> deterministic #rrggbb@0.5 independent of material.
            appearance: { r: 0.2, g: 0.4, b: 0.6, transparency: 0.5 },
            length: 4000,
            height: 2700,
            thickness: 200,
          }),
          // Slab inherits `FLOOR` role automatically when definition.role is omitted.
          Slab({
            key: 'sl1',
            name: 'Floor Slab 1',
            tag: 'SL-01',
            definitionKey: 'slab-floor',
            appearance: { name: 'Polished Concrete', r: 0.7, g: 0.7, b: 0.72, transparency: 0 },
            length: 5000,
            width: 4000,
            thickness: 250,
            predefinedType: 'FLOOR',
          }),
          Slab({
            key: 'sl2',
            name: 'Floor Slab 2',
            definition: { key: 'slab-floor', name: 'Floor Slab 250' },
            length: 5000,
            width: 4000,
            thickness: 250,
            predefinedType: 'FLOOR',
          }),
          // Roof and Pile inherit their spec's predefinedType seamlessly.
          Roof({
            key: 'rf1',
            name: 'Main Roof',
            definition: { key: 'roof-gable', name: 'Gable Roof' },
            length: 6000,
            width: 4000,
            thickness: 200,
            predefinedType: 'GABLE_ROOF',
            pitch: 20,
          }),
          Pile({
            key: 'pl1',
            name: 'Pile P1',
            definition: { key: 'pile-500', name: 'Circular Pile 500' },
            length: 5000,
            profile: { kind: 'CIRCULAR', radius: 250 },
          }),
          // Space supports name, description, objectType, definition, appearance.
          Space({
            key: 'sp1',
            name: 'Office 101',
            description: 'Corner office',
            objectType: 'WorkSpace',
            definition: { key: 'space-office', name: 'Office Space Type' },
            appearance: { r: 0.8, g: 0.9, b: 1, transparency: 0.25 },
            length: 4000,
            width: 3000,
            height: 2700,
          }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;

    // Verify deterministic SurfaceStyleSpec names before IFC serialization.
    const w1Ref = requireRef(projected.idByKeyPath, 'level-1/w1');
    const w2Ref = requireRef(projected.idByKeyPath, 'level-1/w2');
    const sl1Ref = requireRef(projected.idByKeyPath, 'level-1/sl1');
    const sp1Ref = requireRef(projected.idByKeyPath, 'level-1/sp1');
    expect(model.getSurfaceStyle(w1Ref)).toEqual({ name: '#ff8000', r: 1, g: 0.5, b: 0 });
    expect(model.getSurfaceStyle(w2Ref)).toEqual({
      name: '#336699@0.5',
      r: 0.2,
      g: 0.4,
      b: 0.6,
      transparency: 0.5,
    });
    expect(model.getSurfaceStyle(sl1Ref)).toEqual({
      name: 'Polished Concrete',
      r: 0.7,
      g: 0.7,
      b: 0.72,
      transparency: 0,
    });
    expect(model.getSurfaceStyle(sp1Ref)).toEqual({
      name: '#cce6ff@0.25',
      r: 0.8,
      g: 0.9,
      b: 1,
      transparency: 0.25,
    });

    // Verify single merged metadata did not clobber name.
    expect(model.getElement(w1Ref).metadata).toEqual({
      name: 'North Wall',
      tag: 'W-01',
      description: 'Exterior north facade',
      objectType: 'MasonryWall',
    });

    const bytes = unwrap(await toIfc(model, META));
    const imported = unwrap(await fromIfc(bytes));
    try {
      const w1 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/w1');
      const w2 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/w2');
      const sl1 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/sl1');
      const sl2 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/sl2');
      const rf1 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/rf1');
      const pl1 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/pl1');
      const sp1 = findByKeyPath(model, projected.idByKeyPath, imported, 'level-1/sp1');

      expect(w1.name).toBe('North Wall');
      expect(w1.tag).toBe('W-01');
      expect(w1.description).toBe('Exterior north facade');
      expect(w1.objectType).toBe('MasonryWall');
      expect(w1.typeExpressId).toBeDefined();
      expect(w1.typeExpressId).toBe(w2.typeExpressId);
      const wallType = requireType(imported, w1);
      expect(wallType.ifcClass).toBe('IFCWALLTYPE');
      expect(wallType.name).toBe('Exterior Wall 200');
      expect(wallType.predefinedType).toBe('STANDARD');

      expect(sl1.typeExpressId).toBeDefined();
      expect(sl1.typeExpressId).toBe(sl2.typeExpressId);
      expect(requireType(imported, sl1).ifcClass).toBe('IFCSLABTYPE');
      expect(requireType(imported, sl1).predefinedType).toBe('FLOOR');

      expect(requireType(imported, rf1).ifcClass).toBe('IFCROOFTYPE');
      expect(requireType(imported, rf1).predefinedType).toBe('GABLE_ROOF');

      expect(requireType(imported, pl1).ifcClass).toBe('IFCPILETYPE');

      expect(sp1.name).toBe('Office 101');
      expect(sp1.description).toBe('Corner office');
      expect(sp1.objectType).toBe('WorkSpace');
      expect(requireType(imported, sp1).ifcClass).toBe('IFCSPACETYPE');

      expect(styleSurfacesFor(imported, w1)).toEqual([
        expect.objectContaining({ name: '#ff8000', r: 1, g: 0.5, b: 0 }),
      ]);
      expect(styleSurfacesFor(imported, w2)).toEqual([
        expect.objectContaining({
          name: '#336699@0.5',
          r: 0.2,
          g: 0.4,
          b: 0.6,
          transparency: 0.5,
        }),
      ]);
      expect(styleSurfacesFor(imported, sl1)).toEqual([
        expect.objectContaining({
          name: 'Polished Concrete',
          r: 0.7,
          g: 0.7,
          b: 0.72,
          transparency: 0,
        }),
      ]);
      expect(styleSurfacesFor(imported, sp1)).toEqual([
        expect.objectContaining({
          name: '#cce6ff@0.25',
          r: 0.8,
          g: 0.9,
          b: 1,
          transparency: 0.25,
        }),
      ]);
    } finally {
      disposeImportedModel(imported);
    }
  });

  it('round-trips forward definitionKey, metadata, and appearance on hosted Door and Window fills', async () => {
    const CivilWall = family<{ readonly voids?: readonly Element[] | undefined }>(
      'CivilWall',
      (p) => el('Box', { size: [4000, 200, 2700], ...(p.voids ? { voids: p.voids } : {}) }),
      {
        semantics: civilSemantics({
          kind: 'product',
          category: 'wall',
          role: 'wall',
          material: 'Concrete',
          dimensionsMm: { length: 4000, width: 200, height: 2700 },
        }),
      }
    );

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          Wall({
            key: 'w1',
            length: 4000,
            height: 2700,
            thickness: 200,
            voids: [
              // Forward reference to door-std defined on the second wall's door!
              Door({
                key: 'd1',
                name: 'Entry Door',
                tag: 'D-101',
                description: 'Main entry leaf',
                objectType: 'TimberDoor',
                definitionKey: 'door-std',
                appearance: { name: 'Oak Door', r: 0.6, g: 0.35, b: 0.15 },
                width: 900,
                height: 2100,
                at: [500, 0],
              }),
              Window({
                key: 'win1',
                name: 'Bay Window',
                tag: 'WN-1',
                definition: { key: 'win-std', name: 'Fixed Window 1200x1000' },
                appearance: { r: 0.5, g: 0.8, b: 0.95, transparency: 0.7 },
                width: 1200,
                height: 1000,
                at: [2000, 900],
              }),
            ],
          }),
          CivilWall({
            key: 'cw1',
            name: 'Retained Wall',
            tag: 'CW-1',
            definition: { key: 'civil-wall-200', name: 'Civil Wall 200' },
            appearance: { r: 0.55, g: 0.55, b: 0.55 },
            voids: [
              Door({
                key: 'd2',
                name: 'Service Door',
                definition: { key: 'door-std', name: 'Standard Door 900x2100' },
                width: 900,
                height: 2100,
                at: [500, 0],
              }),
            ],
          }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const bytes = unwrap(await toIfc(model, META));
    const imported = unwrap(await fromIfc(bytes));
    try {
      const d1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/w1/voids:d1/fill');
      const d2 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/cw1/voids:d2/fill');
      const win1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/w1/voids:win1/fill');
      const cw1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/cw1');
      const opening1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/w1/voids:d1');

      expect(d1.name).toBe('Entry Door');
      expect(d1.tag).toBe('D-101');
      expect(d1.description).toBe('Main entry leaf');
      expect(d1.objectType).toBe('TimberDoor');
      expect(d1.typeExpressId).toBeDefined();
      expect(d1.typeExpressId).toBe(d2.typeExpressId);
      expect(requireType(imported, d1).ifcClass).toBe('IFCDOORTYPE');
      expect(requireType(imported, win1).ifcClass).toBe('IFCWINDOWTYPE');
      expect(requireType(imported, cw1).ifcClass).toBe('IFCWALLTYPE');
      expect(cw1.tag).toBe('CW-1');

      // Synthesized opening stays untyped and unstyled.
      expect(opening1.typeExpressId).toBeUndefined();
      expect(styleSurfacesFor(imported, opening1)).toEqual([]);

      expect(styleSurfacesFor(imported, d1)).toEqual([
        expect.objectContaining({ name: 'Oak Door', r: 0.6, g: 0.35, b: 0.15 }),
      ]);
      expect(styleSurfacesFor(imported, win1)).toEqual([
        expect.objectContaining({
          name: '#80ccf2@0.7',
          r: 0.5,
          g: 0.8,
          b: 0.95,
          transparency: 0.7,
        }),
      ]);
      expect(styleSurfacesFor(imported, cw1)).toEqual([
        expect.objectContaining({ name: '#8c8c8c', r: 0.55, g: 0.55, b: 0.55 }),
      ]);
    } finally {
      disposeImportedModel(imported);
    }
  });

  it('propagates CurtainWall appearance onto generated PLATE/MEMBER children while preserving IFCCURTAINWALLTYPE and metadata', async () => {
    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          CurtainWall({
            key: 'cw1',
            name: 'Lobby Facade',
            tag: 'CW-100',
            description: 'Double-glazed facade',
            objectType: 'UnitizedFacade',
            definition: { key: 'cw-facade', name: 'Lobby Curtain Wall Type' },
            appearance: { name: 'Tinted Glass', r: 0.3, g: 0.6, b: 0.8, transparency: 0.4 },
            width: 4000,
            height: 3000,
            columns: 2,
            rows: 1,
            panelThickness: 30,
            mullionWidth: 60,
            mullionDepth: 100,
          }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;

    const cwRef = requireRef(projected.idByKeyPath, 's1/cw1');
    const children = model.getChildren(cwRef);
    expect(children.length).toBeGreaterThan(0);
    for (const child of children) {
      expect(model.getSurfaceStyle(child.localId)).toEqual({
        name: 'Tinted Glass',
        r: 0.3,
        g: 0.6,
        b: 0.8,
        transparency: 0.4,
      });
    }

    const bytes = unwrap(await toIfc(model, META));
    const imported = unwrap(await fromIfc(bytes));
    try {
      const cw = findByKeyPath(model, projected.idByKeyPath, imported, 's1/cw1');
      expect(cw.name).toBe('Lobby Facade');
      expect(cw.tag).toBe('CW-100');
      expect(cw.description).toBe('Double-glazed facade');
      expect(cw.objectType).toBe('UnitizedFacade');
      expect(requireType(imported, cw).ifcClass).toBe('IFCCURTAINWALLTYPE');

      const panelAndMullionIds = imported.elements
        .filter((e) => e.category === 'PLATE' || e.category === 'MEMBER')
        .flatMap((e) =>
          e.geometry.items.map((item) => item.expressId).filter((id): id is number => id !== null)
        );
      expect(panelAndMullionIds.length).toBeGreaterThan(0);
      expect(imported.styles.map((s) => s.itemExpressId)).toEqual(
        expect.arrayContaining(panelAndMullionIds)
      );
      for (const assignment of imported.styles) {
        expect(assignment.surfaces).toEqual([
          expect.objectContaining({
            name: 'Tinted Glass',
            r: 0.3,
            g: 0.6,
            b: 0.8,
            transparency: 0.4,
          }),
        ]);
      }
    } finally {
      disposeImportedModel(imported);
    }
  });

  it('supports civil spatial descriptions, EarthworksFill metadata+appearance, and civil direct product types in IFC4X3', async () => {
    const Site = family<{ readonly children?: readonly Element[] | undefined }>(
      'Site',
      (p) => el('Group', {}, p.children ?? []),
      {
        semantics: civilSemantics({
          kind: 'site',
          category: 'site',
          role: 'transport-site',
          composition: 'element',
        }),
      }
    );
    const Bridge = family<{ readonly children?: readonly Element[] | undefined }>(
      'Bridge',
      (p) => el('Group', {}, p.children ?? []),
      {
        semantics: civilSemantics({
          kind: 'facility',
          category: 'bridge',
          role: 'girder',
          composition: 'element',
        }),
      }
    );
    const BridgePart = family<{ readonly children?: readonly Element[] | undefined }>(
      'BridgePart',
      (p) => el('Group', {}, p.children ?? []),
      {
        semantics: civilSemantics({
          kind: 'spatial-part',
          category: 'bridge-part',
          role: 'substructure',
          composition: 'element',
          subdivision: 'vertical',
        }),
      }
    );
    const EarthFill = family('EarthFill', () => el('Box', { size: [4000, 3000, 800] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'earthworks-fill',
        role: 'embankment',
        material: 'Compacted earth',
        dimensionsMm: { length: 4000, width: 3000, height: 800 },
      }),
    });
    const CivilGirder = family('CivilGirder', () => el('Box', { size: [6000, 400, 600] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'beam',
        role: 'girder',
        material: 'Steel',
        dimensionsMm: { length: 6000, width: 400, height: 600 },
      }),
    });

    const tree = resolve(
      Site({
        key: 'site-1',
        name: 'River Crossing',
        description: 'North-south transport corridor',
        children: [
          Bridge({
            key: 'br-1',
            name: 'Viaduct A',
            description: 'Composite girder viaduct',
            children: [
              BridgePart({
                key: 'sub-1',
                name: 'South Abutment',
                description: 'South embankment zone',
                children: [
                  EarthFill({
                    key: 'ef-1',
                    name: 'Approach Embankment',
                    tag: 'EF-01',
                    description: 'Compacted structural fill',
                    objectType: 'GravelFill',
                    appearance: { name: 'Earth Brown', r: 0.45, g: 0.32, b: 0.2 },
                  }),
                  CivilGirder({
                    key: 'g-1',
                    name: 'Girder 1',
                    tag: 'G-01',
                    definitionKey: 'girder-std',
                    appearance: { r: 0.3, g: 0.35, b: 0.4 },
                  }),
                  CivilGirder({
                    key: 'g-2',
                    name: 'Girder 2',
                    definition: { key: 'girder-std', name: 'Steel Bridge Girder' },
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const bytes = unwrap(await toIfc(model, { ...META, ifcSchema: 'IFC4X3' }));
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("'North-south transport corridor'");
    expect(text).toContain("'Composite girder viaduct'");
    expect(text).toContain("'South embankment zone'");

    const imported = unwrap(await fromIfc(bytes));
    try {
      const ef = findByKeyPath(model, projected.idByKeyPath, imported, 'site-1/br-1/sub-1/ef-1');
      const g1 = findByKeyPath(model, projected.idByKeyPath, imported, 'site-1/br-1/sub-1/g-1');
      const g2 = findByKeyPath(model, projected.idByKeyPath, imported, 'site-1/br-1/sub-1/g-2');

      expect(ef.name).toBe('Approach Embankment');
      expect(ef.tag).toBe('EF-01');
      expect(ef.description).toBe('Compacted structural fill');
      expect(ef.objectType).toBe('GravelFill');
      expect(styleSurfacesFor(imported, ef)).toEqual([
        expect.objectContaining({ name: 'Earth Brown', r: 0.45, g: 0.32, b: 0.2 }),
      ]);

      expect(g1.tag).toBe('G-01');
      expect(g1.typeExpressId).toBeDefined();
      expect(g1.typeExpressId).toBe(g2.typeExpressId);
      expect(requireType(imported, g1).ifcClass).toBe('IFCBEAMTYPE');
      expect(requireType(imported, g1).predefinedType).toBe('BEAM');
    } finally {
      disposeImportedModel(imported);
    }

    // EarthworksFill rejects definition / definitionKey explicitly.
    const badFill = resolve(
      Site({
        key: 'site-bad',
        children: [
          Bridge({
            key: 'br-bad',
            children: [
              BridgePart({
                key: 'sub-bad',
                children: [
                  EarthFill({
                    key: 'ef-bad',
                    definition: { key: 'ef-type', name: 'Bad Fill Type' },
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
    const fillErr = familiesToBim(badFill, { project: PROJECT, bodyEvaluator: evaluator });
    if (fillErr.ok) fillErr.value.model[Symbol.dispose]();
    expect(fillErr).toMatchObject({
      ok: false,
      error: {
        code: 'FAMILIES_UNSUPPORTED_TYPE_DEFINITION',
        metadata: { keyPath: 'site-bad/br-bad/sub-bad/ef-bad' },
      },
    });
  });

  it('round-trips OccurrenceIntent and JSX identity/appearance on direct occurrences and ElementAssembly', async () => {
    const Member = family<{
      readonly intent: OccurrenceIntent;
      readonly defaultStyle?:
        | { readonly name?: string; readonly r: number; readonly g: number; readonly b: number }
        | undefined;
    }>('Member', () => el('Box', { size: [1000, 120, 120] }), {
      semantics: (p) => p.intent,
      identity: (p) => (p.defaultStyle ? { appearance: p.defaultStyle } : undefined),
    });
    const Assembly = family('Assembly', () => el('Group', {}), {
      semantics: { kind: 'occurrence', category: 'ELEMENT_ASSEMBLY' },
    });

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          Member({
            key: 'm1',
            name: 'Strut 1',
            tag: 'M-01',
            description: 'Diagonal brace',
            objectType: 'TubeBrace',
            definitionKey: 'brace-type',
            defaultStyle: { name: 'Galvanized', r: 0.72, g: 0.75, b: 0.78 },
            intent: {
              kind: 'occurrence',
              category: 'MEMBER',
              metadata: { name: 'Intent Fallback Name' },
            },
          }),
          Member({
            key: 'm2',
            name: 'Strut 2',
            definition: { key: 'brace-type', name: 'Steel Brace' },
            appearance: { r: 0.1, g: 0.2, b: 0.3 },
            intent: { kind: 'occurrence', category: 'MEMBER' },
          }),
          Assembly({
            key: 'asm1',
            name: 'Truss Assembly',
            tag: 'ASM-1',
            description: 'Roof truss module',
            objectType: 'SteelTruss',
            definition: { key: 'truss-type', name: 'Truss Type A' },
          }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const bytes = unwrap(await toIfc(model, META));
    const imported = unwrap(await fromIfc(bytes));
    try {
      const m1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/m1');
      const m2 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/m2');
      const asm1 = findByKeyPath(model, projected.idByKeyPath, imported, 's1/asm1');

      expect(m1.name).toBe('Strut 1');
      expect(m1.tag).toBe('M-01');
      expect(m1.description).toBe('Diagonal brace');
      expect(m1.objectType).toBe('TubeBrace');
      expect(m1.typeExpressId).toBe(m2.typeExpressId);
      expect(requireType(imported, m1).ifcClass).toBe('IFCMEMBERTYPE');
      expect(styleSurfacesFor(imported, m1)).toEqual([
        expect.objectContaining({ name: 'Galvanized', r: 0.72, g: 0.75, b: 0.78 }),
      ]);
      expect(styleSurfacesFor(imported, m2)).toEqual([
        expect.objectContaining({ name: '#1a334d', r: 0.1, g: 0.2, b: 0.3 }),
      ]);

      expect(asm1.name).toBe('Truss Assembly');
      expect(asm1.tag).toBe('ASM-1');
      expect(asm1.description).toBe('Roof truss module');
      expect(asm1.objectType).toBe('SteelTruss');
      expect(requireType(imported, asm1).ifcClass).toBe('IFCELEMENTASSEMBLYTYPE');
    } finally {
      disposeImportedModel(imported);
    }

    // Bodyless ElementAssembly rejects appearance explicitly.
    const badAssembly = resolve(
      Storey({
        key: 's2',
        children: [Assembly({ key: 'asm-bad', appearance: { r: 1, g: 0, b: 0 } })],
      })
    );
    const asmErr = familiesToBim(badAssembly, { project: PROJECT, bodyEvaluator: evaluator });
    if (asmErr.ok) asmErr.value.model[Symbol.dispose]();
    expect(asmErr).toMatchObject({
      ok: false,
      error: {
        code: 'FAMILIES_UNSUPPORTED_APPEARANCE',
        metadata: { keyPath: 's2/asm-bad' },
      },
    });
  });

  it('rejects unsupported spatial/unrouted identity fields, Space tag, role/definition conflicts, and malformed hand-built ResolvedElements', () => {
    // 1. Storey rejects appearance, definition, definitionKey, tag, objectType, description.
    for (const badProp of [
      { appearance: { r: 1, g: 0, b: 0 } },
      { definition: { key: 'st', name: 'Storey Type' } },
      { definitionKey: 'st' },
      { tag: 'L-1' },
      { objectType: 'Level' },
      { description: 'Not supported on storey' },
    ] as const) {
      const r = familiesToBim(resolve(Storey({ key: 's1', ...badProp })), { project: PROJECT });
      if (r.ok) r.value.model[Symbol.dispose]();
      expect(r).toMatchObject({
        ok: false,
        error: { code: 'FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY', metadata: { keyPath: 's1' } },
      });
    }

    // 2. Civil Site rejects appearance, definition, tag, objectType (description is allowed).
    const Site = family('Site', () => el('Group', {}), {
      semantics: civilSemantics({
        kind: 'site',
        category: 'site',
        role: 'transport-site',
        composition: 'element',
      }),
    });
    for (const badProp of [
      { appearance: { r: 1, g: 0, b: 0 } },
      { definitionKey: 'site-type' },
      { tag: 'S-1' },
      { objectType: 'Plot' },
    ] as const) {
      const r = familiesToBim(resolve(Site({ key: 'site-1', ...badProp })), { project: PROJECT });
      if (r.ok) r.value.model[Symbol.dispose]();
      expect(r).toMatchObject({
        ok: false,
        error: { code: 'FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY', metadata: { keyPath: 'site-1' } },
      });
    }

    // 3. Space with tag is rejected at projection time (IfcSpace has no Tag attribute).
    const taggedSpace = familiesToBim(
      resolve(
        Storey({
          key: 's1',
          children: [
            Space({
              key: 'sp1',
              name: 'Room 1',
              tag: 'RM-1',
              length: 3000,
              width: 3000,
              height: 2700,
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    if (taggedSpace.ok) taggedSpace.value.model[Symbol.dispose]();
    expect(taggedSpace).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_UNSUPPORTED_METADATA', metadata: { keyPath: 's1/sp1' } },
    });

    // 3b. Unrouted container carrying product identity fails explicitly rather than silently dropping it.
    const unroutedAppearance = familiesToBim(
      resolve(
        Storey({
          key: 's1',
          children: [el('Group', { key: 'g1', appearance: { r: 1, g: 0, b: 0 } })],
        })
      ),
      { project: PROJECT }
    );
    if (unroutedAppearance.ok) unroutedAppearance.value.model[Symbol.dispose]();
    expect(unroutedAppearance).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY', metadata: { keyPath: 's1/g1' } },
    });

    // 4. Conflicting definitions across two elements sharing a key fail with CONFLICTING_TYPE_DEFINITION.
    const conflictingDefs = familiesToBim(
      resolve(
        Storey({
          key: 's1',
          children: [
            Wall({
              key: 'w1',
              definition: { key: 'shared', name: 'Wall A' },
              length: 3000,
              height: 2700,
              thickness: 200,
            }),
            Wall({
              key: 'w2',
              definition: { key: 'shared', name: 'Wall B' },
              length: 3000,
              height: 2700,
              thickness: 200,
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    if (conflictingDefs.ok) conflictingDefs.value.model[Symbol.dispose]();
    expect(conflictingDefs).toMatchObject({
      ok: false,
      error: { code: 'CONFLICTING_TYPE_DEFINITION', metadata: { keyPath: 's1/w2' } },
    });

    // 5. Incompatible Slab roles sharing definitionKey fail with INCOMPATIBLE_TYPE.
    const roleMismatch = familiesToBim(
      resolve(
        Storey({
          key: 's1',
          children: [
            Slab({
              key: 'sl-floor',
              definition: { key: 'slab-shared', name: 'Floor Slab' },
              length: 3000,
              width: 3000,
              thickness: 200,
              predefinedType: 'FLOOR',
            }),
            Slab({
              key: 'sl-roof',
              definitionKey: 'slab-shared',
              length: 3000,
              width: 3000,
              thickness: 200,
              predefinedType: 'ROOF',
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    if (roleMismatch.ok) roleMismatch.value.model[Symbol.dispose]();
    expect(roleMismatch).toMatchObject({
      ok: false,
      error: { code: 'INCOMPATIBLE_TYPE', metadata: { keyPath: 's1/sl-roof' } },
    });

    // 5b. Two elements with identical inline definitions omitting role but different predefinedType report the inferred role.
    const inferredRoleConflict = familiesToBim(
      resolve(
        Storey({
          key: 's1',
          children: [
            Slab({
              key: 'sl-floor',
              definition: { key: 'slab-shared', name: 'Shared Slab' },
              predefinedType: 'FLOOR',
              length: 4000,
              width: 3000,
              thickness: 200,
            }),
            Slab({
              key: 'sl-roof',
              definition: { key: 'slab-shared', name: 'Shared Slab' },
              predefinedType: 'ROOF',
              length: 4000,
              width: 3000,
              thickness: 200,
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    if (inferredRoleConflict.ok) inferredRoleConflict.value.model[Symbol.dispose]();
    expect(inferredRoleConflict).toMatchObject({
      ok: false,
      error: {
        code: 'CONFLICTING_TYPE_DEFINITION',
        metadata: { keyPath: 's1/sl-roof', inferredRole: 'ROOF' },
      },
    });
    if (!inferredRoleConflict.ok) {
      expect(inferredRoleConflict.error.message).toContain("inherited role 'ROOF'");
    }

    // 6. Hand-built ResolvedElement boundary validation catches malformed attributes and OccurrenceIntent conflicts.
    const validBase = resolve(
      Storey({
        key: 's1',
        children: [Wall({ key: 'w1', length: 3000, height: 2700, thickness: 200 })],
      })
    );
    const firstChild = validBase.children[0];
    if (firstChild === undefined) throw new Error('Expected wall child');
    const badHandBuiltWall: ResolvedElement = {
      ...validBase,
      children: [
        {
          ...firstChild,
          attributes: { appearance: { r: 2, g: 0, b: 0 } },
        },
      ],
    };
    const handBuiltErr = familiesToBim(badHandBuiltWall, { project: PROJECT });
    if (handBuiltErr.ok) handBuiltErr.value.model[Symbol.dispose]();
    expect(handBuiltErr).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_INVALID_IDENTITY', metadata: { keyPath: 's1/w1' } },
    });

    const handBuiltOccurrenceConflict: ResolvedElement = {
      ...validBase,
      children: [
        {
          ...firstChild,
          archetype: undefined,
          semantics: {
            kind: 'occurrence',
            category: 'MEMBER',
            metadata: { tag: 'INTENT-TAG' },
          },
          attributes: { tag: 'ATTR-TAG' },
        },
      ],
    };
    using evaluator = new csg.Evaluator();
    const conflictErr = familiesToBim(handBuiltOccurrenceConflict, {
      project: PROJECT,
      bodyEvaluator: evaluator,
    });
    if (conflictErr.ok) conflictErr.value.model[Symbol.dispose]();
    expect(conflictErr).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_UNSUPPORTED_INTENT', metadata: { keyPath: 's1/w1' } },
    });
  });

  it('leaves repeated untyped invocations without any IfcTypeProduct', async () => {
    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          Wall({ key: 'w1', length: 4000, height: 2700, thickness: 200 }),
          Wall({ key: 'w2', length: 4000, height: 2700, thickness: 200 }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    expect(model.getTypeDefinitions()).toEqual([]);

    const bytes = unwrap(await toIfc(model, META));
    const imported = unwrap(await fromIfc(bytes, { skipGeometry: true }));
    try {
      expect(imported.types.size).toBe(0);
    } finally {
      disposeImportedModel(imported);
    }
  });

  it('preserves JSX name/tag when OccurrenceIntent metadata has undefined optional fields and avoids @0 style suffix', () => {
    const MemberWithOptionalMeta = family<{
      readonly label?: string | undefined;
      readonly mark?: string | undefined;
    }>('MemberWithOptionalMeta', () => el('Box', { size: [1000, 100, 100] }), {
      semantics: (p) => ({
        kind: 'occurrence',
        category: 'MEMBER',
        metadata: { name: p.label, tag: p.mark } as unknown as NonNullable<
          OccurrenceIntent['metadata']
        >,
      }),
      identity: {
        appearance: { r: 0.5, g: 0.25, b: 0.1, transparency: 0.00001 },
      },
    });

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          MemberWithOptionalMeta({
            key: 'm1',
            name: 'JSX Member Name',
            tag: 'JSX-M1',
          }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;
    const ref = projected.idByKeyPath.get('s1/m1');
    if (ref === undefined) throw new Error('Missing m1 ref');
    expect(model.getElement(ref).metadata).toEqual({ name: 'JSX Member Name', tag: 'JSX-M1' });
    const style = model.getSurfaceStyle(ref);
    expect(style?.name).toBe('#80401a');
    expect(style?.name).not.toContain('@0');
  });

  it('supports typed roles on Roof/Footing/Pile with omitted predefinedType, identity classifications, Storey trimmed names, and rejects SPACE tag via OccurrenceIntent', async () => {
    const ClassifiedWall = family<{
      readonly length: number;
      readonly height: number;
      readonly thickness: number;
    }>('ClassifiedWall', (p) => Wall(p), {
      identity: {
        classification: { system: 'Uniclass', code: 'Ss_25_10', description: 'Wall system' },
      },
    });
    const OccSpace = family('OccSpace', () => el('Box', { size: [3000, 3000, 2700] }), {
      semantics: { kind: 'occurrence', category: 'SPACE', metadata: { tag: 'SP-1' } },
    });

    const tree = resolve(
      Storey({
        key: 's-roles',
        name: '   ',
        children: [
          Roof({
            key: 'rf1',
            length: 4000,
            width: 3000,
            thickness: 250,
            definition: { key: 'roof-flat', name: 'Flat Roof Type', role: 'FLAT_ROOF' },
          }),
          Footing({
            key: 'ft1',
            length: 1200,
            width: 1200,
            thickness: 500,
            definition: { key: 'footing-pad', name: 'Pad Footing Type', role: 'PAD_FOOTING' },
          }),
          Pile({
            key: 'pl1',
            length: 5000,
            profile: { kind: 'CIRCULAR', radius: 250 },
            definition: { key: 'pile-bored', name: 'Bored Pile Type', role: 'BORED' },
          }),
          ClassifiedWall({ key: 'cw1', length: 3000, height: 2700, thickness: 200 }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;

    const storeyRef = requireRef(projected.idByKeyPath, 's-roles');
    const storeyRecord = model.getElement(storeyRef);
    expect(storeyRecord.category === 'STOREY' ? storeyRecord.spec.name : '').toBe('s-roles');

    const validated = unwrap(await toIfcValidated(model, { ...META, requireStableKeys: true }));
    expect(validated.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const imported = unwrap(await fromIfc(validated.bytes, { skipGeometry: true }));
    try {
      const rf = findByKeyPath(model, projected.idByKeyPath, imported, 's-roles/rf1');
      const ft = findByKeyPath(model, projected.idByKeyPath, imported, 's-roles/ft1');
      const pl = findByKeyPath(model, projected.idByKeyPath, imported, 's-roles/pl1');
      const cw = findByKeyPath(model, projected.idByKeyPath, imported, 's-roles/cw1');
      expect(requireType(imported, rf).predefinedType).toBe('FLAT_ROOF');
      expect(requireType(imported, ft).predefinedType).toBe('PAD_FOOTING');
      expect(requireType(imported, pl).predefinedType).toBe('BORED');
      expect(cw.classifications).toHaveLength(1);
      const cwClass = cw.classifications[0];
      expect(cwClass?.system?.name).toBe('Uniclass');
      expect(cwClass?.references).toHaveLength(1);
      expect(cwClass?.references[0]).toMatchObject({ code: 'Ss_25_10', name: 'Wall system' });
    } finally {
      disposeImportedModel(imported);
    }

    using evaluator = new csg.Evaluator();
    const spaceTagErr = familiesToBim(
      resolve(Storey({ key: 's-space', children: [OccSpace({ key: 'sp1' })] })),
      { project: PROJECT, bodyEvaluator: evaluator }
    );
    if (spaceTagErr.ok) spaceTagErr.value.model[Symbol.dispose]();
    expect(spaceTagErr).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_UNSUPPORTED_METADATA', metadata: { keyPath: 's-space/sp1' } },
    });

    const AnonymousCut = family('AnonymousCut', () => el('Box', { size: [400, 400, 400] }), {
      role: 'fill',
    });
    const ProxyHost = family<{ readonly voids?: readonly Element[] }>(
      'ProxyHost',
      (p) => el('Box', { size: [2000, 400, 2000], voids: p.voids }),
      { semantics: { kind: 'occurrence', category: 'PROXY' } }
    );
    const proxyVoidIdentityErr = familiesToBim(
      resolve(
        Storey({
          key: 's-proxy-void',
          children: [
            ProxyHost({
              key: 'px',
              voids: [
                AnonymousCut({
                  key: 'cut1',
                  appearance: { r: 0.9, g: 0.1, b: 0.1 },
                }),
              ],
            }),
          ],
        })
      ),
      { project: PROJECT, bodyEvaluator: evaluator }
    );
    if (proxyVoidIdentityErr.ok) proxyVoidIdentityErr.value.model[Symbol.dispose]();
    expect(proxyVoidIdentityErr).toMatchObject({
      ok: false,
      error: {
        code: 'FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY',
        metadata: { keyPath: 's-proxy-void/px/voids:cut1/fill' },
      },
    });
  });

  it('writes NOTDEFINED on occurrences that have no type', async () => {
    const tree = resolve(
      Storey({
        key: 's',
        children: [
          Footing({ key: 'ft', length: 1200, width: 1200, thickness: 500 }),
          Pile({ key: 'pl', length: 5000, profile: { kind: 'CIRCULAR', radius: 250 } }),
          Roof({
            key: 'rf',
            length: 4000,
            width: 3000,
            thickness: 250,
            predefinedType: 'NOTDEFINED',
          }),
        ],
      })
    );
    using model = unwrap(familiesToBim(tree, { project: PROJECT })).model;
    const step = new TextDecoder().decode(unwrap(await toIfc(model, META)));
    for (const entity of ['IFCFOOTING', 'IFCPILE', 'IFCROOF']) {
      const line = step.split('\n').find((l) => l.includes(`=${entity}(`));
      expect(line, entity).toContain('.NOTDEFINED.');
    }
  });

  it('keeps labels on the body of a render function out of the IFC name, material and psets', () => {
    const LabelledWall = family<{
      readonly length: number;
      readonly height: number;
      readonly thickness: number;
    }>(
      'LabelledWall',
      (p) =>
        el('Box', {
          size: [p.length, p.thickness, p.height],
          name: 'body-box',
          material: 'preview-grey',
          psets: { Preview: { Layer: 'body' } },
          classification: { system: 'Preview', code: 'body' },
        }),
      { archetype: 'wall' }
    );
    const Panel = family<{ readonly size: readonly [number, number, number] }>('Panel', (p) =>
      el('Box', { size: p.size })
    );
    const PanelWall = family<{
      readonly length: number;
      readonly height: number;
      readonly thickness: number;
    }>(
      'PanelWall',
      (p) =>
        Panel({
          size: [p.length, p.thickness, p.height],
          name: 'panel',
          material: 'preview-grey',
          psets: { Pset_WallCommon: { FireRating: 'preview' } },
          classification: { system: 'Preview', code: 'panel' },
          tag: 'P-01',
        }),
      { archetype: 'wall' }
    );
    const NamedPanelWall = family<{
      readonly length: number;
      readonly height: number;
      readonly thickness: number;
    }>('NamedPanelWall', (p) => PanelWall({ ...p, name: 'W-02', material: 'Brick' }));
    const size = { length: 3000, height: 2700, thickness: 200 };
    const tree = resolve(
      Storey({
        key: 's',
        children: [
          LabelledWall({ key: 'plain', ...size }),
          LabelledWall({ key: 'named', ...size, name: 'W-01', material: 'Brick' }),
          PanelWall({ key: 'nested', ...size }),
          NamedPanelWall({ key: 'wrapped', ...size }),
        ],
      })
    );
    expect(tree.children[0]?.attributes).toEqual({});
    expect(tree.children[1]?.attributes).toEqual({ name: 'W-01', material: 'Brick' });
    expect(tree.children[2]?.attributes).toEqual({ tag: 'P-01' });
    expect(tree.children[3]?.attributes).toEqual({ name: 'W-02', material: 'Brick', tag: 'P-01' });
    expect(resolve(el('Box', { size: [1, 1, 1], name: 'root' })).attributes.name).toBe('root');
    const Unmapped = family('Unmapped', () => el('Box', { size: [1, 1, 1], name: 'body-box' }));
    expect(resolve(Unmapped({ key: 'u' })).attributes).toEqual({});

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    for (const [key, material] of [
      ['plain', 'Default'],
      ['nested', 'Default'],
      ['wrapped', 'Brick'],
    ]) {
      const { spec } = model.getElement(requireRef(projected.idByKeyPath, `s/${key}`));
      expect(spec, key).toMatchObject({ materialName: material });
      expect(spec, key).not.toHaveProperty('fireRating');
      expect(spec, key).not.toHaveProperty('classification');
      expect(['body-box', 'panel'], key).not.toContain(spec && 'name' in spec ? spec.name : '');
    }
  });

  it('writes the classification of a storey and of a civil site', async () => {
    const Site = family<{ readonly children?: readonly Element[] | undefined }>(
      'Site',
      (p) => el('Group', {}, p.children ?? []),
      {
        semantics: civilSemantics({
          kind: 'site',
          category: 'site',
          role: 'transport-site',
          composition: 'element',
        }),
      }
    );
    const classification = { system: 'Uniclass', code: 'SL_10', description: 'Level' };
    for (const [element, entity] of [
      [Storey({ key: 'a', classification }), 'IFCBUILDINGSTOREY'],
      [Site({ key: 'a', classification }), 'IFCSITE'],
    ] as const) {
      using model = unwrap(familiesToBim(resolve(element), { project: PROJECT })).model;
      const validated = unwrap(await toIfcValidated(model, { ...META, ifcSchema: 'IFC4X3' }));
      expect(validated.report.issues.filter((i) => i.severity === 'error')).toEqual([]);
      const lines = new TextDecoder().decode(validated.bytes).split('\n');
      const id = lines.filter((l) => l.includes(`=${entity}(`)).map((l) => l.split('=')[0]);
      const relation = lines.find((l) => l.includes('=IFCRELASSOCIATESCLASSIFICATION('));
      expect(
        lines.some((l) => l.includes('=IFCCLASSIFICATIONREFERENCE(') && l.includes('SL_10'))
      ).toBe(true);
      expect(id.some((ref) => ref !== undefined && relation?.includes(`(${ref})`))).toBe(true);
    }
  });

  it('writes one association for a classification that the intent and the call share', async () => {
    const Brace = family('Brace', () => el('Box', { size: [1000, 100, 100] }), {
      semantics: {
        kind: 'occurrence',
        category: 'MEMBER',
        classifications: [{ system: 'Uniclass', code: 'Ss_25_10' }],
      },
    });
    for (const [classification, count] of [
      [{ code: 'Ss_25_10', system: 'Uniclass' }, 1],
      [{ code: 'Ss_30_20', system: 'Uniclass' }, 2],
    ] as const) {
      const tree = resolve(Storey({ key: 's', children: [Brace({ key: 'b', classification })] }));
      using evaluator = new csg.Evaluator();
      using model = unwrap(
        familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator })
      ).model;
      const step = new TextDecoder().decode(unwrap(await toIfc(model, META)));
      expect(step.match(/=IFCRELASSOCIATESCLASSIFICATION\(/g)).toHaveLength(count);
    }
  });
});
