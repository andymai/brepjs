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
    return el('Box', {
      size: alongY ? [p.thickness, p.length, p.height] : [p.length, p.thickness, p.height],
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
          transform: [tTranslate(p.alongY ? [50, p.at[0], p.at[1]] : [p.at[0], 50, p.at[1]])],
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
                p.alongY ? [0, p.at[0] - 150, p.at[1] - 50] : [p.at[0] - 150, 0, p.at[1] - 50]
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

      const imported = unwrap(await fromIfc(bytes));
      try {
        const impWall = imported.elements.find((e) => e.guid === wall?.guid);
        const impWin = imported.elements.find((e) => e.guid === win?.guid);
        expect((impWall?.geometry.volumeMm3 ?? 0) / 1e9).toBeCloseTo(1.368, 3);
        const winSolid = impWin?.geometry.solids[0];
        if (!winSolid) throw new Error('Missing imported alongY window solid');
        expectBoundsClose(getBounds(winSolid), {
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

    const cases: ReadonlyArray<{ readonly label: string; readonly opening: () => Element }> = [
      {
        label: 'Cylinder cutter',
        opening: () =>
          el('Cylinder', {
            radius: 500,
            height: 300,
            transform: [tRotate(90, { axis: [1, 0, 0] }), tTranslate([1500, 300, 1000])],
          }),
      },
      {
        label: 'boolean Cut cutter',
        opening: () =>
          el('Geometry', {
            node: csg.cut(csg.box(1200, 300, 1200), csg.box(200, 300, 200)),
            transform: [tTranslate([900, 0, 400])],
          }),
      },
      {
        label: 'tilted Box cutter',
        opening: () =>
          el('Box', {
            size: [1200, 300, 1200],
            transform: [tRotate(15), tTranslate([900, 0, 400])],
          }),
      },
    ];

    for (const { label, opening } of cases) {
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
      }
    }
  });

  it('rejects a cutter smaller than the fill aperture or overflowing the wall', () => {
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

    const OverflowCutter = family<{ readonly width: number; readonly height: number }>(
      'OverflowCutter',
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
            transform: [tTranslate([1900, 0, 400])],
          }),
      }
    );
    const overflow = familiesToBim(
      resolve(
        Storey({
          key: 's',
          items: [
            RecipeWall({
              key: 'w',
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [OverflowCutter({ key: 'win', width: 1000, height: 1000 })],
            }),
          ],
        })
      ),
      { project: PROJECT }
    );
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error.code).toBe('OPENING_EXCEEDS_WALL_BOUNDS');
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
});
