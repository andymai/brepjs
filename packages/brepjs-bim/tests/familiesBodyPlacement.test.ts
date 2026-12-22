import { authoring } from '../src/model/authoring.js';
import { bodySolids } from '../src/types/body.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { csg, getBounds, getKernel, unwrap, type Bounds3D } from 'brepjs';
import {
  civilSemantics,
  el,
  family,
  resolve,
  tRotate,
  tTranslate,
  type Element,
} from 'brepjs-families';
import { currentKernel, initKernel } from '../../../tests/setup.js';
import { familiesToBim } from '../src/familiesAdapter.js';
import { deriveIfcGuidSync, makeAuthoredElementKey } from '../src/identity/guidDerivation.js';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { fromIfc } from '../src/import/fromIfc.js';
import { disposeImportedModel } from '../src/import/importedModel.js';
import { recordIfcBodyFixture, IFC_BODY_META } from './helpers/ifcBodyFixture.js';
import { nativeShapeCount } from './helpers/nativeArena.js';
import { DOOR, OPENING_WALL, WINDOW, addWallWithDoor } from './helpers/openingFixture.js';
import {
  BODY_PROJECT,
  bodyTree,
  borrowedSources,
  civilBody,
  disconnectedBody,
} from './helpers/familiesBodyFixture.js';

beforeAll(async () => {
  await initKernel();
}, 30_000);
afterEach(() => vi.restoreAllMocks());

function expectBounds(actual: Bounds3D, expected: Bounds3D, precision = 6): void {
  for (const key of ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'] as const)
    expect(actual[key]).toBeCloseTo(expected[key], precision);
}

const Site = family<{ readonly children: readonly Element[] }>(
  'PlacedSite',
  ({ children }) =>
    el('Group', { transform: [tRotate(90), tTranslate([100, 200, 300])] }, children),
  {
    semantics: civilSemantics({
      kind: 'site',
      category: 'site',
      role: 'transport-site',
      composition: 'element',
    }),
  }
);

const Bridge = family<{ readonly children: readonly Element[] }>(
  'PlacedBridge',
  ({ children }) => el('Group', {}, children),
  {
    semantics: civilSemantics({
      kind: 'facility',
      category: 'bridge',
      role: 'girder',
      composition: 'element',
    }),
  }
);
const Deck = family<{ readonly children: readonly Element[] }>(
  'PlacedDeck',
  ({ children }) => el('Group', {}, children),
  {
    semantics: civilSemantics({
      kind: 'spatial-part',
      category: 'bridge-part',
      role: 'deck',
      composition: 'element',
      subdivision: 'longitudinal',
    }),
  }
);

describe('retained Families Body placement and openings', () => {
  it.each(['wall', 'railing'] as const)(
    'preserves %s item order, parent placement, authored pivot order and intrinsic Datum',
    async (category) => {
      const baseline = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
      {
        using evaluator = new csg.Evaluator();
        const root = resolve(
          Site({
            key: 'site',
            children: [
              Bridge({
                key: 'bridge',
                children: [
                  Deck({
                    key: 'deck',
                    children: [
                      civilBody(disconnectedBody(), {
                        category,
                        transform: [
                          tTranslate([-1, 0, -0.2]),
                          tRotate(90, { at: [1, 0, 0] }),
                          tTranslate([10, 20, 30]),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        const source = borrowedSources(evaluator, root, 'site/bridge/deck/product');
        const expected = [
          { xMin: 80, xMax: 82, yMin: 210, yMax: 211, zMin: 329.8, zMax: 330 },
          { xMin: 80, xMax: 82, yMin: 210, yMax: 211, zMin: 330.6, zMax: 330.8 },
        ];
        source.solids.forEach((solid, index) => {
          const bounds = expected[index];
          if (bounds === undefined) throw new Error('Unexpected source item');
          expectBounds(getBounds(solid), bounds);
        });
        const inputs = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
        const { model, idByKeyPath } = unwrap(
          familiesToBim(root, { project: BODY_PROJECT, bodyEvaluator: evaluator })
        );
        try {
          const id = idByKeyPath.get('site/bridge/deck/product');
          if (id === undefined) throw new Error('Missing product');
          const product = model.getElement(id);
          if (product?.category !== 'WALL' && product?.category !== 'RAILING')
            throw new Error('Wrong product');
          expect(product.geometry.kind).toBe('AUTHORITATIVE');
          expect(bodySolids(product.geometry)).toHaveLength(2);
          const placed = unwrap(model.placedSolids(product.localId, 'WORLD'));
          try {
            expect(placed).toHaveLength(2);
            placed.forEach((solid, index) => {
              const bounds = expected[index];
              if (bounds === undefined) throw new Error('Unexpected placed item');
              expectBounds(getBounds(solid), bounds);
              expect(getKernel().volume(solid.wrapped)).toBeCloseTo(0.4, 8);
            });
            const bytes = unwrap(await toIfc(model, { ...IFC_BODY_META, ifcSchema: 'IFC4X3' }));
            recordIfcBodyFixture(`families-placed-${category}`, bytes, {
              guid: product.guid,
              category: product.category,
              itemVolumes: [0.4, 0.4],
              bounds: { xMin: 80, xMax: 82, yMin: 210, yMax: 211, zMin: 329.8, zMax: 330.8 },
            });
            const imported = unwrap(await fromIfc(bytes));
            try {
              const retained = imported.elements.find(({ guid }) => guid === product.guid);
              expect(retained?.geometry.solids).toHaveLength(2);
              retained?.geometry.solids.forEach((solid, index) => {
                const bounds = expected[index];
                if (bounds === undefined) throw new Error('Unexpected imported item');
                // IFC reconstruction reads float32 vertices; keep native placement checks at 1e-6.
                expectBounds(getBounds(solid), bounds, 4);
                expect(getKernel().volume(solid.wrapped)).toBeCloseTo(0.4, 4);
              });
            } finally {
              disposeImportedModel(imported);
            }
          } finally {
            placed.forEach((solid) => solid[Symbol.dispose]());
          }
        } finally {
          model[Symbol.dispose]();
        }
        source.releases.forEach((release) => expect(release).not.toHaveBeenCalled());
        source.solids.forEach((solid) =>
          expect(getKernel().volume(solid.wrapped)).toBeCloseTo(0.4, 8)
        );
        if (inputs !== null) expect(nativeShapeCount()).toBe(inputs);
      }
      if (baseline !== null) expect(nativeShapeCount()).toBe(baseline);
    }
  );

  it('retains a Wall with Door and Window cuts after the candidate opening commands', () => {
    const baseline = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
    {
      using evaluator = new csg.Evaluator();
      const Door = family<{ readonly width: number; readonly height: number }>(
        'Door',
        () =>
          el('Box', {
            size: [DOOR.width, OPENING_WALL.thickness, DOOR.height],
            transform: [tTranslate([DOOR.offsetAlongWall, 0, DOOR.offsetFromFloor])],
          }),
        { archetype: 'door', role: 'fill' }
      );
      const Window = family<{ readonly width: number; readonly height: number }>(
        'Window',
        () =>
          el('Box', {
            size: [WINDOW.width, OPENING_WALL.thickness, WINDOW.height],
            transform: [tTranslate([WINDOW.offsetAlongWall, 0, WINDOW.offsetFromFloor])],
          }),
        { archetype: 'window', role: 'fill' }
      );
      const Wall = family(
        'OpeningBodyWall',
        () =>
          el('Box', {
            size: [OPENING_WALL.length, OPENING_WALL.thickness, OPENING_WALL.height],
            voids: [
              Door({ key: 'door', width: DOOR.width, height: DOOR.height }),
              Window({ key: 'window', width: WINDOW.width, height: WINDOW.height }),
            ],
          }),
        {
          semantics: civilSemantics({
            kind: 'product',
            category: 'wall',
            role: 'wall',
            material: OPENING_WALL.materialName,
            dimensionsMm: {
              length: OPENING_WALL.length,
              width: OPENING_WALL.thickness,
              height: OPENING_WALL.height,
            },
          }),
        }
      );
      const root = bodyTree(Wall({ key: 'product' }));
      const source = borrowedSources(evaluator, root);
      // Ticket05's same native fixture supplies the post-opening reference Body.
      using reference = new BimDocument();
      const { wallId } = addWallWithDoor(reference);
      unwrap(authoring(reference).addWindowAndCutWall({ ...WINDOW, wallLocalId: wallId }));
      const expected = reference.getElement(wallId);
      if (expected?.category !== 'WALL') throw new Error('Missing reference wall');
      expect(getKernel().volume(bodySolids(expected.geometry)[0].wrapped)).toBeCloseTo(53, 8);
      const inputs = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
      const replacements = vi.spyOn(BimDocument.prototype, 'replaceBody');
      const { model, idByKeyPath } = unwrap(
        familiesToBim(root, { project: BODY_PROJECT, bodyEvaluator: evaluator })
      );
      try {
        expect(replacements).not.toHaveBeenCalled();
        const id = idByKeyPath.get('level/product');
        if (id === undefined) throw new Error('Missing wall');
        const wall = model.getElement(id);
        if (wall?.category !== 'WALL') throw new Error('Missing wall');
        expect(wall.geometry.kind).toBe('AUTHORITATIVE');
        expect(bodySolids(wall.geometry)).toHaveLength(1);
        expect(getKernel().volume(bodySolids(wall.geometry)[0].wrapped)).toBeCloseTo(53, 8);
        expectBounds(
          getBounds(bodySolids(wall.geometry)[0]),
          getBounds(bodySolids(expected.geometry)[0])
        );
        expect(model.getAllRelationships().filter(({ kind }) => kind === 'VOIDS')).toHaveLength(2);
        expect(
          model.getAllRelationships().filter(({ kind }) => kind === 'FILLS_OPENING')
        ).toHaveLength(2);
        for (const filler of ['door', 'window']) {
          for (const suffix of ['', '/fill']) {
            const key = `level/product/voids:${filler}${suffix}`;
            const openingId = idByKeyPath.get(key);
            if (openingId === undefined) throw new Error('Missing opening/fill identity');
            expect(model.getElement(openingId)?.guid).toBe(
              deriveIfcGuidSync(makeAuthoredElementKey(BODY_PROJECT.projectId, key))
            );
          }
        }
      } finally {
        model[Symbol.dispose]();
      }
      source.releases.forEach((release) => expect(release).not.toHaveBeenCalled());
      source.solids.forEach((solid) =>
        expect(getKernel().volume(solid.wrapped)).toBeCloseTo(53, 8)
      );
      if (inputs !== null) expect(nativeShapeCount()).toBe(inputs);
    }
    if (baseline !== null) expect(nativeShapeCount()).toBe(baseline);
  });

  it('cuts a retained Wall to full thickness when a thinner Window declares an opening cutter', async () => {
    const baseline = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
    {
      using evaluator = new csg.Evaluator();
      const ThinWindow = family<{
        readonly width: number;
        readonly height: number;
        readonly depth: number;
        readonly wallThickness: number;
        readonly at: readonly [number, number];
      }>(
        'ThinWindow',
        (p) =>
          el('Box', {
            size: [p.width, p.depth, p.height],
            transform: [tTranslate([p.at[0], (p.wallThickness - p.depth) / 2, p.at[1]])],
          }),
        {
          archetype: 'window',
          role: 'fill',
          opening: (p) =>
            el('Box', {
              size: [p.width, p.wallThickness, p.height],
              transform: [tTranslate([p.at[0], 0, p.at[1]])],
            }),
        }
      );
      const RetainedWall = family(
        'RetainedWall',
        () =>
          el('Box', {
            size: [3000, 300, 2000],
            voids: [
              ThinWindow({
                key: 'win',
                width: 1000,
                height: 1000,
                depth: 200,
                wallThickness: 300,
                at: [1000, 500],
              }),
            ],
          }),
        {
          semantics: civilSemantics({
            kind: 'product',
            category: 'wall',
            role: 'wall',
            material: 'Concrete',
            dimensionsMm: { length: 3000, width: 300, height: 2000 },
          }),
        }
      );

      const root = bodyTree(RetainedWall({ key: 'product' }));
      const { model, idByKeyPath } = unwrap(
        familiesToBim(root, { project: BODY_PROJECT, bodyEvaluator: evaluator })
      );
      try {
        const wallId = idByKeyPath.get('level/product');
        const openingId = idByKeyPath.get('level/product/voids:win');
        const fillId = idByKeyPath.get('level/product/voids:win/fill');
        if (wallId === undefined || openingId === undefined || fillId === undefined) {
          throw new Error('Missing wall, opening, or window identity');
        }
        const wall = model.getElement(wallId);
        if (wall?.category !== 'WALL') throw new Error('Missing wall');
        expect(wall.geometry.kind).toBe('AUTHORITATIVE');
        expect(bodySolids(wall.geometry)).toHaveLength(1);
        // Full-thickness cut: 3000x300x2000 (1.800 m^3) - 1000x300x1000 (0.300 m^3) = 1.500 m^3
        expect(getKernel().volume(bodySolids(wall.geometry)[0].wrapped) / 1e9).toBeCloseTo(1.5, 5);
        const opening = model.getElement(openingId);
        expect(wall.spec?.thickness).toBe(300);
        expect(opening).toMatchObject({
          category: 'OPENING',
          spec: { width: 1000, height: 1000, offsetAlongWall: 1000, offsetFromFloor: 500 },
        });
        const fill = model.getElement(fillId);
        expect(fill?.category).toBe('WINDOW');

        const bytes = unwrap(await toIfc(model, IFC_BODY_META));
        const imported = unwrap(await fromIfc(bytes));
        try {
          const importedWall = imported.elements.find(({ guid }) => guid === wall.guid);
          const importedWindow = imported.elements.find(({ guid }) => guid === fill?.guid);
          expect(importedWall?.geometry.solids).toHaveLength(1);
          expect((importedWall?.geometry.volumeMm3 ?? 0) / 1e9).toBeCloseTo(1.5, 3);
          expect(importedWindow).toBeDefined();
          const voidsRel = imported.relationships.find(
            (rel) =>
              rel.ifcClass === 'IFCRELVOIDSELEMENT' && rel.relating === importedWall?.expressId
          );
          const openingExpressId = voidsRel?.related[0];
          expect(openingExpressId).toBeDefined();
          const fillsRel = imported.relationships.find(
            (rel) =>
              rel.ifcClass === 'IFCRELFILLSELEMENT' &&
              rel.relating === openingExpressId &&
              importedWindow !== undefined &&
              rel.related.includes(importedWindow.expressId)
          );
          expect(fillsRel).toBeDefined();
        } finally {
          disposeImportedModel(imported);
        }
      } finally {
        model[Symbol.dispose]();
      }
    }
    if (baseline !== null) expect(nativeShapeCount()).toBe(baseline);
  });
});

it.each(['wall', 'railing'] as const)(
  'retains ordinary construction voids on an authored civil %s',
  (category) => {
    const hole = el('Box', { size: [2, 2, 2] });
    const product = family<{ voids: Element[] }>(
      'Cut',
      (p) => el('Box', { size: [8, 4, 2], voids: p.voids }),
      {
        semantics: civilSemantics({
          kind: 'product',
          category,
          role: category === 'wall' ? 'wall' : 'guardrail',
          material: 'Steel',
          dimensionsMm: { length: 8, width: 4, height: 2 },
        }),
      }
    );
    using ev = new csg.Evaluator();
    using doc = unwrap(
      familiesToBim(bodyTree(product({ key: 'piece', voids: [hole] })), {
        project: BODY_PROJECT,
        bodyEvaluator: ev,
      })
    ).model;
    const ref = unwrap(doc.lookupKey('level/piece'));
    expect(doc.getElement(ref)).toMatchObject({ geometry: { kind: 'AUTHORITATIVE' } });
    expect(unwrap(doc.materialVolume(ref))).toBeCloseTo(56);
    expect(doc.getAllElements().filter((e) => e.category === 'OPENING')).toHaveLength(0);
  }
);
