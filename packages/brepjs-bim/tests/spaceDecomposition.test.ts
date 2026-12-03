import { unwrap } from 'brepjs';
import { beforeAll, expect, it } from 'vitest';
import { IFCRELAGGREGATES, IFCRELCONTAINEDINSPATIALSTRUCTURE } from 'web-ifc';
import { initKernel } from '../../../tests/setup.js';
import type { RecordRef } from '../src/identity/recordRef.js';
import { fromIfc } from '../src/import/fromIfc.js';
import { disposeImportedModel } from '../src/import/importedModel.js';
import { SpfReader } from '../src/import/spfReader.js';
import { authoring } from '../src/model/authoring.js';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc } from '../src/serialize/toIfc.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const META = { applicationName: 'brepjs-bim', applicationVersion: '0.1.0' };
const UP: [number, number, number] = [0, 0, 1];
const X_AXIS: [number, number, number] = [1, 0, 0];

function addSpace(doc: BimDocument, name: string): RecordRef {
  return unwrap(
    authoring(doc).addSpace({
      name,
      length: 4000,
      width: 3000,
      height: 3000,
      origin: [0, 0, 0],
      axisX: X_AXIS,
      axisZ: UP,
      materialName: 'Air',
      predefinedType: 'INTERNAL',
      isExternal: false,
    })
  );
}

// A storey that holds a wall and a space through placeIn, so one CONTAINED_IN edge carries both.
function storeyWithWallAndSpace(doc: BimDocument) {
  const project = unwrap(doc.init({ name: 'Spaces' }));
  const site = unwrap(authoring(doc).addSite({ name: 'Site' }));
  const building = unwrap(authoring(doc).addBuilding({ name: 'Building' }));
  const storey = unwrap(authoring(doc).addStorey({ name: 'L1', elevation: 0 }));
  unwrap(doc.aggregate(project, site));
  unwrap(doc.aggregate(site, building));
  unwrap(doc.aggregate(building, storey));
  const wall = unwrap(
    authoring(doc).addWall({
      length: 5000,
      height: 3000,
      thickness: 250,
      origin: [0, 0, 0],
      axisX: X_AXIS,
      axisZ: UP,
      materialName: 'Concrete',
    })
  );
  const space = addSpace(doc, 'Office 101');
  unwrap(doc.placeIn(wall, storey));
  unwrap(doc.placeIn(space, storey));
  return { storey, wall, space };
}

interface RelLine {
  readonly GlobalId: { value: string };
  readonly RelatingObject?: { value: number };
  readonly RelatedObjects?: { value: number }[];
  readonly RelatingStructure?: { value: number };
  readonly RelatedElements?: { value: number }[];
}

it('writes a space in a storey as IfcRelAggregates, not spatial containment (SPS007)', async () => {
  using doc = new BimDocument();
  const { storey, wall, space } = storeyWithWallAndSpace(doc);
  using reader = unwrap(await SpfReader.create(unwrap(await toIfc(doc, META))));
  const entity = (ref: RecordRef) => {
    const id = reader.expressIdFromGuid(unwrap(doc.record(ref)).guid);
    if (id === undefined) throw Error('Missing IFC product');
    return id;
  };
  const lines = (type: number) =>
    reader.getLinesOfType(type).flatMap((id) => reader.getLine<RelLine>(id) ?? []);

  const containment = lines(IFCRELCONTAINEDINSPATIALSTRUCTURE);
  const contained = containment.flatMap((rel) => rel.RelatedElements?.map((r) => r.value) ?? []);
  expect(contained).toContain(entity(wall));
  expect(contained).not.toContain(entity(space));

  const spaceParents = lines(IFCRELAGGREGATES).filter((rel) =>
    rel.RelatedObjects?.some((r) => r.value === entity(space))
  );
  expect(spaceParents.map((rel) => rel.RelatingObject?.value)).toEqual([entity(storey)]);
  const wallHome = containment.find((rel) =>
    rel.RelatedElements?.some((r) => r.value === entity(wall))
  );
  expect(spaceParents[0]?.GlobalId.value).not.toBe(wallHome?.GlobalId.value);
});

it('reads the storey of an aggregated space back on import', async () => {
  using doc = new BimDocument();
  const { storey, wall, space } = storeyWithWallAndSpace(doc);
  const imported = unwrap(await fromIfc(unwrap(await toIfc(doc, META)), { skipGeometry: true }));
  try {
    const byGuid = (ref: RecordRef) =>
      imported.elements.find((el) => el.guid === unwrap(doc.record(ref)).guid);
    const storeyNode = imported.spatialTree?.children[0]?.children[0]?.children[0];
    expect(storeyNode?.guid).toBe(unwrap(doc.record(storey)).guid);
    expect(byGuid(space)?.category).toBe('SPACE');
    expect(byGuid(space)?.spatialStructureExpressId).toBe(storeyNode?.expressId);
    expect(byGuid(wall)?.spatialStructureExpressId).toBe(storeyNode?.expressId);
    expect(storeyNode?.containedElements).toEqual(
      expect.arrayContaining([byGuid(wall)?.expressId, byGuid(space)?.expressId])
    );
  } finally {
    disposeImportedModel(imported);
  }
});

it('rejects a space with both a spatial container and a decomposition parent', () => {
  using doc = new BimDocument();
  const { storey, space } = storeyWithWallAndSpace(doc);
  const parent = addSpace(doc, 'Suite');
  unwrap(doc.placeIn(parent, storey));
  expect(doc.aggregate(parent, space)).toMatchObject({
    ok: false,
    error: { code: 'MULTIPLE_DECOMPOSITION_PARENTS' },
  });

  const part = addSpace(doc, 'Alcove');
  unwrap(doc.aggregate(parent, part));
  expect(doc.placeIn(part, storey)).toMatchObject({
    ok: false,
    error: { code: 'MULTIPLE_DECOMPOSITION_PARENTS' },
  });
});

it('rejects spaces that would aggregate each other on export', () => {
  using doc = new BimDocument();
  storeyWithWallAndSpace(doc);
  const a = addSpace(doc, 'A');
  const b = addSpace(doc, 'B');
  unwrap(doc.aggregate(a, b));
  expect(doc.placeIn(a, b)).toMatchObject({
    ok: false,
    error: { code: 'DECOMPOSITION_CYCLE' },
  });
});
