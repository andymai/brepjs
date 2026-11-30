import { authoring } from '../src/model/authoring.js';
/**
 * families -> BimDocument adapter — the identity gate end to end: two identical
 * walls share one IR materialization upstream while the BIM model carries two
 * elements with distinct, key-path-derived, reorder-stable GlobalIds and
 * distinct pset-backed spec fields; IFC output is byte-identical across runs.
 */

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { csg, isOk, measureVolume, unwrap } from 'brepjs';
import {
  civilSemantics,
  family,
  el,
  resolve,
  evaluateModel,
  tTranslate,
  type Element,
} from 'brepjs-families';
import { familiesToBim } from '../src/familiesAdapter.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { deriveIfcGuidSync, makeAuthoredElementKey } from '../src/identity/guidDerivation.js';
import { checkReferentialIntegrity } from '../src/validation/referentialIntegrity.js';
import { bodySolids } from '../src/types/body.js';
import { BimDocument } from '../src/model/bimDocument.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

afterEach(() => {
  vi.restoreAllMocks();
});

interface WallProps {
  readonly length: number;
  readonly height: number;
  readonly thickness: number;
  readonly psets?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined;
}

const Wall = family<WallProps>('Wall', (p) =>
  el('Box', { size: [p.length, p.thickness, p.height] })
);

const Storey = family<{ readonly walls: readonly Element[]; readonly elevation?: number }>(
  'Storey',
  (p) => el('Group', {}, p.walls)
);

const PROJECT = { name: 'Gate', projectId: 'gate-project' };

function buildStorey(reordered = false): ReturnType<typeof resolve> {
  const dims = { length: 3000, height: 2700, thickness: 200 };
  const w1 = Wall({ key: 'w1', ...dims, psets: { Pset_WallCommon: { FireRating: '60' } } });
  const w2 = Wall({ key: 'w2', ...dims, psets: { Pset_WallCommon: { FireRating: '90' } } });
  return resolve(Storey({ key: 'storey-1', walls: reordered ? [w2, w1] : [w1, w2] }));
}

const META = { applicationName: 'gate-test', applicationVersion: '1' };

/** Decode IFC bytes and drop the timestamped FILE_NAME header line so
 *  byte-stability can be asserted on the model content. */
async function ifcText(model: Parameters<typeof toIfc>[0]): Promise<string> {
  const bytes = unwrap(await toIfc(model, META));
  return new TextDecoder()
    .decode(bytes)
    .split('\n')
    .filter((line) => !line.startsWith('FILE_NAME'))
    .join('\n');
}

describe('familiesToBim', () => {
  it('two identical walls: one IR materialization, two stable GlobalIds, stable IFC', async () => {
    // One materialization upstream (IR side).
    using ev = new csg.Evaluator();
    const storey = buildStorey();
    evaluateModel(storey, ev);
    expect(ev.cacheStats().entries).toBe(1);

    // Two identities on the BIM side, derived from key paths.
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    const ids = unwrap(projected).idByKeyPath;
    expect(ids.has('storey-1/w1') && ids.has('storey-1/w2')).toBe(true);

    const g1 = deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w1'));
    const g2 = deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w2'));
    expect(g1).not.toBe(g2);

    const ifc = await ifcText(model);
    expect(ifc).toContain(g1);
    expect(ifc).toContain(g2);
    // Distinct pset-backed fields survive into IFC.
    expect(ifc).toContain('60');
    expect(ifc).toContain('90');

    // Content-identical across an independent rebuild from the same source.
    const again = familiesToBim(buildStorey(), { project: PROJECT });
    using model2 = unwrap(again).model;
    expect(await ifcText(model2)).toBe(ifc);
  });

  it('GlobalIds are stable under sibling reordering (key-path identity)', async () => {
    const a = familiesToBim(buildStorey(false), { project: PROJECT });
    const b = familiesToBim(buildStorey(true), { project: PROJECT });
    using modelA = unwrap(a).model;
    using modelB = unwrap(b).model;
    const g1 = deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w1'));
    const ifcA = await ifcText(modelA);
    const ifcB = await ifcText(modelB);
    // The same wall keeps the same GlobalId regardless of insertion order.
    expect(ifcA).toContain(g1);
    expect(ifcB).toContain(g1);
  });

  it('folds the transform chain into the IFC placement origin', async () => {
    const Moved = family<WallProps & { readonly at: readonly [number, number, number] }>(
      'Wall',
      (p) =>
        el('Box', {
          size: [p.length, p.thickness, p.height],
          transform: [tTranslate(p.at)],
        })
    );
    const storey = resolve(
      Storey({
        key: 's',
        walls: [Moved({ key: 'w', length: 3000, height: 2700, thickness: 200, at: [1234, 0, 0] })],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    // The writer emits meters: 1234 mm arrives as a 1.234 placement point.
    expect(await ifcText(model)).toContain('(1.234,0.,0.)');
  });

  it('maps a column onto IfcColumn with key-path identity and folded placement', async () => {
    const Column = family<{
      readonly height: number;
      readonly profile: { readonly kind: 'CIRCULAR'; readonly radius: number };
      readonly at: readonly [number, number, number];
    }>('Column', (p) =>
      el('Cylinder', {
        radius: p.profile.radius,
        height: p.height,
        transform: [tTranslate(p.at)],
      })
    );
    const storey = resolve(
      Storey({
        key: 's',
        walls: [
          Column({
            key: 'c1',
            height: 3000,
            profile: { kind: 'CIRCULAR', radius: 150 },
            at: [500, 250, 0],
          }),
        ],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    expect(unwrap(projected).idByKeyPath.has('s/c1')).toBe(true);
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCCOLUMN');
    expect(ifc).toContain('IFCCIRCLEPROFILEDEF');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/c1')));
    expect(ifc).toContain('(0.5,0.25,0.)');
  });

  it('maps a beam onto IfcBeam with an I-shape profile and key-path identity', async () => {
    const Beam = family<{
      readonly length: number;
      readonly profile: Readonly<Record<string, unknown>>;
      readonly at: readonly [number, number, number];
    }>('Beam', (p) =>
      el('Box', {
        size: [p.length, 100, 200],
        transform: [tTranslate(p.at)],
      })
    );
    const storey = resolve(
      Storey({
        key: 's',
        walls: [
          Beam({
            key: 'b1',
            length: 4000,
            profile: {
              kind: 'I_BEAM',
              overallWidth: 100,
              overallDepth: 200,
              flangeThickness: 8.5,
              webThickness: 5.6,
            },
            at: [0, 0, 2700],
          }),
        ],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    expect(unwrap(projected).idByKeyPath.has('s/b1')).toBe(true);
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCBEAM');
    expect(ifc).toContain('IFCISHAPEPROFILEDEF');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/b1')));
    expect(ifc).toContain('(0.,0.,2.7)');
  });

  it('maps a rectangular column onto IfcRectangleProfileDef', async () => {
    const Column = family<{
      readonly height: number;
      readonly profile: Readonly<Record<string, unknown>>;
    }>('Column', (p) => el('Box', { size: [300, 300, p.height] }));
    const storey = resolve(
      Storey({
        key: 's',
        walls: [
          Column({
            key: 'c1',
            height: 3000,
            profile: { kind: 'RECTANGULAR', width: 300, height: 300 },
          }),
        ],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCCOLUMN');
    expect(ifc).toContain('IFCRECTANGLEPROFILEDEF');
  });

  it('maps a pitched gable roof onto IfcRoof', async () => {
    const Roof = family<{
      readonly length: number;
      readonly width: number;
      readonly thickness: number;
      readonly predefinedType: string;
      readonly pitch: number;
    }>('Roof', (p) => el('Box', { size: [p.length, p.width, p.thickness] }));
    const storey = resolve(
      Storey({
        key: 's',
        walls: [
          Roof({
            key: 'r1',
            length: 8000,
            width: 5000,
            thickness: 200,
            predefinedType: 'GABLE_ROOF',
            pitch: 30,
          }),
        ],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    expect(unwrap(projected).idByKeyPath.has('s/r1')).toBe(true);
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCROOF');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/r1')));
  });

  it('maps a stair onto IfcStair and folds the element translate into flight origins', async () => {
    const Stair = family<{
      readonly flights: ReadonlyArray<Record<string, unknown>>;
      readonly at: readonly [number, number, number];
    }>('Stair', (p) =>
      el('Box', {
        size: [2240, 1200, 1400],
        transform: [tTranslate(p.at)],
      })
    );
    const flight = {
      width: 1200,
      riserHeight: 175,
      treadLength: 280,
      numberOfRisers: 8,
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisZ: [0, 0, 1],
      materialName: 'Concrete',
    };
    const storey = resolve(
      Storey({
        key: 's',
        walls: [Stair({ key: 'st1', flights: [flight], at: [1000, 0, 0] })],
      })
    );
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    expect(unwrap(projected).idByKeyPath.has('s/st1')).toBe(true);
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCSTAIR');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/st1')));
    // The element-level translate lands on the flight placement (metres).
    expect(ifc).toContain('(1.,0.,0.)');
  });

  it('rejects a wall without a storey ancestor', () => {
    const orphan = resolve(Wall({ key: 'lonely', length: 3000, height: 2700, thickness: 200 }));
    expect(isOk(familiesToBim(orphan, { project: PROJECT }))).toBe(false);
  });

  it('duplicate stable keys return a Result error before building geometry', () => {
    const projected = familiesToBim(buildStorey(), { project: PROJECT });
    using model = unwrap(projected).model;
    const spec = {
      length: 100,
      height: 100,
      thickness: 10,
      origin: [0, 0, 0] as [number, number, number],
      axisX: [1, 0, 0] as [number, number, number],
      axisZ: [0, 0, 1] as [number, number, number],
      materialName: 'Concrete',
    };
    const dup = authoring(model).addWall(spec, { stableKey: 'storey-1/w1' });
    expect(isOk(dup)).toBe(false);
  });

  it('rejects unmapped element types with a Result error', () => {
    const Widget = family<{ readonly size: number }>('Widget', (p) =>
      el('Box', { size: [p.size, p.size, p.size] })
    );
    const bad = resolve(Storey({ key: 's', walls: [Widget({ key: 'x', size: 10 })] }));
    const r = familiesToBim(bad, { project: PROJECT });
    expect(isOk(r)).toBe(false);
  });
});

interface FillProps {
  readonly width: number;
  readonly height: number;
  /** [alongWall, sill] in the host wall's local frame. */
  readonly at: readonly [number, number];
}

const Door = family<FillProps>(
  'Door',
  (p) =>
    el('Box', {
      size: [p.width, 300, p.height],
      transform: [tTranslate([p.at[0], 0, p.at[1]])],
    }),
  { role: 'fill' }
);

const Window = family<FillProps>(
  'Window',
  (p) =>
    el('Box', {
      size: [p.width, 300, p.height],
      transform: [tTranslate([p.at[0], 0, p.at[1]])],
    }),
  { role: 'fill' }
);

const VoidedWall = family<
  WallProps & {
    readonly voids: readonly Element[];
    readonly transform?: readonly ReturnType<typeof tTranslate>[] | undefined;
  }
>('Wall', (p) =>
  el('Box', {
    size: [p.length, p.thickness, p.height],
    voids: p.voids,
    ...(p.transform ? { transform: p.transform } : {}),
  })
);

const WALL_DIMS = { length: 3000, height: 2700, thickness: 200 };

function voidedStorey(
  voids: readonly Element[],
  transform?: readonly ReturnType<typeof tTranslate>[]
) {
  return resolve(
    Storey({
      key: 'storey-1',
      walls: [VoidedWall({ key: 'w1', ...WALL_DIMS, voids, ...(transform ? { transform } : {}) })],
    })
  );
}

describe('familiesToBim openings', () => {
  it('maps a door void onto IfcOpeningElement + IfcRelVoids/Fills with key-path GlobalIds', async () => {
    const storey = voidedStorey([Door({ key: 'd1', width: 900, height: 2100, at: [600, 0] })]);
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    // Both synthesized identities are mapped: the opening and its filler.
    expect(unwrap(projected).idByKeyPath.has('storey-1/w1/voids:d1')).toBe(true);
    expect(unwrap(projected).idByKeyPath.has('storey-1/w1/voids:d1/fill')).toBe(true);
    // The filler is spatially contained; the model passes integrity checks.
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );

    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCOPENINGELEMENT');
    expect(ifc).toContain('IFCDOOR');
    expect(ifc).toContain('IFCRELVOIDSELEMENT');
    expect(ifc).toContain('IFCRELFILLSELEMENT');
    // Opening and filler GlobalIds derive from families key paths.
    expect(ifc).toContain(
      deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w1/voids:d1'))
    );
    expect(ifc).toContain(
      deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w1/voids:d1/fill'))
    );
  });

  it('maps a window fill onto IfcWindow', async () => {
    const storey = voidedStorey([
      Window({ key: 'n1', width: 1200, height: 1000, at: [1500, 900] }),
    ]);
    const projected = familiesToBim(storey, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    const ifc = await ifcText(model);
    expect(ifc).toContain('IFCWINDOW');
    expect(ifc).toContain(
      deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 'storey-1/w1/voids:n1'))
    );
  });

  it('derives wall-relative offsets from the void geometry (bounds probes)', () => {
    // 2200 + 900 > 3000: only a correctly derived offsetAlongWall can trip this.
    const alongOverflow = voidedStorey([
      Door({ key: 'd1', width: 900, height: 2100, at: [2200, 0] }),
    ]);
    expect(isOk(familiesToBim(alongOverflow, { project: PROJECT }))).toBe(false);
    // 700 + 2100 > 2700: same probe for the sill axis.
    const sillOverflow = voidedStorey([
      Door({ key: 'd1', width: 900, height: 2100, at: [600, 700] }),
    ]);
    expect(isOk(familiesToBim(sillOverflow, { project: PROJECT }))).toBe(false);
  });

  it('offsets stay wall-relative under a host transform', () => {
    const moved = voidedStorey(
      [Door({ key: 'd1', width: 900, height: 2100, at: [600, 0] })],
      [tTranslate([5000, 0, 0])]
    );
    const okCase = familiesToBim(moved, { project: PROJECT });
    expect(isOk(okCase)).toBe(true);
    if (isOk(okCase)) unwrap(okCase).model[Symbol.dispose]();
    // Absolute (not relative) offsets would put 600 + 5000 far out of bounds.
    const stillOverflow = voidedStorey(
      [Door({ key: 'd1', width: 900, height: 2100, at: [2200, 0] })],
      [tTranslate([5000, 0, 0])]
    );
    expect(isOk(familiesToBim(stillOverflow, { project: PROJECT }))).toBe(false);
  });

  it('rejects an unmapped fill type', () => {
    const Widget = family<FillProps>(
      'Widget',
      (p) => el('Box', { size: [p.width, 300, p.height] }),
      { role: 'fill' }
    );
    const bad = voidedStorey([Widget({ key: 'x', width: 100, height: 100, at: [0, 0] })]);
    expect(isOk(familiesToBim(bad, { project: PROJECT }))).toBe(false);
  });

  it('rejects an opening synthesized outside a wall', () => {
    const VoidedSlab = family<{ readonly voids: readonly Element[] }>('Slab', (p) =>
      el('Box', { size: [4000, 4000, 200], voids: p.voids })
    );
    const bad = resolve(
      Storey({
        key: 's',
        walls: [
          VoidedSlab({
            key: 'slab',
            voids: [Door({ key: 'd', width: 900, height: 2100, at: [0, 0] })],
          }),
        ],
      })
    );
    expect(isOk(familiesToBim(bad, { project: PROJECT }))).toBe(false);
  });

  it('rejects unkeyed identity-mapped elements', () => {
    // An index-fallback key path is order-dependent; minting a GlobalId from
    // it would silently break reorder stability.
    const unkeyedWall = resolve(
      Storey({ key: 's', walls: [VoidedWall({ ...WALL_DIMS, voids: [] })] })
    );
    expect(isOk(familiesToBim(unkeyedWall, { project: PROJECT }))).toBe(false);

    const unkeyedStorey = resolve(
      Storey({ walls: [VoidedWall({ key: 'w', ...WALL_DIMS, voids: [] })] })
    );
    expect(isOk(familiesToBim(unkeyedStorey, { project: PROJECT }))).toBe(false);

    const unkeyedVoid = voidedStorey([Door({ width: 900, height: 2100, at: [600, 0] })]);
    expect(isOk(familiesToBim(unkeyedVoid, { project: PROJECT }))).toBe(false);
  });

  it('duplicate filler and opening stable keys error via Result', () => {
    const storey = voidedStorey([Door({ key: 'd1', width: 900, height: 2100, at: [600, 0] })]);
    const projected = familiesToBim(storey, { project: PROJECT });
    using model = unwrap(projected).model;
    const wallId = unwrap(projected).idByKeyPath.get('storey-1/w1');
    if (wallId === undefined) throw new Error('wall id missing');
    const spec = {
      width: 900,
      height: 2100,
      offsetAlongWall: 600,
      offsetFromFloor: 0,
      wallLocalId: wallId,
      materialName: 'Wood',
    };
    const dupFiller = authoring(model).addDoorAndCutWall(spec, {
      stableKey: 'storey-1/w1/voids:d1/fill',
    });
    expect(isOk(dupFiller)).toBe(false);
    const dupOpening = authoring(model).addDoorAndCutWall(spec, {
      openingStableKey: 'storey-1/w1/voids:d1',
    });
    expect(isOk(dupOpening)).toBe(false);
    const selfCollision = authoring(model).addDoorAndCutWall(spec, {
      stableKey: 'k',
      openingStableKey: 'k',
    });
    expect(isOk(selfCollision)).toBe(false);
  });
});

/**
 * Routing is keyed on the declared archetype, not the family's display name.
 * The copy-in registry hands people a file they own, so renaming a family is
 * expected; without a declaration the rename silently costs the IFC mapping.
 */
describe('archetype routing', () => {
  const DIMS = { length: 3000, height: 2700, thickness: 200 };

  const Level = family<{ readonly items: readonly Element[] }>(
    'Level',
    (p) => el('Group', {}, p.items),
    { archetype: 'storey' }
  );
  const Partition = family<WallProps>(
    'Partition',
    (p) => el('Box', { size: [p.length, p.thickness, p.height] }),
    { archetype: 'wall' }
  );

  it('renamed families still reach IfcBuildingStorey and IfcWall', async () => {
    const tree = resolve(Level({ key: 'l1', items: [Partition({ key: 'p1', ...DIMS })] }));

    const projected = familiesToBim(tree, { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    const result = unwrap(projected);
    using model = result.model;

    expect(result.idByKeyPath.has('l1')).toBe(true);
    expect(result.idByKeyPath.has('l1/p1')).toBe(true);
    expect(result.proxied).toEqual([]);

    const text = await ifcText(model);
    expect(text).toContain('IFCBUILDINGSTOREY');
    expect(text).toContain('IFCWALL');
    expect(text).not.toContain('IFCBUILDINGELEMENTPROXY');
  });

  it('an undeclared rename loses its route and is reported as proxied', () => {
    const Undeclared = family<WallProps>('Partition', (p) =>
      el('Box', { size: [p.length, p.thickness, p.height] })
    );
    const tree = resolve(Level({ key: 'l1', items: [Undeclared({ key: 'p1', ...DIMS })] }));

    // Without an evaluator the lost route is a hard error, as before.
    const strict = familiesToBim(tree, { project: PROJECT });
    expect(isOk(strict)).toBe(false);
    if (!strict.ok) expect(strict.error.code).toBe('FAMILIES_UNSUPPORTED_TYPE');

    using ev = new csg.Evaluator();
    const result = unwrap(familiesToBim(tree, { project: PROJECT, proxyEvaluator: ev }));
    using model = result.model;
    expect(model.getProxies()).toHaveLength(1);
    expect(result.proxied).toEqual([{ keyPath: 'l1/p1', type: 'Partition', archetype: undefined }]);
  });

  it('a renamed wall keeps its openings, filler and relationships', async () => {
    const Entrance = family<{ readonly width: number; readonly height: number }>(
      'Entrance',
      (p) => el('Box', { size: [p.width, 300, p.height], transform: [tTranslate([500, 0, 0])] }),
      { role: 'fill', archetype: 'door' }
    );
    const VoidedPartition = family<WallProps & { readonly voids: readonly Element[] }>(
      'Partition',
      (p) => el('Box', { size: [p.length, p.thickness, p.height], voids: p.voids }),
      { archetype: 'wall' }
    );

    const tree = resolve(
      Level({
        key: 'l1',
        items: [
          VoidedPartition({
            key: 'p1',
            ...DIMS,
            voids: [Entrance({ key: 'entry', width: 1000, height: 2100 })],
          }),
        ],
      })
    );

    const result = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = result.model;

    // Both halves of the opening path must agree on the archetype: addOpenings
    // is gated on it, and the child walk suppresses the synthesized Opening on
    // the same condition. Disagree and the door vanishes from a valid file.
    expect(result.idByKeyPath.has('l1/p1/voids:entry')).toBe(true);
    expect(result.idByKeyPath.has('l1/p1/voids:entry/fill')).toBe(true);

    const text = await ifcText(model);
    expect(text).toContain('IFCOPENINGELEMENT');
    expect(text).toContain('IFCDOOR');
    expect(text).toContain('IFCRELVOIDSELEMENT');
    expect(text).toContain('IFCRELFILLSELEMENT');
  });

  it('a civil-semantic wall keeps wall opening lifecycle behavior without an archetype', async () => {
    const SemanticWall = family<WallProps & { readonly voids: readonly Element[] }>(
      'RetainingPanel',
      (p) => el('Box', { size: [p.length, p.thickness, p.height], voids: p.voids }),
      {
        semantics: civilSemantics({
          kind: 'product',
          category: 'wall',
          role: 'wall',
          material: 'Concrete',
          dimensionsMm: { length: 3000, width: 200, height: 2700 },
        }),
      }
    );
    const tree = resolve(
      Storey({
        key: 's',
        walls: [
          SemanticWall({
            key: 'wall',
            ...WALL_DIMS,
            voids: [Door({ key: 'door', width: 900, height: 2100, at: [600, 0] })],
          }),
        ],
      })
    );
    using evaluator = new csg.Evaluator();
    const volumesByWall = new Map<
      Parameters<BimDocument['replaceBody']>[0]['localId'],
      readonly [number, number]
    >();
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Invoked below with the explicit model receiver via .call().
    const replace = BimDocument.prototype.replaceBody;
    vi.spyOn(BimDocument.prototype, 'replaceBody').mockImplementation(function (
      this: BimDocument,
      input
    ) {
      const candidate = this.getElement(input.localId);
      if (candidate?.category === 'WALL') {
        volumesByWall.set(input.localId, [
          unwrap(measureVolume(input.body.solids[0])),
          unwrap(measureVolume(candidate.geometry.solids[0])),
        ]);
      }
      return replace.call(this, input);
    });
    const result = unwrap(familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator }));
    using model = result.model;

    expect(result.idByKeyPath.has('s/wall/voids:door')).toBe(true);
    expect(result.idByKeyPath.has('s/wall/voids:door/fill')).toBe(true);
    const wallId = result.idByKeyPath.get('s/wall');
    if (wallId === undefined) throw new Error('Expected projected wall id');
    const wall = model.getElement(wallId);
    expect(wall?.category).toBe('WALL');
    if (wall?.category !== 'WALL') throw new Error('Expected projected wall');
    const expectedVolume = 3_000 * 200 * 2_700 - 900 * 200 * 2_100;
    const candidateVolumes = volumesByWall.get(wallId);
    expect(candidateVolumes).toBeDefined();
    if (candidateVolumes === undefined)
      throw new Error('Expected authored and post-opening volumes');
    expect(candidateVolumes[0]).toBeCloseTo(expectedVolume, 3);
    expect(candidateVolumes[1]).toBeCloseTo(expectedVolume, 3);
    expect(wall.geometry.kind).toBe('AUTHORITATIVE');
    expect(unwrap(measureVolume(bodySolids(wall.geometry)[0]))).toBeCloseTo(expectedVolume, 3);
    expect(model.getAllRelationships().filter(({ kind }) => kind === 'VOIDS')).toHaveLength(1);
    expect(model.getAllRelationships().filter(({ kind }) => kind === 'FILLS_OPENING')).toHaveLength(
      1
    );
    const text = await ifcText(model);
    expect(text).toContain('IFCWALL');
    expect(text).toContain('IFCEXTRUDEDAREASOLID');
    expect(text).toContain('IFCTRIANGULATEDFACESET');
    expect(text).toContain('IFCOPENINGELEMENT');
    expect(text).toContain('IFCDOOR');
  });

  it('a renamed window filler still reaches IfcWindow', async () => {
    const Glazing = family<{ readonly width: number; readonly height: number }>(
      'Glazing',
      (p) => el('Box', { size: [p.width, 300, p.height], transform: [tTranslate([500, 0, 900])] }),
      { role: 'fill', archetype: 'window' }
    );
    const VoidedPartition = family<WallProps & { readonly voids: readonly Element[] }>(
      'Partition',
      (p) => el('Box', { size: [p.length, p.thickness, p.height], voids: p.voids }),
      { archetype: 'wall' }
    );
    const tree = resolve(
      Level({
        key: 'l1',
        items: [
          VoidedPartition({
            key: 'p1',
            ...DIMS,
            voids: [Glazing({ key: 'w', width: 1000, height: 1200 })],
          }),
        ],
      })
    );
    const result = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = result.model;
    expect(await ifcText(model)).toContain('IFCWINDOW');
  });

  it('an archetype overrides a display name that would route elsewhere', () => {
    // Named 'Wall' (which the legacy fallback routes), declared a column.
    const Confusing = family<{
      readonly height: number;
      readonly profile: { readonly kind: 'CIRCULAR'; readonly radius: number };
    }>('Wall', (p) => el('Cylinder', { radius: p.profile.radius, height: p.height }), {
      archetype: 'column',
    });
    const tree = resolve(
      Level({
        key: 'l1',
        items: [Confusing({ key: 'c1', height: 3000, profile: { kind: 'CIRCULAR', radius: 150 } })],
      })
    );
    const result = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = result.model;
    expect(result.idByKeyPath.has('l1/c1')).toBe(true);
    expect(result.proxied).toEqual([]);
    expect(model.getColumns()).toHaveLength(1);
    expect(model.getWalls()).toHaveLength(0);
  });
});

describe('familiesToBim route breadth', () => {
  const inStorey = (child: Element): ReturnType<typeof resolve> =>
    resolve(Storey({ key: 's', walls: [child] }));

  async function project(
    child: Element
  ): Promise<{ ifc: string; ids: ReadonlyMap<string, unknown> }> {
    const projected = familiesToBim(inStorey(child), { project: PROJECT });
    expect(isOk(projected)).toBe(true);
    using model = unwrap(projected).model;
    expect(checkReferentialIntegrity(model).issues.filter((i) => i.severity === 'error')).toEqual(
      []
    );
    return { ifc: await ifcText(model), ids: unwrap(projected).idByKeyPath };
  }

  it('maps a footing onto IfcFooting with base quantities and folded placement', async () => {
    const Footing = family<{
      readonly length: number;
      readonly width: number;
      readonly thickness: number;
      readonly at: readonly [number, number, number];
    }>('Footing', (p) =>
      el('Box', { size: [p.length, p.width, p.thickness], transform: [tTranslate(p.at)] })
    );
    const { ifc, ids } = await project(
      Footing({ key: 'f1', length: 2000, width: 1500, thickness: 500, at: [1234, 0, 0] })
    );
    expect(ids.has('s/f1')).toBe(true);
    expect(ifc).toContain('IFCFOOTING');
    expect(ifc).toContain('Qto_FootingBaseQuantities');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/f1')));
    // 1234 mm folds to a 1.234 m placement point — a value no axis tuple can emit.
    expect(ifc).toContain('(1.234,0.,0.)');
  });

  it('maps a pile onto IfcPile', async () => {
    const Pile = family<{
      readonly length: number;
      readonly profile: { readonly kind: 'CIRCULAR'; readonly radius: number };
    }>('Pile', (p) => el('Cylinder', { radius: p.profile.radius, height: p.length }));
    const { ifc, ids } = await project(
      Pile({ key: 'p1', length: 12000, profile: { kind: 'CIRCULAR', radius: 300 } })
    );
    expect(ids.has('s/p1')).toBe(true);
    expect(ifc).toContain('IFCPILE');
    expect(ifc).toContain('Qto_PileBaseQuantities');
  });

  it('maps a railing onto IfcRailing', async () => {
    const Railing = family<{
      readonly length: number;
      readonly height: number;
      readonly thickness: number;
    }>('Railing', (p) => el('Box', { size: [p.length, p.thickness, p.height] }));
    const { ifc, ids } = await project(
      Railing({ key: 'r1', length: 3000, height: 1100, thickness: 100 })
    );
    expect(ids.has('s/r1')).toBe(true);
    expect(ifc).toContain('IFCRAILING');
  });

  it('maps a ramp onto IfcRamp and folds the element translate into flight origins', async () => {
    const Ramp = family<{
      readonly flights: ReadonlyArray<Record<string, unknown>>;
      readonly at: readonly [number, number, number];
    }>('Ramp', (p) => el('Box', { size: [6000, 1200, 500], transform: [tTranslate(p.at)] }));
    const flight = {
      width: 1200,
      length: 6000,
      slope: 1 / 12,
      thickness: 200,
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisZ: [0, 0, 1],
      materialName: 'Concrete',
    };
    const { ifc, ids } = await project(Ramp({ key: 'ra1', flights: [flight], at: [1234, 0, 0] }));
    expect(ids.has('s/ra1')).toBe(true);
    expect(ifc).toContain('IFCRAMP');
    expect(ifc).toContain('IFCRAMPFLIGHT');
    expect(ifc).toContain(deriveIfcGuidSync(makeAuthoredElementKey('gate-project', 's/ra1')));
    // 1234 mm folds onto the flight origin as 1.234 m — unambiguous vs axis tuples.
    expect(ifc).toContain('(1.234,0.,0.)');
  });

  it('maps a covering onto IfcCovering', async () => {
    const Covering = family<{
      readonly length: number;
      readonly width: number;
      readonly thickness: number;
    }>('Covering', (p) => el('Box', { size: [p.length, p.width, p.thickness] }));
    const { ifc, ids } = await project(
      Covering({
        key: 'c1',
        length: 4000,
        width: 3000,
        thickness: 20,
        predefinedType: 'FLOORING',
      } as never)
    );
    expect(ids.has('s/c1')).toBe(true);
    expect(ifc).toContain('IFCCOVERING');
  });

  it('maps a curtain wall onto IfcCurtainWall with plate/member parts', async () => {
    const CurtainWall = family<{
      readonly width: number;
      readonly height: number;
    }>('CurtainWall', (p) => el('Box', { size: [p.width, 30, p.height] }));
    const { ifc, ids } = await project(
      CurtainWall({
        key: 'cw1',
        width: 6000,
        height: 3000,
        columns: 3,
        rows: 2,
        panelThickness: 30,
        mullionWidth: 60,
        mullionDepth: 100,
      } as never)
    );
    expect(ids.has('s/cw1')).toBe(true);
    expect(ifc).toContain('IFCCURTAINWALL');
    expect(ifc).toContain('IFCPLATE');
    expect(ifc).toContain('IFCMEMBER');
  });

  it('maps a space onto IfcSpace with base quantities', async () => {
    const Space = family<{
      readonly name: string;
      readonly length: number;
      readonly width: number;
      readonly height: number;
    }>('Space', (p) => el('Box', { size: [p.length, p.width, p.height] }));
    const { ifc, ids } = await project(
      Space({ key: 'sp1', name: 'Office 101', length: 4000, width: 3000, height: 2700 })
    );
    expect(ids.has('s/sp1')).toBe(true);
    expect(ifc).toContain('IFCSPACE');
    expect(ifc).toContain('Qto_SpaceBaseQuantities');
    expect(ifc).toContain('Office 101');
  });
});
