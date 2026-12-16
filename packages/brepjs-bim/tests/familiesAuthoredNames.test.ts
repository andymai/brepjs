/**
 * Authored `name` preservation across `familiesToBim` -> `toIfc` -> `fromIfc`:
 * covers recipe routes, civil-body routes, hosted Door/Window fills,
 * unauthored default fallbacks, and whitespace-only handling.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { csg, unwrap } from 'brepjs';
import {
  civilSemantics,
  el,
  family,
  resolve,
  tRotate,
  tTranslate,
  type Element,
} from 'brepjs-families';
import { familiesToBim } from '../src/families.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { fromIfc } from '../src/import/fromIfc.js';
import { disposeImportedModel, type ImportedElement } from '../src/import/importedModel.js';
import type { BimDocument } from '../src/model/bimDocument.js';
import type { RecordRef } from '../src/identity/recordRef.js';

beforeAll(async () => {
  await initKernel();
}, 30_000);

const PROJECT = { name: 'Authored Names', projectId: 'authored-names-project' };
const META = { applicationName: 'authored-names-test', applicationVersion: '1' };

const Storey = family<{ readonly children: readonly Element[] }>(
  'Storey',
  (p) => el('Group', {}, p.children),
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

const Beam = family<{
  readonly length: number;
  readonly profile: Readonly<Record<string, unknown>>;
}>('Beam', (p) => el('Box', { size: [p.length, 200, 300] }), { archetype: 'beam' });

const Column = family<{
  readonly height: number;
  readonly profile: Readonly<Record<string, unknown>>;
}>('Column', (p) => el('Box', { size: [300, 300, p.height] }), { archetype: 'column' });

const Roof = family<{
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
  readonly predefinedType: string;
  readonly pitch: number;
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

const Railing = family<{
  readonly length: number;
  readonly height: number;
  readonly thickness: number;
}>('Railing', (p) => el('Box', { size: [p.length, p.thickness, p.height] }), {
  archetype: 'railing',
});

const Covering = family<{
  readonly length: number;
  readonly width: number;
  readonly thickness: number;
  readonly predefinedType: string;
}>('Covering', (p) => el('Box', { size: [p.length, p.width, p.thickness] }), {
  archetype: 'covering',
});

const Stair = family<{ readonly flights: readonly Readonly<Record<string, unknown>>[] }>(
  'Stair',
  () => el('Box', { size: [2240, 1200, 1400] }),
  { archetype: 'stair' }
);

const Ramp = family<{ readonly flights: readonly Readonly<Record<string, unknown>>[] }>(
  'Ramp',
  () => el('Box', { size: [6000, 1200, 500] }),
  { archetype: 'ramp' }
);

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

const STAIR_FLIGHT = {
  width: 1200,
  riserHeight: 175,
  treadLength: 280,
  numberOfRisers: 8,
  origin: [0, 0, 0],
  axisX: [1, 0, 0],
  axisZ: [0, 0, 1],
  materialName: 'Concrete',
} as const;

const RAMP_FLIGHT = {
  width: 1200,
  length: 6000,
  slope: 1 / 12,
  thickness: 200,
  origin: [0, 0, 0],
  axisX: [1, 0, 0],
  axisZ: [0, 0, 1],
  materialName: 'Concrete',
} as const;

async function roundTripNames(
  model: BimDocument,
  idByKeyPath: ReadonlyMap<string, RecordRef>,
  keyPaths: readonly string[]
): Promise<{
  readonly byKeyPath: ReadonlyMap<string, ImportedElement>;
  readonly all: readonly ImportedElement[];
}> {
  const bytes = unwrap(await toIfc(model, META));
  const imported = unwrap(await fromIfc(bytes, { skipGeometry: true }));
  try {
    const byKeyPath = new Map<string, ImportedElement>();
    for (const keyPath of keyPaths) {
      const ref = idByKeyPath.get(keyPath);
      if (ref === undefined) throw new Error(`Missing projected ref for '${keyPath}'`);
      const guid = model.getElement(ref).guid;
      const match = imported.elements.find((e) => e.guid === guid);
      if (match === undefined) throw new Error(`Missing imported element for '${keyPath}'`);
      byKeyPath.set(keyPath, match);
    }
    return { byKeyPath, all: [...imported.elements] };
  } finally {
    disposeImportedModel(imported);
  }
}

describe('familiesToBim authored name preservation', () => {
  it('preserves authored name across every recipe route through toIfc and fromIfc', async () => {
    const RoomWrapper = family<{
      readonly length: number;
      readonly width: number;
      readonly height: number;
    }>('Room', (p) => Space({ length: p.length, width: p.width, height: p.height }));

    const tree = resolve(
      Storey({
        key: 'level-1',
        children: [
          Wall({ key: 'w1', name: '  North Wall  ', length: 4000, height: 2700, thickness: 200 }),
          Slab({
            key: 'sl1',
            name: 'Ground Slab',
            length: 5000,
            width: 4000,
            thickness: 250,
            predefinedType: 'FLOOR',
          }),
          Beam({
            key: 'b1',
            name: 'Main Girder A',
            length: 5000,
            profile: { kind: 'RECTANGULAR', width: 200, height: 300 },
          }),
          Column({
            key: 'c1',
            name: 'Grid A1 Column',
            height: 3000,
            profile: { kind: 'RECTANGULAR', width: 300, height: 300 },
          }),
          Roof({
            key: 'rf1',
            name: 'Gable Roof North',
            length: 6000,
            width: 4000,
            thickness: 200,
            predefinedType: 'GABLE_ROOF',
            pitch: 25,
          }),
          Footing({
            key: 'ft1',
            name: 'Pad Footing F1',
            length: 1500,
            width: 1500,
            thickness: 400,
          }),
          Pile({
            key: 'pl1',
            name: 'Bored Pile P1',
            length: 6000,
            profile: { kind: 'CIRCULAR', radius: 250 },
          }),
          Railing({
            key: 'rl1',
            name: 'Balcony Guardrail',
            length: 3000,
            height: 1100,
            thickness: 80,
          }),
          Covering({
            key: 'cv1',
            name: 'Oak Floor Finish',
            length: 4000,
            width: 3000,
            thickness: 20,
            predefinedType: 'FLOORING',
          }),
          Stair({ key: 'st1', name: 'Main Stair', flights: [STAIR_FLIGHT] }),
          Ramp({ key: 'rp1', name: 'Entry Ramp', flights: [RAMP_FLIGHT] }),
          CurtainWall({
            key: 'cw1',
            name: 'South Curtain Wall',
            width: 4000,
            height: 3000,
            columns: 2,
            rows: 2,
            panelThickness: 30,
            mullionWidth: 60,
            mullionDepth: 100,
          }),
          Space({ key: 'sp1', name: 'Office 101', length: 4000, width: 3000, height: 2700 }),
          RoomWrapper({
            key: 'sp2',
            name: 'Conference Room',
            length: 5000,
            width: 4000,
            height: 2700,
          }),
        ],
      })
    );

    const expectedNames: Readonly<Record<string, string>> = {
      'level-1/w1': 'North Wall',
      'level-1/sl1': 'Ground Slab',
      'level-1/b1': 'Main Girder A',
      'level-1/c1': 'Grid A1 Column',
      'level-1/rf1': 'Gable Roof North',
      'level-1/ft1': 'Pad Footing F1',
      'level-1/pl1': 'Bored Pile P1',
      'level-1/rl1': 'Balcony Guardrail',
      'level-1/cv1': 'Oak Floor Finish',
      'level-1/st1': 'Main Stair',
      'level-1/rp1': 'Entry Ramp',
      'level-1/cw1': 'South Curtain Wall',
      'level-1/sp1': 'Office 101',
      'level-1/sp2': 'Conference Room',
    };

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;

    for (const [keyPath, expectedName] of Object.entries(expectedNames)) {
      const ref = projected.idByKeyPath.get(keyPath);
      if (ref === undefined) throw new Error(`Missing ref for '${keyPath}'`);
      expect(model.getElement(ref).metadata?.name).toBe(expectedName);
    }

    const { byKeyPath, all } = await roundTripNames(
      model,
      projected.idByKeyPath,
      Object.keys(expectedNames)
    );
    for (const [keyPath, expectedName] of Object.entries(expectedNames)) {
      expect(byKeyPath.get(keyPath)?.name).toBe(expectedName);
    }
    expect(all.find((e) => e.ifcClass === 'IFCSTAIRFLIGHT')?.name).toBe('Main Stair Flight 1');
    expect(all.find((e) => e.ifcClass === 'IFCRAMPFLIGHT')?.name).toBe('Entry Ramp Flight 1');
  });

  it('preserves authored name on hosted Door and Window fills (recipe and retained walls)', async () => {
    const CivilWall = family<{ readonly voids?: readonly Element[] | undefined }>(
      'CivilWall',
      (p) =>
        el('Box', {
          size: [4000, 200, 2700],
          ...(p.voids ? { voids: p.voids } : {}),
        }),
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
            name: 'Exterior Wall',
            length: 4000,
            height: 2700,
            thickness: 200,
            voids: [
              Door({ key: 'd1', name: 'D-101', width: 900, height: 2100, at: [500, 0] }),
              Window({ key: 'win1', name: 'W-201', width: 1200, height: 1000, at: [2000, 900] }),
            ],
          }),
          CivilWall({
            key: 'cw1',
            name: 'Retained Wall',
            voids: [
              Door({ key: 'd2', name: 'Retained Door', width: 900, height: 2100, at: [500, 0] }),
              Window({
                key: 'win2',
                name: 'Retained Window',
                width: 1200,
                height: 1000,
                at: [2000, 900],
              }),
            ],
          }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const expected: Readonly<Record<string, string>> = {
      's1/w1': 'Exterior Wall',
      's1/w1/voids:d1/fill': 'D-101',
      's1/w1/voids:win1/fill': 'W-201',
      's1/cw1': 'Retained Wall',
      's1/cw1/voids:d2/fill': 'Retained Door',
      's1/cw1/voids:win2/fill': 'Retained Window',
    };

    for (const [keyPath, expectedName] of Object.entries(expected)) {
      const ref = projected.idByKeyPath.get(keyPath);
      if (ref === undefined) throw new Error(`Missing ref for '${keyPath}'`);
      expect(model.getElement(ref).metadata?.name).toBe(expectedName);
    }

    const { byKeyPath } = await roundTripNames(model, projected.idByKeyPath, Object.keys(expected));
    for (const [keyPath, expectedName] of Object.entries(expected)) {
      expect(byKeyPath.get(keyPath)?.name).toBe(expectedName);
    }
  });

  it('preserves attributes.name and semantics.properties.name on civil-body and civil-recipe routes', async () => {
    const CivilWallAttr = family('CivilWallAttr', () => el('Box', { size: [3000, 200, 2000] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'wall',
        role: 'wall',
        material: 'Concrete',
        dimensionsMm: { length: 3000, width: 200, height: 2000 },
        properties: { name: 'Semantic Wall Fallback' },
      }),
    });

    const CivilRailingSem = family(
      'CivilRailingSem',
      () => el('Box', { size: [3000, 100, 1100] }),
      {
        semantics: civilSemantics({
          kind: 'product',
          category: 'railing',
          role: 'guardrail',
          material: 'Steel',
          dimensionsMm: { length: 3000, width: 100, height: 1100 },
          properties: { name: 'Bridge Guardrail North' },
        }),
      }
    );

    const CivilBeamRecipe = family('CivilBeamRecipe', () => el('Box', { size: [5000, 300, 500] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'beam',
        role: 'girder',
        authority: 'recipe',
        material: 'Steel',
        dimensionsMm: { length: 5000, width: 300, height: 500 },
        properties: { name: 'Bridge Girder 1' },
      }),
    });

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          CivilWallAttr({ key: 'w-attr', name: 'Attribute Wins' }),
          CivilWallAttr({ key: 'w-sem', name: '   ' }),
          CivilRailingSem({ key: 'r-sem' }),
          CivilBeamRecipe({ key: 'b-sem' }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const expected: Readonly<Record<string, string>> = {
      's1/w-attr': 'Attribute Wins',
      's1/w-sem': 'Semantic Wall Fallback',
      's1/r-sem': 'Bridge Guardrail North',
      's1/b-sem': 'Bridge Girder 1',
    };

    const { byKeyPath } = await roundTripNames(model, projected.idByKeyPath, Object.keys(expected));
    for (const [keyPath, expectedName] of Object.entries(expected)) {
      expect(byKeyPath.get(keyPath)?.name).toBe(expectedName);
    }
  });

  it('keeps default exported names when no authored name is provided', async () => {
    const CivilRailing = family('CivilRailing', () => el('Box', { size: [2000, 100, 1100] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'railing',
        role: 'guardrail',
        material: 'Steel',
        dimensionsMm: { length: 2000, width: 100, height: 1100 },
      }),
    });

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
              Door({ key: 'd1', width: 900, height: 2100, at: [500, 0] }),
              Window({ key: 'win1', width: 1200, height: 1000, at: [2000, 900] }),
            ],
          }),
          Beam({
            key: 'b1',
            length: 4000,
            profile: { kind: 'RECTANGULAR', width: 200, height: 300 },
          }),
          Slab({
            key: 'sl1',
            length: 4000,
            width: 3000,
            thickness: 200,
            predefinedType: 'FLOOR',
          }),
          Stair({ key: 'st1', flights: [STAIR_FLIGHT] }),
          Ramp({ key: 'rp1', flights: [RAMP_FLIGHT] }),
          CurtainWall({
            key: 'cw1',
            width: 3000,
            height: 2700,
            columns: 2,
            rows: 1,
            panelThickness: 30,
            mullionWidth: 60,
            mullionDepth: 100,
          }),
          CivilRailing({ key: 'rl1' }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const defaults: Readonly<Record<string, string>> = {
      's1/w1': 'Wall 1',
      's1/w1/voids:d1/fill': 'Door 1',
      's1/w1/voids:win1/fill': 'Window 1',
      's1/b1': 'Beam 1',
      's1/sl1': 'Slab 1',
      's1/st1': 'Stair',
      's1/rp1': 'Ramp',
      's1/cw1': 'Curtain Wall 1',
      's1/rl1': 'Railing 1',
    };

    for (const keyPath of Object.keys(defaults)) {
      const ref = projected.idByKeyPath.get(keyPath);
      if (ref === undefined) throw new Error(`Missing ref for '${keyPath}'`);
      expect(model.getElement(ref).metadata?.name).toBeUndefined();
    }

    const { byKeyPath } = await roundTripNames(model, projected.idByKeyPath, Object.keys(defaults));
    for (const [keyPath, expectedDefault] of Object.entries(defaults)) {
      expect(byKeyPath.get(keyPath)?.name).toBe(expectedDefault);
    }
  });

  it('ignores whitespace-only names cleanly across routes', async () => {
    const CivilWall = family('CivilWall', () => el('Box', { size: [3000, 200, 2000] }), {
      semantics: civilSemantics({
        kind: 'product',
        category: 'wall',
        role: 'wall',
        material: 'Concrete',
        dimensionsMm: { length: 3000, width: 200, height: 2000 },
        properties: { name: '   ' },
      }),
    });

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          Wall({
            key: 'w1',
            name: '   \t\n ',
            length: 4000,
            height: 2700,
            thickness: 200,
            voids: [
              Door({ key: 'd1', name: '   ', width: 900, height: 2100, at: [500, 0] }),
              Window({ key: 'win1', name: '\t ', width: 1200, height: 1000, at: [2000, 900] }),
            ],
          }),
          Beam({
            key: 'b1',
            name: '   ',
            length: 4000,
            profile: { kind: 'RECTANGULAR', width: 200, height: 300 },
          }),
          Stair({ key: 'st1', name: '   ', flights: [STAIR_FLIGHT] }),
          Ramp({ key: 'rp1', name: '   ', flights: [RAMP_FLIGHT] }),
          CivilWall({ key: 'cw1', name: '  ' }),
        ],
      })
    );

    using evaluator = new csg.Evaluator();
    const projected = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = projected.model;

    const defaults: Readonly<Record<string, string>> = {
      's1/w1': 'Wall 1',
      's1/w1/voids:d1/fill': 'Door 1',
      's1/w1/voids:win1/fill': 'Window 1',
      's1/b1': 'Beam 1',
      's1/st1': 'Stair',
      's1/rp1': 'Ramp',
      // Second wall in storey order (`w1` is `Wall 1`).
      's1/cw1': 'Wall 2',
    };

    for (const keyPath of Object.keys(defaults)) {
      const ref = projected.idByKeyPath.get(keyPath);
      if (ref === undefined) throw new Error(`Missing ref for '${keyPath}'`);
      expect(model.getElement(ref).metadata?.name).toBeUndefined();
    }

    const { byKeyPath, all } = await roundTripNames(
      model,
      projected.idByKeyPath,
      Object.keys(defaults)
    );
    for (const [keyPath, expectedDefault] of Object.entries(defaults)) {
      expect(byKeyPath.get(keyPath)?.name).toBe(expectedDefault);
    }
    expect(all.find((e) => e.ifcClass === 'IFCSTAIRFLIGHT')?.name).toBe('Stair Flight 1');
    expect(all.find((e) => e.ifcClass === 'IFCRAMPFLIGHT')?.name).toBe('Ramp Flight 1');

    // Space requires a non-empty SpaceSpec.name; a whitespace-only name is rejected cleanly.
    const blankSpace = resolve(
      Storey({
        key: 's2',
        children: [Space({ key: 'sp1', name: '   ', length: 3000, width: 3000, height: 2700 })],
      })
    );
    const spaceResult = familiesToBim(blankSpace, { project: PROJECT });
    expect(spaceResult.ok).toBe(false);
    if (!spaceResult.ok) {
      expect(spaceResult.error.code).toBe('INVALID_SPACE_SPEC');
    }
  });

  it('preserves trimmed authored name on rotated Stair flights', async () => {
    const RotatedStair = family<{ readonly flights: readonly (typeof STAIR_FLIGHT)[] }>(
      'RotatedStair',
      (p) =>
        el('Group', {
          flights: p.flights,
          transform: [tRotate(90), tTranslate([2000, 1000, 0])],
        }),
      { archetype: 'stair' }
    );

    const tree = resolve(
      Storey({
        key: 's1',
        children: [RotatedStair({ key: 'st1', name: '  Rotated Stair  ', flights: [STAIR_FLIGHT] })],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;

    const { byKeyPath, all } = await roundTripNames(model, projected.idByKeyPath, ['s1/st1']);
    expect(byKeyPath.get('s1/st1')?.name).toBe('Rotated Stair');
    expect(all.find((e) => e.ifcClass === 'IFCSTAIRFLIGHT')?.name).toBe('Rotated Stair Flight 1');
  });
});
