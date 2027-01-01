/**
 * Wall opening cutter alignment (#2845): verifies that `familiesToBim` derives
 * the exported `IfcOpeningElement` (and recipe-wall cut) directly from a fill's
 * opening cutter on both recipe and retained walls, positions off-centre fillers
 * relative to their opening, and rejects empty, partial-depth, non-rectangular,
 * or tilted cutters instead of silently diverging from the viewport.
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { csg, getBounds, isOk, isShape3D, measureVolume, unwrap, type Bounds3D } from 'brepjs';
import {
  civilSemantics,
  el,
  evaluateModel,
  family,
  resolve,
  tRotate,
  tTranslate,
  type Element,
  type TransformOp,
} from 'brepjs-families';
import { currentKernel, initKernel } from '../../../tests/setup.js';
import { familiesToBim } from '../src/familiesAdapter.js';
import { authoring } from '../src/model/authoring.js';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc, toIfcValidated } from '../src/serialize/toIfc.js';
import { fromIfc } from '../src/import/fromIfc.js';
import { disposeImportedModel } from '../src/import/importedModel.js';
import { SpfReader } from '../src/import/spfReader.js';
import { composeWorldPlacement, readLengthScale } from '../src/import/placement.js';
import { bodySolids } from '../src/types/body.js';
import { nativeShapeCount } from './helpers/nativeArena.js';

beforeAll(async () => {
  await initKernel();
}, 30_000);

const PROJECT = { name: 'Opening Cutter Alignment', projectId: 'opening-cutter-alignment' };
const META = { applicationName: 'opening-cutter-test', applicationVersion: '1' };

const Storey = family<{ readonly items: readonly Element[] }>(
  'Storey',
  (p) => el('Group', {}, p.items),
  { archetype: 'storey' }
);

interface WallProps {
  readonly length: number;
  readonly thickness: number;
  readonly height: number;
  readonly axisX?: readonly [number, number, number] | undefined;
  readonly transform?: readonly TransformOp[] | undefined;
  readonly voids?: readonly Element[] | undefined;
}

const RecipeWall = family<WallProps>(
  'Wall',
  (p) => {
    const alongY = (p.axisX ?? [1, 0, 0])[1] !== 0;
    return alongY
      ? el('Geometry', {
          node: csg.translate(csg.box(p.thickness, p.length, p.height), [-p.thickness, 0, 0]),
          voids: p.voids ?? [],
          transform: p.transform ?? [],
        })
      : el('Box', {
          size: [p.length, p.thickness, p.height],
          voids: p.voids ?? [],
          transform: p.transform ?? [],
        });
  },
  { archetype: 'wall' }
);

function makeRetainedWall(dims: {
  readonly length: number;
  readonly thickness: number;
  readonly height: number;
}) {
  return family<{
    readonly voids?: readonly Element[] | undefined;
    readonly transform?: readonly TransformOp[] | undefined;
  }>(
    'RetainedWall',
    (p) =>
      el('Box', {
        size: [dims.length, dims.thickness, dims.height],
        voids: p.voids ?? [],
        transform: p.transform ?? [],
      }),
    {
      semantics: civilSemantics({
        kind: 'product',
        category: 'wall',
        role: 'wall',
        material: 'Concrete',
        dimensionsMm: { length: dims.length, width: dims.thickness, height: dims.height },
      }),
    }
  );
}

interface EmittedOpeningDims {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly depthMm: number;
  readonly worldOrigin: readonly [number, number, number];
}

async function readEmittedOpening(bytes: Uint8Array, guid: string): Promise<EmittedOpeningDims> {
  using reader = unwrap(await SpfReader.create(bytes));
  reader.buildGuidMap();
  const id = reader.expressIdFromGuid(guid);
  if (id === undefined) throw new Error(`Missing IfcOpeningElement ${guid}`);
  const scaleMm = readLengthScale(reader) * 1000;
  const opening = reader.getLine<Record<string, unknown>>(id);
  const placementRef = (opening?.['ObjectPlacement'] as { value?: number } | undefined)?.value;
  if (placementRef === undefined) throw new Error('Missing opening ObjectPlacement');
  const world = composeWorldPlacement(reader, placementRef, readLengthScale(reader));
  if (world === null) throw new Error('Null opening world placement');
  const repRef = (opening?.['Representation'] as { value?: number } | undefined)?.value;
  if (repRef === undefined) throw new Error('Missing opening Representation');
  const prodShape = reader.getLine<Record<string, unknown>>(repRef);
  const shapeRepRef = (
    prodShape?.['Representations'] as ReadonlyArray<{ value?: number }> | undefined
  )?.[0]?.value;
  if (shapeRepRef === undefined) throw new Error('Missing opening ShapeRepresentation');
  const shapeRep = reader.getLine<Record<string, unknown>>(shapeRepRef);
  const extrusionRef = (shapeRep?.['Items'] as ReadonlyArray<{ value?: number }> | undefined)?.[0]
    ?.value;
  if (extrusionRef === undefined) throw new Error('Missing opening extrusion');
  const extrusion = reader.getLine<Record<string, unknown>>(extrusionRef);
  const depth = (extrusion?.['Depth'] as { value?: number } | undefined)?.value;
  const profileRef = (extrusion?.['SweptArea'] as { value?: number } | undefined)?.value;
  if (depth === undefined || profileRef === undefined) throw new Error('Missing opening profile');
  const profile = reader.getLine<Record<string, unknown>>(profileRef);
  const xDim = (profile?.['XDim'] as { value?: number } | undefined)?.value;
  const yDim = (profile?.['YDim'] as { value?: number } | undefined)?.value;
  if (xDim === undefined || yDim === undefined) throw new Error('Missing rectangle profile dims');
  return {
    widthMm: xDim * scaleMm,
    heightMm: yDim * scaleMm,
    depthMm: depth * scaleMm,
    worldOrigin: world.origin,
  };
}

function expectBoundsClose(actual: Bounds3D, expected: Partial<Bounds3D>, precision = 2): void {
  for (const key of ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'] as const) {
    const target = expected[key];
    if (target !== undefined) expect(actual[key], key).toBeCloseTo(target, precision);
  }
}

describe('wall opening cutter alignment (#2845)', () => {
  interface WindowCutterProps {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly at: readonly [number, number];
    readonly wallThickness: number;
    readonly cutter: {
      readonly width: number;
      readonly height: number;
      readonly depth: number;
      readonly at: readonly [number, number, number];
    };
  }

  const WindowWithCutter = family<WindowCutterProps>(
    'WindowWithCutter',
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
          size: [p.cutter.width, p.cutter.depth, p.cutter.height],
          transform: [tTranslate(p.cutter.at)],
        }),
    }
  );

  it.each([
    {
      label: 'full depth, same aperture (1000 x 1000)',
      cutter: { width: 1000, height: 1000, depth: 300, at: [1000, 0, 500] as const },
      expectedVolumeM3: 1.5,
      expectedOpening: { width: 1000, height: 1000, offsetAlongWall: 1000, offsetFromFloor: 500 },
    },
    {
      label: 'larger 1200 x 1200 rough opening',
      cutter: { width: 1200, height: 1200, depth: 300, at: [900, 0, 400] as const },
      expectedVolumeM3: 1.368,
      expectedOpening: { width: 1200, height: 1200, offsetAlongWall: 900, offsetFromFloor: 400 },
    },
    {
      label: 'overshooting thickness [-50, 350] with 1200 x 1200 rough opening',
      cutter: { width: 1200, height: 1200, depth: 400, at: [900, -50, 400] as const },
      expectedVolumeM3: 1.368,
      expectedOpening: { width: 1200, height: 1200, offsetAlongWall: 900, offsetFromFloor: 400 },
    },
  ])(
    'aligns viewport, recipe IFC, and retained IFC for $label',
    async ({ cutter, expectedVolumeM3, expectedOpening }) => {
      const baseline = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
      {
        const win = WindowWithCutter({
          key: 'win',
          width: 1000,
          height: 1000,
          depth: 200,
          wallThickness: 300,
          at: [1000, 500],
          cutter,
        });
        const RetainedWall = makeRetainedWall({ length: 3000, thickness: 300, height: 2000 });

        for (const mode of ['recipe', 'retained'] as const) {
          const wallEl =
            mode === 'recipe'
              ? RecipeWall({ key: 'w', length: 3000, thickness: 300, height: 2000, voids: [win] })
              : RetainedWall({ key: 'w', voids: [win] });
          const tree = resolve(Storey({ key: 's', items: [wallEl] }));

          using evaluator = new csg.Evaluator();
          // Viewport volume from families evaluation
          const evalModel = evaluateModel(tree, evaluator, {}, { shapes: true });
          const vpShape = evalModel.byKeyPath.get('s/w')?.shape;
          if (!vpShape || !isOk(vpShape) || !isShape3D(vpShape.value)) {
            throw new Error('Expected 3D viewport wall');
          }
          expect(unwrap(measureVolume(vpShape.value)) / 1e9, `${mode} viewport`).toBeCloseTo(
            expectedVolumeM3,
            5
          );

          const projected = unwrap(
            familiesToBim(tree, {
              project: PROJECT,
              ...(mode === 'retained' ? { bodyEvaluator: evaluator } : {}),
            })
          );
          using model = projected.model;
          const wallId = projected.idByKeyPath.get('s/w');
          const openingId = projected.idByKeyPath.get('s/w/voids:win');
          const fillId = projected.idByKeyPath.get('s/w/voids:win/fill');
          if (!wallId || !openingId || !fillId) throw new Error('Missing projected records');

          const wall = model.getElement(wallId);
          const opening = model.getElement(openingId);
          const fill = model.getElement(fillId);
          if (
            wall?.category !== 'WALL' ||
            opening?.category !== 'OPENING' ||
            fill?.category !== 'WINDOW'
          ) {
            throw new Error('Unexpected element categories');
          }

          expect(
            unwrap(measureVolume(bodySolids(wall.geometry)[0])) / 1e9,
            `${mode} doc`
          ).toBeCloseTo(expectedVolumeM3, 5);
          expect(opening.spec).toEqual({ kind: 'WALL_OPENING', ...expectedOpening });

          const validated = unwrap(await toIfcValidated(model, META));
          expect(validated.report.issues.filter((i) => i.severity === 'error')).toEqual([]);

          const spfOpening = await readEmittedOpening(validated.bytes, opening.guid);
          expect(spfOpening.widthMm).toBeCloseTo(expectedOpening.width, 3);
          expect(spfOpening.heightMm).toBeCloseTo(expectedOpening.height, 3);
          expect(spfOpening.depthMm).toBeCloseTo(300, 3);

          const imported = unwrap(await fromIfc(validated.bytes));
          try {
            const impWall = imported.elements.find((e) => e.guid === wall.guid);
            const impWin = imported.elements.find((e) => e.guid === fill.guid);
            expect((impWall?.geometry.volumeMm3 ?? 0) / 1e9, `${mode} IFC wall`).toBeCloseTo(
              expectedVolumeM3,
              3
            );
            const winSolid = impWin?.geometry.solids[0];
            if (!winSolid) throw new Error('Missing imported window solid');
            // Window stays at its authored 1000 x 1000 world position [1000..2000] x [500..1500].
            expectBoundsClose(getBounds(winSolid), {
              xMin: 1000,
              xMax: 2000,
              zMin: 500,
              zMax: 1500,
            });
          } finally {
            disposeImportedModel(imported);
          }
        }
      }
      if (baseline !== null) expect(nativeShapeCount()).toBe(baseline);
    }
  );

  it('keeps an off-centre door bottom at z = 0 when a rough opening extends higher', async () => {
    const DoorWithRoughOpening = family<{
      readonly width: number;
      readonly height: number;
      readonly at: readonly [number, number];
    }>(
      'DoorWithRoughOpening',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([p.at[0], 50, p.at[1]])],
        }),
      {
        role: 'fill',
        archetype: 'door',
        // Rough opening 1200 x 2200 at [900, 0]: wider on both sides and 100 mm taller at the head,
        // while the door sits at [1000, 0] with height 2100 (shifted -50 mm vertically from opening centre).
        opening: (p) =>
          el('Box', {
            size: [p.width + 200, 300, p.height + 100],
            transform: [tTranslate([p.at[0] - 100, 0, p.at[1]])],
          }),
      }
    );

    const tree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'w',
            length: 3000,
            thickness: 300,
            height: 2500,
            voids: [DoorWithRoughOpening({ key: 'd1', width: 1000, height: 2100, at: [1000, 0] })],
          }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    const wallId = projected.idByKeyPath.get('s/w');
    const openingId = projected.idByKeyPath.get('s/w/voids:d1');
    const doorId = projected.idByKeyPath.get('s/w/voids:d1/fill');
    if (!wallId || !openingId || !doorId) throw new Error('Missing projected records');

    const wall = model.getElement(wallId);
    const opening = model.getElement(openingId);
    const door = model.getElement(doorId);
    if (wall?.category !== 'WALL' || opening?.category !== 'OPENING' || door?.category !== 'DOOR') {
      throw new Error('Unexpected categories');
    }

    expect(opening.spec).toEqual({
      kind: 'WALL_OPENING',
      width: 1200,
      height: 2200,
      offsetAlongWall: 900,
      offsetFromFloor: 0,
    });

    // Wall net volume: 3.0 * 0.3 * 2.5 (2.250) - 1.2 * 0.3 * 2.2 (0.792) = 1.458 m^3
    const expectedVolM3 = 1.458;
    expect(unwrap(measureVolume(bodySolids(wall.geometry)[0])) / 1e9).toBeCloseTo(expectedVolM3, 5);

    const bytes = unwrap(await toIfc(model, META));
    const spfOpening = await readEmittedOpening(bytes, opening.guid);
    expect(spfOpening.widthMm).toBeCloseTo(1200, 3);
    expect(spfOpening.heightMm).toBeCloseTo(2200, 3);
    // Opening centre in world coords: [900 + 600, 300, 0 + 1100] = [1500, 300, 1100].
    expect(spfOpening.worldOrigin[0]).toBeCloseTo(1500, 3);
    expect(spfOpening.worldOrigin[1]).toBeCloseTo(300, 3);
    expect(spfOpening.worldOrigin[2]).toBeCloseTo(1100, 3);

    const imported = unwrap(await fromIfc(bytes));
    try {
      const impWall = imported.elements.find((e) => e.guid === wall.guid);
      const impDoor = imported.elements.find((e) => e.guid === door.guid);
      expect((impWall?.geometry.volumeMm3 ?? 0) / 1e9).toBeCloseTo(expectedVolM3, 3);
      const doorSolid = impDoor?.geometry.solids[0];
      if (!doorSolid) throw new Error('Missing imported door solid');
      // Door bottom stays at z = 0 (not floating at z = 50), top at z = 2100, X in [1000, 2000].
      expectBoundsClose(getBounds(doorSolid), {
        xMin: 1000,
        xMax: 2000,
        zMin: 0,
        zMax: 2100,
      });
    } finally {
      disposeImportedModel(imported);
    }
  });

  it('round-trips a rough opening cutter on both a tRotate(90) wall and an axisX alongY wall', async () => {
    const OffCentreWindow = family<{
      readonly width: number;
      readonly height: number;
      readonly at: readonly [number, number];
      readonly alongY?: boolean | undefined;
    }>(
      'OffCentreWindow',
      (p) =>
        el('Box', {
          size: p.alongY ? [200, p.width, p.height] : [p.width, 200, p.height],
          transform: [tTranslate(p.alongY ? [-250, p.at[0], p.at[1]] : [p.at[0], 50, p.at[1]])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        // Asymmetrically offset rough opening: +150 mm left, +50 mm right, +50 mm bottom, +150 mm top.
        opening: (p) =>
          el('Box', {
            size: p.alongY
              ? [300, p.width + 200, p.height + 200]
              : [p.width + 200, 300, p.height + 200],
            transform: [
              tTranslate(
                p.alongY ? [-300, p.at[0] - 150, p.at[1] - 50] : [p.at[0] - 150, 0, p.at[1] - 50]
              ),
            ],
          }),
      }
    );

    // 1) Wall rotated 90 deg about Z then translated to [1000, 2000, 0]:
    // local (x, y, z) -> world (1000 - y, 2000 + x, z)
    const rotatedTree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'rot',
            length: 3000,
            thickness: 300,
            height: 2000,
            transform: [tRotate(90), tTranslate([1000, 2000, 0])],
            voids: [OffCentreWindow({ key: 'w1', width: 1000, height: 1000, at: [1050, 500] })],
          }),
        ],
      })
    );
    {
      const projected = unwrap(familiesToBim(rotatedTree, { project: PROJECT }));
      using model = projected.model;
      const wallId = projected.idByKeyPath.get('s/rot');
      const openingId = projected.idByKeyPath.get('s/rot/voids:w1');
      const winId = projected.idByKeyPath.get('s/rot/voids:w1/fill');
      if (!wallId || !openingId || !winId) throw new Error('Missing rotated records');

      const wall = model.getElement(wallId);
      const opening = model.getElement(openingId);
      const win = model.getElement(winId);
      if (opening?.category !== 'OPENING') throw new Error('Missing opening');
      expect(opening.spec).toEqual({
        kind: 'WALL_OPENING',
        width: 1200,
        height: 1200,
        offsetAlongWall: 900,
        offsetFromFloor: 450,
      });

      const bytes = unwrap(await toIfc(model, META));
      const spfOpening = await readEmittedOpening(bytes, opening.guid);
      expect(spfOpening.widthMm).toBeCloseTo(1200, 3);
      expect(spfOpening.heightMm).toBeCloseTo(1200, 3);
      // Opening local origin [1500, 300, 1050] -> world [700, 3500, 1050].
      expect(spfOpening.worldOrigin[0]).toBeCloseTo(700, 3);
      expect(spfOpening.worldOrigin[1]).toBeCloseTo(3500, 3);
      expect(spfOpening.worldOrigin[2]).toBeCloseTo(1050, 3);

      const imported = unwrap(await fromIfc(bytes));
      try {
        const impWall = imported.elements.find((e) => e.guid === wall?.guid);
        const impWin = imported.elements.find((e) => e.guid === win?.guid);
        expect((impWall?.geometry.volumeMm3 ?? 0) / 1e9).toBeCloseTo(1.368, 3);
        const winSolid = impWin?.geometry.solids[0];
        if (!winSolid) throw new Error('Missing imported rotated window solid');
        // Window local x:[1050..2050], z:[500..1500] -> world y:[3050..4050], z:[500..1500].
        expectBoundsClose(getBounds(winSolid), {
          yMin: 3050,
          yMax: 4050,
          zMin: 500,
          zMax: 1500,
        });
      } finally {
        disposeImportedModel(imported);
      }
    }

    // 2) Y-running wall via axisX: [0, 1, 0] (starter registry convention)
    const alongYTree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'east',
            length: 3000,
            thickness: 300,
            height: 2000,
            axisX: [0, 1, 0],
            transform: [tTranslate([4000, 0, 0])],
            voids: [
              OffCentreWindow({
                key: 'w2',
                width: 1000,
                height: 1000,
                at: [1050, 500],
                alongY: true,
              }),
            ],
          }),
        ],
      })
    );
    {
      const projected = unwrap(familiesToBim(alongYTree, { project: PROJECT }));
      using model = projected.model;
      const wallId = projected.idByKeyPath.get('s/east');
      const openingId = projected.idByKeyPath.get('s/east/voids:w2');
      const winId = projected.idByKeyPath.get('s/east/voids:w2/fill');
      if (!wallId || !openingId || !winId) throw new Error('Missing alongY records');

      const wall = model.getElement(wallId);
      const opening = model.getElement(openingId);
      const win = model.getElement(winId);
      if (opening?.category !== 'OPENING') throw new Error('Missing alongY opening');
      expect(opening.spec).toEqual({
        kind: 'WALL_OPENING',
        width: 1200,
        height: 1200,
        offsetAlongWall: 900,
        offsetFromFloor: 450,
      });

      const bytes = unwrap(await toIfc(model, META));
      const spfOpening = await readEmittedOpening(bytes, opening.guid);
      expect(spfOpening.widthMm).toBeCloseTo(1200, 3);
      expect(spfOpening.heightMm).toBeCloseTo(1200, 3);
      expect(spfOpening.worldOrigin[0]).toBeCloseTo(3700, 3);
      expect(spfOpening.worldOrigin[1]).toBeCloseTo(1500, 3);
      expect(spfOpening.worldOrigin[2]).toBeCloseTo(1050, 3);

      const imported = unwrap(await fromIfc(bytes));
      try {
        const impWall = imported.elements.find((e) => e.guid === wall?.guid);
        const impWin = imported.elements.find((e) => e.guid === win?.guid);
        expect((impWall?.geometry.volumeMm3 ?? 0) / 1e9).toBeCloseTo(1.368, 3);
        const wallSolid = impWall?.geometry.solids[0];
        const winSolid = impWin?.geometry.solids[0];
        if (!wallSolid || !winSolid) throw new Error('Missing imported alongY solids');
        expectBoundsClose(getBounds(wallSolid), {
          xMin: 3700,
          xMax: 4000,
          yMin: 0,
          yMax: 3000,
          zMin: 0,
          zMax: 2000,
        });
        expectBoundsClose(getBounds(winSolid), {
          xMin: 3700,
          xMax: 3800,
          yMin: 1050,
          yMax: 2050,
          zMin: 500,
          zMax: 1500,
        });
      } finally {
        disposeImportedModel(imported);
      }
    }
  });

  it('rejects empty Group cutters on both recipe and retained walls', () => {
    const EmptyCutterWindow = family<{ readonly width: number; readonly height: number }>(
      'EmptyCutterWindow',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([1000, 50, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: () => el('Group', {}),
      }
    );
    const RetainedWall = makeRetainedWall({ length: 3000, thickness: 300, height: 2000 });
    const win = EmptyCutterWindow({ key: 'win', width: 1000, height: 1000 });

    const recipeResult = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({ key: 'w', length: 3000, thickness: 300, height: 2000, voids: [win] }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(recipeResult.ok).toBe(false);
    if (!recipeResult.ok) expect(recipeResult.error.code).toBe('FAMILIES_EMPTY_OPENING_CUTTER');

    using evaluator = new csg.Evaluator();
    const retainedResult = familiesToBim(
      resolve(Storey({ key: 's', items: [RetainedWall({ key: 'w', voids: [win] })] })),
      { project: PROJECT, bodyEvaluator: evaluator }
    );
    expect(retainedResult.ok).toBe(false);
    if (!retainedResult.ok) expect(retainedResult.error.code).toBe('FAMILIES_EMPTY_OPENING_CUTTER');
  });

  it('rejects partial-depth cutters on both recipe and retained walls', () => {
    const PartialCutterWindow = family<{ readonly width: number; readonly height: number }>(
      'PartialCutterWindow',
      (p) =>
        el('Box', {
          size: [p.width, 150, p.height],
          transform: [tTranslate([1000, 75, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: (p) =>
          el('Box', {
            size: [p.width, 150, p.height],
            transform: [tTranslate([1000, 75, 500])],
          }),
      }
    );
    const RetainedWall = makeRetainedWall({ length: 3000, thickness: 300, height: 2000 });
    const win = PartialCutterWindow({ key: 'win', width: 1000, height: 1000 });

    const recipeResult = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({ key: 'w', length: 3000, thickness: 300, height: 2000, voids: [win] }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(recipeResult.ok).toBe(false);
    if (!recipeResult.ok)
      expect(recipeResult.error.code).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');

    using evaluator = new csg.Evaluator();
    const retainedResult = familiesToBim(
      resolve(Storey({ key: 's', items: [RetainedWall({ key: 'w', voids: [win] })] })),
      { project: PROJECT, bodyEvaluator: evaluator }
    );
    expect(retainedResult.ok).toBe(false);
    if (!retainedResult.ok) {
      expect(retainedResult.error.code).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');
    }
  });

  it('rejects non-rectangular (Cylinder, boolean) and tilted cutters cleanly', () => {
    const makeFill = (name: string, opening: () => Element) =>
      family<{ readonly width: number; readonly height: number }>(
        name,
        (p) =>
          el('Box', {
            size: [p.width, 200, p.height],
            transform: [tTranslate([1000, 50, 500])],
          }),
        { role: 'fill', archetype: 'window', opening }
      );

    const cases: ReadonlyArray<{
      readonly label: string;
      readonly message: string;
      readonly opening: () => Element;
    }> = [
      {
        label: 'Cylinder cutter',
        message: 'require a Box or a csg.extrude of a rectangle',
        opening: () =>
          el('Cylinder', {
            radius: 500,
            height: 300,
            transform: [tRotate(90, { axis: [1, 0, 0] }), tTranslate([1500, 300, 1000])],
          }),
      },
      {
        label: 'boolean Cut cutter',
        message: 'require a Box or a csg.extrude of a rectangle',
        opening: () =>
          el('Geometry', {
            node: csg.cut(csg.box(1200, 300, 1200), csg.box(200, 300, 200)),
            transform: [tTranslate([900, 0, 400])],
          }),
      },
      {
        label: 'tilted Box cutter',
        message: 'must be axis-aligned to the wall',
        opening: () =>
          el('Box', {
            size: [1200, 300, 1200],
            transform: [tRotate(15), tTranslate([900, 0, 400])],
          }),
      },
    ];

    for (const { label, message, opening } of cases) {
      const Fill = makeFill(label.replace(/\s+/g, ''), opening);
      const tree = resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({
              key: 'w',
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [Fill({ key: 'win', width: 1000, height: 1000 })],
            }),
          ],
        })
      );
      const result = familiesToBim(tree, { project: PROJECT });
      expect(result.ok, label).toBe(false);
      if (!result.ok) {
        expect(result.error.code, label).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');
        expect(result.error.message, label).toContain(message);
      }
    }
  });

  it('rejects a cutter smaller than the fill aperture or outside the wall', () => {
    const UndersizedCutter = family<{ readonly width: number; readonly height: number }>(
      'UndersizedCutter',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([1000, 50, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: () =>
          el('Box', {
            size: [800, 300, 800],
            transform: [tTranslate([1100, 0, 600])],
          }),
      }
    );
    const undersized = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({
              key: 'w',
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [UndersizedCutter({ key: 'win', width: 1000, height: 1000 })],
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(undersized.ok).toBe(false);
    if (!undersized.ok) expect(undersized.error.code).toBe('WINDOW_EXCEEDS_OPENING_BOUNDS');

    const OutsideCutter = family<{ readonly width: number; readonly height: number }>(
      'OutsideCutter',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([2000, 50, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: () =>
          el('Box', {
            size: [1200, 300, 1200],
            transform: [tTranslate([3000, 0, 400])],
          }),
      }
    );
    const outside = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({
              key: 'w',
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [OutsideCutter({ key: 'win', width: 1000, height: 1000 })],
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.error.code).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');
  });

  type Vec = readonly [number, number, number];
  interface CutWindowProps {
    readonly width: number;
    readonly height: number;
    readonly at: Vec;
    readonly cutSize: Vec;
    readonly cutAt: Vec;
  }
  const CutWindow = family<CutWindowProps>(
    'CutWindow',
    (p) => el('Box', { size: [p.width, 100, p.height], transform: [tTranslate(p.at)] }),
    {
      role: 'fill',
      archetype: 'window',
      opening: (p) => el('Box', { size: p.cutSize, transform: [tTranslate(p.cutAt)] }),
    }
  );

  it.each([
    {
      label: 'below the floor',
      at: [1000, 100, 0] as const,
      cutSize: [1000, 300, 1010] as const,
      cutAt: [1000, 0, -10] as const,
      expected: { width: 1000, height: 1000, offsetAlongWall: 1000, offsetFromFloor: 0 },
    },
    {
      label: 'past the wall end and top',
      at: [2000, 100, 1000] as const,
      cutSize: [1200, 300, 1200] as const,
      cutAt: [1900, 0, 900] as const,
      expected: { width: 1100, height: 1100, offsetAlongWall: 1900, offsetFromFloor: 900 },
    },
  ])('clips a cutter that overshoots $label to the wall', ({ at, cutSize, cutAt, expected }) => {
    const tree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'w',
            length: 3000,
            thickness: 300,
            height: 2000,
            voids: [CutWindow({ key: 'win', width: 1000, height: 1000, at, cutSize, cutAt })],
          }),
        ],
      })
    );
    using evaluator = new csg.Evaluator();
    const viewport = evaluateModel(tree, evaluator, {}, { shapes: true }).byKeyPath.get(
      's/w'
    )?.shape;
    if (!viewport || !isOk(viewport) || !isShape3D(viewport.value)) {
      throw new Error('Expected 3D viewport wall');
    }
    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    const wallId = projected.idByKeyPath.get('s/w');
    const openingId = projected.idByKeyPath.get('s/w/voids:win');
    if (!wallId || !openingId) throw new Error('Missing projected records');
    const wall = model.getElement(wallId);
    if (wall?.category !== 'WALL') throw new Error('Expected a wall');
    expect(model.getElement(openingId)).toMatchObject({ spec: expected });
    expect(unwrap(measureVolume(bodySolids(wall.geometry)[0])) / 1e9).toBeCloseTo(
      unwrap(measureVolume(viewport.value)) / 1e9,
      5
    );
  });

  const FULL_WINDOW = {
    key: 'win',
    width: 1000,
    height: 1000,
    at: [1000, -50, 500],
    cutSize: [1000, 300, 1000],
    cutAt: [1000, -150, 500],
  } as const;

  it.each([
    {
      label: 'a centred wall with a fused pilaster',
      node: () =>
        csg.translate(csg.fuse(csg.box(3000, 300, 2000), csg.box(200, 450, 2000)), [0, -150, 0]),
    },
    {
      label: 'a centred wall with a non-rectangular profile',
      node: () =>
        csg.extrude(
          csg.polygon([
            [0, -150, 0],
            [3000, -150, 0],
            [3000, 150, 0],
            [200, 150, 0],
            [200, 300, 0],
            [0, 300, 0],
          ]),
          [0, 0, 2000]
        ),
    },
  ])('accepts a full-depth cutter and rejects a shallow one on $label', ({ node }) => {
    const options = {
      semantics: civilSemantics({
        kind: 'product',
        category: 'wall',
        role: 'wall',
        material: 'Concrete',
        dimensionsMm: { length: 3000, width: 300, height: 2000 },
      }),
    };
    const HostWall = family<{ readonly voids: readonly Element[] }>(
      'HostWall',
      (p) => el('Geometry', { node: node(), voids: p.voids }),
      options
    );
    const project = (window: Element) => {
      const tree = resolve(Storey({ key: 's', items: [HostWall({ key: 'w', voids: [window] })] }));
      using evaluator = new csg.Evaluator();
      return familiesToBim(tree, { project: PROJECT, bodyEvaluator: evaluator });
    };

    const projected = unwrap(project(CutWindow(FULL_WINDOW)));
    using model = projected.model;
    const openingId = projected.idByKeyPath.get('s/w/voids:win');
    if (!openingId) throw new Error('Missing opening');
    expect(model.getElement(openingId)).toMatchObject({
      spec: { width: 1000, height: 1000, offsetAlongWall: 1000, offsetFromFloor: 500 },
    });

    const shallow = project(CutWindow({ ...FULL_WINDOW, cutSize: [1000, 200, 1000] }));
    expect(shallow.ok).toBe(false);
    if (!shallow.ok) expect(shallow.error.code).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');
  });

  it('accepts a full-depth cutter on a Y-running wall with a fused pilaster', () => {
    const PilasterWall = family<WallProps>(
      'PilasterWall',
      (p) =>
        el('Box', {
          size: [p.thickness, p.length, p.height],
          fuse: [el('Box', { size: [p.thickness + 150, 200, p.height] })],
          voids: p.voids ?? [],
          transform: [tTranslate([-p.thickness, 0, 0])],
        }),
      { archetype: 'wall' }
    );
    const YWindow = family<{ readonly width: number; readonly height: number }>(
      'YWindow',
      (p) => el('Box', { size: [300, p.width, p.height], transform: [tTranslate([0, 1000, 500])] }),
      { role: 'fill', archetype: 'window' }
    );
    const tree = resolve(
      Storey({
        key: 's',
        items: [
          PilasterWall({
            key: 'w',
            length: 3000,
            thickness: 300,
            height: 2000,
            axisX: [0, 1, 0],
            voids: [YWindow({ key: 'win', width: 1000, height: 1000 })],
          }),
        ],
      })
    );
    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    const openingId = projected.idByKeyPath.get('s/w/voids:win');
    if (!openingId) throw new Error('Missing opening');
    expect(model.getElement(openingId)).toMatchObject({
      spec: { width: 1000, height: 1000, offsetAlongWall: 1000, offsetFromFloor: 500 },
    });
  });

  it('supports explicit rough opening specs directly on authoring().addDoorAndCutWall', () => {
    using doc = new BimDocument();
    unwrap(doc.init(PROJECT));
    const wallId = unwrap(
      authoring(doc).addWall({
        length: 3000,
        height: 2500,
        thickness: 300,
        origin: [0, 0, 0],
        axisX: [1, 0, 0],
        axisZ: [0, 0, 1],
        materialName: 'Concrete',
      })
    );
    const doorId = unwrap(
      authoring(doc).addDoorAndCutWall(
        {
          wallLocalId: wallId,
          width: 1000,
          height: 2100,
          offsetAlongWall: 1000,
          offsetFromFloor: 0,
          materialName: 'Timber',
        },
        {
          stableKey: 'door',
          openingStableKey: 'opening',
          opening: {
            kind: 'WALL_OPENING',
            width: 1200,
            height: 2200,
            offsetAlongWall: 900,
            offsetFromFloor: 0,
          },
        }
      )
    );
    const wall = doc.getElement(wallId);
    const opening = doc.getAllElements().find((e) => e.category === 'OPENING');
    if (wall?.category !== 'WALL' || opening?.category !== 'OPENING') {
      throw new Error('Missing wall or opening');
    }
    expect(opening.spec).toEqual({
      kind: 'WALL_OPENING',
      width: 1200,
      height: 2200,
      offsetAlongWall: 900,
      offsetFromFloor: 0,
    });
    expect(unwrap(measureVolume(bodySolids(wall.geometry)[0])) / 1e9).toBeCloseTo(1.458, 5);
    const doorBounds = unwrap(doc.bounds(doorId, 'WORLD')).bounds;
    expectBoundsClose(doorBounds, { xMin: 1000, xMax: 2000, zMin: 0, zMax: 2100 }, 5);
  });

  it('extracts rectangular openings from Geometry nodes using csg.translate and rectangular Extrude', () => {
    const IrTranslatedWindow = family<{ readonly width: number; readonly height: number }>(
      'IrTranslatedWindow',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([1000, 50, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: (p) =>
          el('Geometry', {
            node: csg.translate(csg.box(p.width + 200, 300, p.height + 200), [900, 0, 400]),
          }),
      }
    );

    const ExtrudedRectDoor = family<{ readonly width: number; readonly height: number }>(
      'ExtrudedRectDoor',
      (p) =>
        el('Geometry', {
          node: csg.extrude(
            csg.polygon([
              [0, 0, 0],
              [0, p.width, 0],
              [-300, p.width, 0],
              [-300, 0, 0],
            ]),
            [0, 0, p.height]
          ),
          transform: [tTranslate([0, 1000, 0])],
        }),
      { role: 'fill', archetype: 'door' }
    );

    const YExtrudedWall = family<{
      readonly length: number;
      readonly thickness: number;
      readonly height: number;
      readonly axisX: readonly [number, number, number];
      readonly voids: readonly Element[];
    }>(
      'YExtrudedWall',
      (p) =>
        el('Geometry', {
          node: csg.extrude(
            csg.polygon([
              [0, 0, 0],
              [0, p.length, 0],
              [-p.thickness, p.length, 0],
              [-p.thickness, 0, 0],
            ]),
            [0, 0, p.height]
          ),
          voids: p.voids,
        }),
      { archetype: 'wall' }
    );

    const tree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'wx',
            length: 3000,
            thickness: 300,
            height: 2000,
            voids: [IrTranslatedWindow({ key: 'w1', width: 1000, height: 1000 })],
          }),
          YExtrudedWall({
            key: 'wy',
            length: 3000,
            thickness: 300,
            height: 2500,
            axisX: [0, 1, 0],
            voids: [ExtrudedRectDoor({ key: 'd1', width: 1000, height: 2100 })],
          }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    const winOpeningId = projected.idByKeyPath.get('s/wx/voids:w1');
    const doorOpeningId = projected.idByKeyPath.get('s/wy/voids:d1');
    if (!winOpeningId || !doorOpeningId) throw new Error('Missing openings');
    expect(model.getElement(winOpeningId)).toMatchObject({
      category: 'OPENING',
      spec: {
        kind: 'WALL_OPENING',
        width: 1200,
        height: 1200,
        offsetAlongWall: 900,
        offsetFromFloor: 400,
      },
    });
    expect(model.getElement(doorOpeningId)).toMatchObject({
      category: 'OPENING',
      spec: {
        kind: 'WALL_OPENING',
        width: 1000,
        height: 2100,
        offsetAlongWall: 1000,
        offsetFromFloor: 0,
      },
    });
  });

  it('rejects grazing cutters within tolerance and negative filler dimensions', () => {
    const GrazingCutter = family<{ readonly width: number; readonly height: number }>(
      'GrazingCutter',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [tTranslate([1000, 50, 500])],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: () =>
          el('Box', {
            size: [1000, 300, 1000],
            transform: [tTranslate([3000 - 1e-7, 0, 500])],
          }),
      }
    );
    const grazing = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({
              key: 'w',
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [GrazingCutter({ key: 'win', width: 1000, height: 1000 })],
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(grazing.ok).toBe(false);
    if (!grazing.ok) expect(grazing.error.code).toBe('FAMILIES_UNSUPPORTED_OPENING_CUTTER');

    using doc = new BimDocument();
    unwrap(doc.init(PROJECT));
    const wallId = unwrap(
      authoring(doc).addWall({
        length: 3000,
        height: 2500,
        thickness: 300,
        origin: [0, 0, 0],
        axisX: [1, 0, 0],
        axisZ: [0, 0, 1],
        materialName: 'Concrete',
      })
    );
    const badDoor = authoring(doc).addDoorAndCutWall(
      {
        wallLocalId: wallId,
        width: -100,
        height: 2100,
        offsetAlongWall: 1000,
        offsetFromFloor: 0,
        materialName: 'Timber',
      },
      {
        opening: {
          kind: 'WALL_OPENING',
          width: 1000,
          height: 2100,
          offsetAlongWall: 1000,
          offsetFromFloor: 0,
        },
      }
    );
    expect(badDoor.ok).toBe(false);
    if (!badDoor.ok) expect(badDoor.error.code).toBe('INVALID_OPENING');
  });

  it('extracts offsets for Geometry fills, rectangularProfile cutters, and rotated axisX flush fills', () => {
    const IrFillWindow = family<{ readonly width: number; readonly height: number }>(
      'IrFillWindow',
      (p) =>
        el('Geometry', {
          node: csg.translate(csg.box(p.width, 200, p.height), [1000, 50, 500]),
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: (p) =>
          el('Geometry', {
            node: csg.translate(
              csg.extrude(csg.rectangularProfile(p.width + 200, 300), [0, 0, p.height + 200]),
              [1000 + p.width / 2, 150, 400]
            ),
          }),
      }
    );
    const OffsetPolyDoor = family<{ readonly width: number; readonly height: number }>(
      'OffsetPolyDoor',
      (p) =>
        el('Geometry', {
          node: csg.extrude(
            csg.polygon([
              [1000, 0, 0],
              [1000 + p.width, 0, 0],
              [1000 + p.width, 300, 0],
              [1000, 300, 0],
            ]),
            [0, 0, p.height]
          ),
        }),
      { role: 'fill', archetype: 'door' }
    );

    const deg45 = Math.PI / 4;
    const ax45: readonly [number, number, number] = [Math.cos(deg45), Math.sin(deg45), 0];
    const ay45: readonly [number, number, number] = [-Math.sin(deg45), Math.cos(deg45), 0];
    const deg15 = (15 * Math.PI) / 180;
    const ax15: readonly [number, number, number] = [Math.cos(deg15), Math.sin(deg15), 0];
    const ay15: readonly [number, number, number] = [-Math.sin(deg15), Math.cos(deg15), 0];

    const RotatedAxisWall = family<{
      readonly length: number;
      readonly thickness: number;
      readonly height: number;
      readonly axisX: readonly [number, number, number];
      readonly angleDeg: number;
      readonly voids: readonly Element[];
    }>(
      'RotatedAxisWall',
      (p) =>
        el('Geometry', {
          node: csg.rotate(csg.box(p.length, p.thickness, p.height), p.angleDeg),
          voids: p.voids,
        }),
      { archetype: 'wall' }
    );

    const AxisAlignedFill = family<{
      readonly width: number;
      readonly height: number;
      readonly along: number;
      readonly axisX: readonly [number, number, number];
      readonly axisY: readonly [number, number, number];
      readonly angleDeg: number;
      readonly yShift: number;
    }>(
      'AxisAlignedFill',
      (p) =>
        el('Box', {
          size: [p.width, 200, p.height],
          transform: [
            tRotate(p.angleDeg),
            tTranslate([
              p.along * p.axisX[0] + p.yShift * p.axisY[0],
              p.along * p.axisX[1] + p.yShift * p.axisY[1],
              500,
            ]),
          ],
        }),
      {
        role: 'fill',
        archetype: 'window',
        opening: (p) =>
          el('Box', {
            size: [p.width, 300, p.height],
            transform: [
              tRotate(p.angleDeg),
              tTranslate([p.along * p.axisX[0], p.along * p.axisX[1], 500]),
            ],
          }),
      }
    );

    const tree = resolve(
      Storey({
        key: 's',
        items: [
          RecipeWall({
            key: 'wIr',
            length: 3000,
            thickness: 300,
            height: 2000,
            voids: [IrFillWindow({ key: 'win', width: 1000, height: 1000 })],
          }),
          RecipeWall({
            key: 'wPoly',
            length: 3000,
            thickness: 300,
            height: 2500,
            voids: [OffsetPolyDoor({ key: 'door', width: 1000, height: 2100 })],
          }),
          RotatedAxisWall({
            key: 'w45',
            length: 3000,
            thickness: 300,
            height: 2000,
            axisX: ax45,
            angleDeg: 45,
            voids: [
              AxisAlignedFill({
                key: 'startFlush',
                width: 1000,
                height: 1000,
                along: 0,
                axisX: ax45,
                axisY: ay45,
                angleDeg: 45,
                yShift: 50,
              }),
            ],
          }),
          RotatedAxisWall({
            key: 'w15',
            length: 3000,
            thickness: 300,
            height: 2000,
            axisX: ax15,
            angleDeg: 15,
            voids: [
              AxisAlignedFill({
                key: 'endFlush',
                width: 1000,
                height: 1000,
                along: 2000,
                axisX: ax15,
                axisY: ay15,
                angleDeg: 15,
                yShift: 50,
              }),
            ],
          }),
        ],
      })
    );

    const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
    using model = projected.model;
    const irWin = projected.idByKeyPath.get('s/wIr/voids:win');
    const polyDoor = projected.idByKeyPath.get('s/wPoly/voids:door');
    const flush45 = projected.idByKeyPath.get('s/w45/voids:startFlush');
    const flush15 = projected.idByKeyPath.get('s/w15/voids:endFlush');
    if (!irWin || !polyDoor || !flush45 || !flush15) throw new Error('Missing projected openings');
    expect(model.getElement(irWin)).toMatchObject({
      spec: { width: 1200, height: 1200, offsetAlongWall: 900, offsetFromFloor: 400 },
    });
    expect(model.getElement(polyDoor)).toMatchObject({
      spec: { width: 1000, height: 2100, offsetAlongWall: 1000, offsetFromFloor: 0 },
    });
    expect(model.getElement(flush45)).toMatchObject({
      spec: { width: 1000, height: 1000, offsetAlongWall: 0, offsetFromFloor: 500 },
    });
    const flush15El = model.getElement(flush15);
    if (flush15El?.category !== 'OPENING' || flush15El.spec.kind !== 'WALL_OPENING') {
      throw new Error('Expected WALL_OPENING for flush15');
    }
    expect(flush15El.spec.width).toBeCloseTo(1000, 9);
    expect(flush15El.spec.height).toBeCloseTo(1000, 9);
    expect(flush15El.spec.offsetAlongWall).toBeCloseTo(2000, 9);
    expect(flush15El.spec.offsetFromFloor).toBeCloseTo(500, 9);
  });

  interface FillSolidCase {
    readonly label: string;
    readonly archetype: 'door' | 'window';
    readonly size: readonly [number, number];
    readonly node: csg.IRNode;
    readonly move: readonly [number, number, number];
    /** Without a cutter, the solid of the fill cuts the wall. */
    readonly hasCutter: boolean;
    /** Extra width of the cutter on each side of the filler. */
    readonly sideGap?: number;
    readonly expected: readonly [number, number];
  }

  const leaf = csg.box(900, 50, 2100);
  const leaves = [
    ['a door leaf', leaf],
    ['a glazed leaf', csg.cut(leaf, csg.translate(csg.box(700, 50, 1800), [100, 0, 200]))],
    ['a leaf with a handle', csg.fuse(leaf, csg.translate(csg.box(20, 60, 120), [50, 50, 1000]))],
  ] as const;
  const poses = [
    // Leaf at x [100, 1000].
    ['open by 180 degrees', (node: csg.IRNode) => csg.rotate(node, 180)],
    // Leaf at x [1900, 2800].
    [
      'open by 180 degrees on its other side',
      (node: csg.IRNode) => csg.rotate(node, 180, { at: [900, 0, 0] }),
    ],
    ['slid open by its width', (node: csg.IRNode) => csg.translate(node, [900, 75, 0])],
  ] as const;

  it.each<FillSolidCase>([
    // The opening is at x [100, 2800], so it holds the door in both positions.
    ...leaves.flatMap(([name, node]) =>
      poses.map(([pose, turned]) => ({
        label: `${name}, ${pose} in a wide opening`,
        archetype: 'door' as const,
        size: [900, 2100] as const,
        node: turned(node),
        move: [1000, 0, 0] as const,
        hasCutter: true,
        sideGap: 900,
        expected: [1000, 0] as const,
      }))
    ),
    {
      // Leaf at x [1000, 1900]. The opening also holds a door that starts at x 1900.
      label: 'a closed door with its origin at its right side, in a wide opening',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(leaf, [-900, 0, 0]),
      move: [1900, 0, 0],
      hasCutter: true,
      sideGap: 900,
      expected: [1000, 0],
    },
    {
      // Turned around, and then moved back. The leaf is at x [1000, 1900].
      label: 'a closed door that is turned around, in a wide opening',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(csg.rotate(leaf, 180), [900, 50, 0]),
      move: [1000, 0, 0],
      hasCutter: true,
      sideGap: 900,
      expected: [1000, 0],
    },
    {
      // The door starts at its centre, x 1450. The opening also holds a door that starts there.
      label: 'a door that starts at its centre, in a wide opening',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(leaf, [-450, 0, 0]),
      move: [1450, 0, 0],
      hasCutter: true,
      sideGap: 900,
      expected: [1000, 0],
    },
    {
      // The opening is at x [0, 3000], so it also holds a window at the start of the wall.
      label: 'a window moved only in its geometry, in a wide opening',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(csg.box(1000, 200, 1200), [1000, 0, 0]),
      move: [0, 0, 0],
      hasCutter: true,
      sideGap: 1000,
      expected: [1000, 0],
    },
    {
      label: 'a door moved only in its geometry, in a wide opening',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(leaf, [900, 0, 0]),
      move: [0, 0, 0],
      hasCutter: true,
      sideGap: 900,
      expected: [900, 0],
    },
    {
      // Leaf at x [950, 1000]: 50 mm wide along the wall, and as high as the door.
      label: 'a door leaf drawn open by 90 degrees',
      archetype: 'door',
      size: [900, 2100],
      node: csg.rotate(csg.box(900, 50, 2100), 90),
      move: [1000, 0, 0],
      hasCutter: true,
      expected: [1000, 0],
    },
    {
      // Leaf at x [1050, 1850], z [0, 2050].
      label: 'a door leaf 100 mm narrower than its opening',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(csg.box(800, 50, 2050), [50, 75, 0]),
      move: [1000, 0, 0],
      hasCutter: true,
      expected: [1000, 0],
    },
    {
      // Leaf at x [1000, 1900], z [10, 2100]: only the height differs from the door.
      label: 'a door leaf with a 10 mm floor gap',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(csg.box(900, 50, 2090), [0, 75, 10]),
      move: [1000, 0, 0],
      hasCutter: true,
      expected: [1000, 0],
    },
    {
      // The leaf turns on its hinge at x 1000, to x [100, 1000]: full size, but beside the opening.
      label: 'a door leaf with a handle, open by 180 degrees',
      archetype: 'door',
      size: [900, 2100],
      node: csg.rotate(
        csg.fuse(csg.box(900, 50, 2100), csg.translate(csg.box(20, 60, 120), [50, 50, 1000])),
        180
      ),
      move: [1000, 0, 0],
      hasCutter: true,
      expected: [1000, 0],
    },
    {
      // Leaf at x [1000 + 900, 1900 + 900]: full size, but beside the opening.
      label: 'a glazed door leaf, slid open by its width',
      archetype: 'door',
      size: [900, 2100],
      node: csg.translate(
        csg.cut(csg.box(900, 50, 2100), csg.translate(csg.box(700, 50, 1800), [100, 0, 200])),
        [900, 75, 0]
      ),
      move: [1000, 0, 0],
      hasCutter: true,
      expected: [1000, 0],
    },
    {
      // The origin of the cylinder is its centre, at x 1500 + 500, z 900 + 500.
      label: 'a round window',
      archetype: 'window',
      size: [1000, 1000],
      node: csg.translate(
        csg.rotate(csg.cylinder(500, 60), -90, { axis: [1, 0, 0] }),
        [500, 70, 500]
      ),
      move: [1500, 0, 900],
      hasCutter: true,
      expected: [1500, 900],
    },
    {
      // Window at x [1500, 2500], z [900, 2100]. Sill at x [1440, 2560], z [850, 900].
      label: 'a window with a sill',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(
        csg.fuse(csg.translate(csg.box(1000, 60, 1200), [60, 60, 50]), csg.box(1120, 60, 50)),
        [-60, 0, -50]
      ),
      move: [1500, 0, 900],
      hasCutter: true,
      expected: [1500, 900],
    },
    {
      // Solid at x [1450, 2550], z [850, 2150]: 50 mm of trim on each side of the window.
      label: 'a window with trim',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(csg.box(1100, 200, 1300), [-50, 0, -50]),
      move: [1500, 0, 900],
      hasCutter: false,
      expected: [1500, 900],
    },
    {
      // Centre at x 2000, z 1500: 2000 - 1000 / 2 = 1500 and 1500 - 1200 / 2 = 900.
      label: 'a window that starts at its centre',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(csg.box(1000, 60, 1200), [-500, 0, -600]),
      move: [2000, 0, 1500],
      hasCutter: true,
      expected: [1500, 900],
    },
    {
      // Outer box at x [2000 - 500, 2000 + 500], z [1500 - 600, 1500 + 600].
      label: 'a frame that starts at its centre',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(
        csg.cut(csg.box(1000, 60, 1200), csg.translate(csg.box(900, 60, 1100), [50, 0, 50])),
        [-500, 0, -600]
      ),
      move: [2000, 0, 1500],
      hasCutter: true,
      expected: [1500, 900],
    },
    {
      // The tool is a box of the full size too, at x 1500 + 200 = 1700, inside the opening.
      label: 'a window cut by a tool of its own size',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(
        csg.cut(csg.box(1000, 60, 1200), csg.translate(csg.box(1000, 60, 1200), [200, 0, 0])),
        [-500, 0, -600]
      ),
      move: [2000, 0, 1500],
      hasCutter: true,
      sideGap: 200,
      expected: [1500, 900],
    },
    {
      // Boxes at x 1500 - 200 = 1300 and x 1500 + 200 = 1700, both inside the opening.
      label: 'two boxes of the full size at different positions',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.fuse(
        csg.translate(csg.box(1000, 60, 1200), [-200, 0, 0]),
        csg.translate(csg.box(1000, 60, 1200), [200, 60, 0])
      ),
      move: [1500, 0, 900],
      hasCutter: true,
      sideGap: 200,
      expected: [1500, 900],
    },
    {
      label: 'a window moved only in its geometry',
      archetype: 'window',
      size: [1000, 1200],
      node: csg.translate(csg.box(1000, 200, 1200), [1500, 0, 900]),
      move: [0, 0, 0],
      hasCutter: false,
      expected: [1500, 900],
    },
  ])(
    'exports the authored filler offset for $label',
    async ({
      archetype,
      size: [width, height],
      node,
      move,
      hasCutter,
      sideGap = 0,
      expected: [along, floor],
    }) => {
      const cutter = () =>
        el('Box', {
          size: [width + 2 * sideGap, 200, height],
          transform: [tTranslate([along - sideGap, 0, floor])],
        });
      const Fill = family<{ readonly width: number; readonly height: number }>(
        'Fill',
        () => el('Geometry', { node, transform: [tTranslate(move)] }),
        { role: 'fill', archetype, ...(hasCutter ? { opening: cutter } : {}) }
      );
      const voids = [Fill({ key: 'f', width, height })];
      const wall = RecipeWall({ key: 'w', length: 4000, thickness: 200, height: 2700, voids });
      const tree = resolve(Storey({ key: 's', items: [wall] }));

      const projected = unwrap(familiesToBim(tree, { project: PROJECT }));
      using model = projected.model;
      const fillId = projected.idByKeyPath.get('s/w/voids:f/fill');
      if (!fillId) throw new Error('Missing projected filler');
      const filler = model.getElement(fillId);
      expect(filler).toMatchObject({
        spec: { width, height, offsetAlongWall: along, offsetFromFloor: floor },
      });

      const imported = unwrap(await fromIfc(unwrap(await toIfc(model, META))));
      try {
        const solid = imported.elements.find((e) => e.guid === filler?.guid)?.geometry.solids[0];
        if (!solid) throw new Error('Missing imported filler solid');
        expectBoundsClose(getBounds(solid), {
          xMin: along,
          xMax: along + width,
          zMin: floor,
          zMax: floor + height,
        });
      } finally {
        disposeImportedModel(imported);
      }
    }
  );
});
