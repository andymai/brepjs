import { authoring } from '../src/model/authoring.js';
import { assert, describe, it, expect, beforeAll } from 'vitest';
import {
  DisposalScope,
  getBounds,
  getVertices,
  measureVolume,
  unwrap,
  vertexPosition,
  type Shape3D,
  type Bounds3D,
} from 'brepjs';
import { initKernel } from '../../../tests/setup.js';
import { BimDocument, type RecordRef } from '../src/index.js';
import {
  disposeImportedModel,
  fromIfc,
  toIfc,
  type GeometryFidelity,
  type ImportedModel,
} from '../src/ifc.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const META = { applicationName: 'brepjs-bim', applicationVersion: '0.1.0' };
const ORIGIN: [number, number, number] = [1000, 2000, 3000];
const X: [number, number, number] = [1, 0, 0];
const Y: [number, number, number] = [0, 1, 0];
const Z: [number, number, number] = [0, 0, 1];

interface Case {
  readonly name: string;
  readonly fidelity: GeometryFidelity;
  readonly add: (model: BimDocument) => RecordRef;
}

const CASES: readonly Case[] = [
  {
    name: 'wall',
    fidelity: 'TESSELLATED_MANIFOLD',
    add: (m) =>
      unwrap(
        authoring(m).addWall({
          length: 5000,
          height: 3000,
          thickness: 200,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'wall running along +Y',
    fidelity: 'TESSELLATED_MANIFOLD',
    add: (m) =>
      unwrap(
        authoring(m).addWall({
          length: 5000,
          height: 3000,
          thickness: 200,
          origin: ORIGIN,
          axisX: Y,
          axisZ: Z,
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'slab',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addSlab({
          length: 500,
          width: 300,
          thickness: 40,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          predefinedType: 'FLOOR',
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'slab running along +Y',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addSlab({
          length: 500,
          width: 300,
          thickness: 40,
          origin: ORIGIN,
          axisX: Y,
          axisZ: Z,
          predefinedType: 'FLOOR',
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'footing',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addFooting({
          length: 500,
          width: 300,
          thickness: 100,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'covering',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addCovering({
          length: 2000,
          width: 1000,
          thickness: 20,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Gypsum',
        })
      ),
  },
  {
    name: 'panel railing',
    fidelity: 'TESSELLATED_MANIFOLD',
    add: (m) =>
      unwrap(
        authoring(m).addRailing({
          length: 1000,
          height: 1100,
          thickness: 50,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Steel',
        })
      ),
  },
  {
    name: 'posted railing',
    fidelity: 'TESSELLATED_MANIFOLD',
    add: (m) =>
      unwrap(
        authoring(m).addRailing({
          length: 1000,
          height: 1100,
          thickness: 50,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Steel',
          infill: 'POSTED',
        })
      ),
  },
  {
    name: 'flat roof',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addRoof({
          length: 4000,
          width: 3000,
          thickness: 200,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          predefinedType: 'FLAT_ROOF',
          materialName: 'Concrete',
        })
      ),
  },
  {
    name: 'pitched roof',
    fidelity: 'TESSELLATED_MANIFOLD',
    add: (m) =>
      unwrap(
        authoring(m).addRoof({
          length: 4000,
          width: 3000,
          thickness: 200,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          predefinedType: 'GABLE_ROOF',
          pitch: 30,
          materialName: 'Timber',
        })
      ),
  },
  {
    name: 'space',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addSpace({
          name: 'Room',
          length: 4000,
          width: 3000,
          height: 2700,
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Air',
        })
      ),
  },
  {
    name: 'pile',
    fidelity: 'PARAMETRIC',
    add: (m) =>
      unwrap(
        authoring(m).addPile({
          length: 6000,
          profile: { kind: 'RECTANGULAR', width: 300, height: 300 },
          origin: ORIGIN,
          axisX: X,
          axisZ: Z,
          materialName: 'Concrete',
        })
      ),
  },
];

function boundsTuple(b: Bounds3D): readonly number[] {
  return [b.xMin, b.xMax, b.yMin, b.yMax, b.zMin, b.zMax];
}

function unionBounds(shapes: readonly Shape3D[]): readonly number[] {
  const all = shapes.map((s) => boundsTuple(getBounds(s)));
  return [0, 2, 4].flatMap((i) => [
    Math.min(...all.map((b) => b[i] ?? Infinity)),
    Math.max(...all.map((b) => b[i + 1] ?? -Infinity)),
  ]);
}

function totalVolume(shapes: readonly Shape3D[]): number {
  return shapes.reduce((sum, s) => sum + unwrap(measureVolume(s)), 0);
}

function newModel(): { readonly model: BimDocument; readonly storeyId: RecordRef } {
  const model = new BimDocument();
  const projectId = unwrap(model.init({ name: 'Placement RoundTrip' }));
  const siteId = unwrap(authoring(model).addSite({ name: 'Site' }));
  const buildingId = unwrap(authoring(model).addBuilding({ name: 'Building' }));
  const storeyId = unwrap(authoring(model).addStorey({ name: 'L1', elevation: 0 }));
  model.aggregate(projectId, siteId);
  model.aggregate(siteId, buildingId);
  model.aggregate(buildingId, storeyId);
  return { model, storeyId };
}

interface EagerBody {
  readonly guid: string;
  readonly bounds: readonly number[];
  readonly volume: number;
}

function eagerBody(model: BimDocument, id: RecordRef): EagerBody {
  const element = model.getElement(id);
  const solids = unwrap(model.placedSolids(element.localId, 'WORLD'));
  try {
    return { guid: element.guid, bounds: unionBounds(solids), volume: totalVolume(solids) };
  } finally {
    for (const s of solids) s[Symbol.dispose]();
  }
}

async function roundTrip(model: BimDocument): Promise<ImportedModel> {
  const bytes = unwrap(await toIfc(model, META));
  return unwrap(await fromIfc(bytes));
}

function expectImportedBody(
  imported: ImportedModel,
  eager: EagerBody,
  fidelity: GeometryFidelity,
  label: string
): void {
  const element = imported.elements.find(({ guid }) => guid === eager.guid);
  expect(element?.geometry.fidelity, label).toBe(fidelity);
  const solid = element?.geometry.solid;
  expect(solid, label).toBeDefined();
  if (solid === null || solid === undefined) throw new Error(`${label} imported without a body`);
  const bounds = boundsTuple(getBounds(solid));
  eager.bounds.forEach((v, i) => expect(bounds[i], `${label} bound ${i}`).toBeCloseTo(v, 1));
  expect(unwrap(measureVolume(solid)) / eager.volume, `${label} volume`).toBeCloseTo(1, 3);
}

describe('element placement survives the IFC round trip', () => {
  const section: [number, number][] = [
    [0, 0],
    [-120, 0],
    [-100, 20],
    [-100, 180],
    [0, 160],
  ];
  const sectionAreaMm2 = 17_200;
  const translated = (s: number, u: number, v: number) => [1000 + s, 2000 + u, 3000 + v] as const;
  const rotated = (s: number, u: number, v: number) => [1000 + v, 2000 + s, 3000 + u] as const;

  it.each([
    { name: 'negative side', sign: 1, axisX: X, axisZ: Z, worldPoint: translated },
    { name: 'positive side', sign: -1, axisX: X, axisZ: Z, worldPoint: translated },
    { name: 'rotated axes', sign: 1, axisX: Y, axisZ: X, worldPoint: rotated },
  ])(
    'places every arbitrary beam profile vertex ($name)',
    async ({ sign, axisX, axisZ, worldPoint }) => {
      const hierarchy = newModel();
      using model = hierarchy.model;
      const points = section.map(([u, v]): [number, number] => [sign * u, v]);
      const length = 600;
      const id = unwrap(
        authoring(model).addBeam({
          length,
          profile: { kind: 'ARBITRARY_CLOSED', points },
          origin: ORIGIN,
          axisX,
          axisZ,
          materialName: 'Steel',
        })
      );
      model.placeIn(id, hierarchy.storeyId);
      const beam = model.getElement(id);
      assert.exists(beam);

      const expected = [0, length].flatMap((s) => points.map(([u, v]) => worldPoint(s, u, v)));
      using scope = new DisposalScope();
      const placed = unwrap(model.placedSolids(beam.localId, 'WORLD')).map((solid) =>
        scope.register(solid)
      );
      const imported = await roundTrip(model);
      try {
        const readBack = imported.elements.find((el) => el.guid === beam.guid);
        assert.exists(readBack);
        for (const [label, solids] of [
          ['IFC', readBack.geometry.solids],
          ['placedSolids', placed],
        ] as const) {
          expect(solids, label).toHaveLength(1);
          const [solid] = solids;
          assert.exists(solid);
          expect(unwrap(measureVolume(solid)), label).toBeCloseTo(sectionAreaMm2 * length, 1);
          const vertices = getVertices(solid).map(vertexPosition);
          expect(vertices, label).toHaveLength(expected.length);
          for (const [x, y, z] of expected) {
            expect(vertices, label).toContainEqual([
              expect.closeTo(x, 4),
              expect.closeTo(y, 4),
              expect.closeTo(z, 4),
            ]);
          }
        }
      } finally {
        disposeImportedModel(imported);
      }
    }
  );

  it('imports swept and tessellated bodies at the bounds placedSolids reports', async () => {
    const { model, storeyId } = newModel();
    const eager: Array<{ readonly c: Case; readonly body: EagerBody }> = [];
    for (const c of CASES) {
      const id = c.add(model);
      model.placeIn(id, storeyId);
      eager.push({ c, body: eagerBody(model, id) });
    }
    const imported = await roundTrip(model);
    try {
      expect(imported.diagnostics.issues.filter((i) => i.severity === 'error')).toEqual([]);
      for (const { c, body } of eager) expectImportedBody(imported, body, c.fidelity, c.name);
    } finally {
      disposeImportedModel(imported);
      model[Symbol.dispose]();
    }
  }, 120000);

  it('cuts a door void where the corner-anchored wall body has it', async () => {
    const { model, storeyId } = newModel();
    const wallId = unwrap(
      authoring(model).addWall({
        length: 5000,
        height: 3000,
        thickness: 200,
        origin: ORIGIN,
        axisX: X,
        axisZ: Z,
        materialName: 'Concrete',
      })
    );
    model.placeIn(wallId, storeyId);
    const doorId = unwrap(
      authoring(model).addDoorAndCutWall({
        wallLocalId: wallId,
        width: 900,
        height: 2100,
        offsetAlongWall: 1000,
        offsetFromFloor: 0,
        materialName: 'Timber',
      })
    );
    model.placeIn(doorId, storeyId);
    const wall = eagerBody(model, wallId);
    expect(wall.volume / (5000 * 3000 * 200 - 900 * 2100 * 200)).toBeCloseTo(1, 6);

    const imported = await roundTrip(model);
    try {
      expectImportedBody(imported, wall, 'TESSELLATED_MANIFOLD', 'wall with door');
    } finally {
      disposeImportedModel(imported);
      model[Symbol.dispose]();
    }
  }, 60000);
});
