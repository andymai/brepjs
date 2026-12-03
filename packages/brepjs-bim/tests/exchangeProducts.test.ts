import { box, translate, unwrap } from 'brepjs';
import { beforeAll, expect, it } from 'vitest';
import { addDeliveryStorey } from './helpers/deliveryStorey.js';
import { initKernel } from '../../../tests/setup.js';
import { authoring } from '../src/authoring.js';
import { BimDocument } from '../src/index.js';
import { fromIfc, disposeImportedModel, toIfc } from '../src/ifc.js';

beforeAll(() => initKernel(), 30000);

const meta = {
  applicationName: 'Product exchange',
  applicationVersion: '1',
  ifcSchema: 'IFC4X3',
} as const;
const placement = {
  kind: 'LOCAL_FRAME',
  frame: { origin: [1000, 2000, 3000], axisX: [0, 1, 0], axisZ: [0, 0, 1] },
} as const;
for (const facility of ['Building', 'Bridge'] as const) {
  for (const [category, role] of [
    ['SIGN', 'MARKER'],
    ['MEMBER', 'BRACE'],
  ] as const) {
    it.each([1, 2])(
      `${facility} preserves ${category} with %i local items, its role, type, material, style and World shape`,
      async (count) => {
        using doc = new BimDocument();
        const project = unwrap(doc.init({ name: 'Matrix' }));
        const builder = authoring(doc);
        const site = unwrap(builder.addSite({ name: 'Site' }));
        const container =
          facility === 'Bridge'
            ? unwrap(builder.addBridge({ name: facility }))
            : unwrap(builder.addBuilding({ name: facility }));
        unwrap(doc.aggregate(project, site));
        unwrap(doc.aggregate(site, container));
        const first = box(10, 20, 30);
        const ref = unwrap(
          doc.addAuthoredBody({
            category,
            stableKey: 'probe',
            placement,
            solids: count === 1 ? [first] : [first, translate(first, [30, 0, 0])],
            metadata: {
              name: 'Survey',
              description: 'Inspectable',
              objectType: 'Field equipment',
              tag: 'F-01',
            },
            properties: { Inspection: { Finish: 'painted' } },
          })
        );
        unwrap(doc.placeIn(ref, container));
        const type = unwrap(
          doc.defineType({
            definitionKey: 'probe/type',
            category,
            name: 'Type A',
            role,
            properties: { Inspection: { Finish: 'plain' } },
            classifications: [
              {
                system: 'Inventory',
                edition: '1',
                code: 'A',
                location: 'https://example.org/system',
                referenceLocation: 'https://example.org/ref',
                parent: { code: 'Top' },
              },
            ],
          })
        );
        unwrap(doc.assignType(ref, type.definitionKey));
        unwrap(doc.addMaterial({ materialName: 'Aluminium' }, [ref]));
        unwrap(doc.setSurfaceStyle(ref, { name: 'Blue', r: 0, g: 0, b: 1 }));
        const bytes = unwrap(await toIfc(doc, meta));
        const read = unwrap(await fromIfc(bytes));
        try {
          const occurrence = read.elements.find((x) => x.guid === unwrap(doc.record(ref)).guid);
          expect(occurrence).toMatchObject({
            category,
            predefinedType: role,
            name: 'Survey',
            description: 'Inspectable',
            objectType: 'Field equipment',
            tag: 'F-01',
            material: { name: 'Aluminium' },
          });
          if (!occurrence) throw new Error('Product missing');
          expect(occurrence.geometry.items).toHaveLength(count);
          expect(occurrence.geometry.completeness).toBe('COMPLETE');
          const world = unwrap(doc.bounds(ref, 'WORLD')).bounds;
          expect(occurrence.geometry.bounds).toBeTruthy();
          for (const key of ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'] as const)
            expect(occurrence.geometry.bounds?.[key]).toBeCloseTo(world[key], 4);
          expect(occurrence.geometry.volumeMm3).toBeCloseTo(count * 6000, 3);
          const definition =
            occurrence.typeExpressId === undefined
              ? undefined
              : read.types.get(occurrence.typeExpressId);
          expect(definition).toMatchObject({ guid: type.guid, predefinedType: role });
          expect(occurrence.psets.find((p) => p.name === 'Inspection')?.properties).toEqual({
            Finish: 'painted',
          });
          expect(definition?.psets.find((p) => p.name === 'Inspection')?.properties).toEqual({
            Finish: 'plain',
          });
          expect(definition?.classifications[0]).toMatchObject({
            system: { name: 'Inventory', edition: '1', location: 'https://example.org/system' },
            references: [{ code: 'A', location: 'https://example.org/ref' }, { code: 'Top' }],
          });
          expect(read.styles.map((style) => style.itemExpressId).sort()).toEqual(
            occurrence.geometry.items.map((item) => item.expressId).sort()
          );
        } finally {
          disposeImportedModel(read);
        }
      }
    );
  }
}

it.each(['IFC4', 'IFC4X3'] as const)(
  '%s delivers assigned Door, Window and Space types with their schema-specific attributes',
  async (ifcSchema) => {
    using doc = new BimDocument();
    const project = unwrap(doc.init({ name: 'Typed products' }));
    const build = authoring(doc);
    const site = unwrap(build.addSite({ name: 'Site' }));
    const building = unwrap(build.addBuilding({ name: 'Building' }));
    const storey = unwrap(build.addStorey({ name: 'Storey', elevation: 0 }));
    unwrap(doc.aggregate(project, site));
    unwrap(doc.aggregate(site, building));
    unwrap(doc.aggregate(building, storey));

    const products = [
      // Door operation and Window partitioning are required enums. Each is followed
      // by ParameterTakesPrecedence and the optional user-defined label.
      ['DOOR', 'DOOR', '.DOOR.,.NOTDEFINED.,.F.,$);'],
      ['WINDOW', 'WINDOW', '.WINDOW.,.NOTDEFINED.,.F.,$);'],
      // IfcSpaceType has an optional LongName after PredefinedType.
      ['SPACE', 'INTERNAL', '.INTERNAL.,$);'],
    ] as const;
    const expected = products.map(([category, role, tail]) => {
      const ref = unwrap(doc.addAuthoredBody({ category, placement, solids: [box(1, 2, 3)] }));
      unwrap(doc.placeIn(ref, storey));
      const type = unwrap(
        doc.defineType({ category, definitionKey: category, name: category, role })
      );
      unwrap(doc.assignType(ref, type.definitionKey));
      return { category, role, tail, type, guid: unwrap(doc.record(ref)).guid };
    });

    const bytes = unwrap(await toIfc(doc, { ...meta, ifcSchema }));
    const lines = new TextDecoder().decode(bytes).split(/\r?\n/);
    const read = unwrap(await fromIfc(bytes, { skipGeometry: true }));
    try {
      expect(read.schemaRelease).toBe(ifcSchema === 'IFC4' ? 'IFC4' : 'IFC4X3_ADD2');
      for (const { category, role, tail, type, guid } of expected) {
        const ifcClass = `IFC${category}TYPE`;
        const line = lines.find((line) => line.includes(`=${ifcClass}('${type.guid}',`));
        expect(line?.slice(-tail.length)).toBe(tail);
        const element = read.elements.find((element) => element.guid === guid);
        expect(read.types.get(element?.typeExpressId ?? -1)).toMatchObject({
          guid: type.guid,
          name: type.name,
          ifcClass,
          predefinedType: role,
        });
      }
    } finally {
      disposeImportedModel(read);
    }
  }
);

it('rejects an invalid enum even when the runtime accepts arbitrary STEP enumeration tokens', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Invalid' }));
  unwrap(
    doc.addAuthoredBody({ category: 'SIGN', role: 'BRACE', placement, solids: [box(1, 2, 3)] })
  );
  expect(await toIfc(doc, meta)).toMatchObject({
    ok: false,
    error: { code: 'IFC_UNSUPPORTED_ROLE' },
  });
});

const statusWall = (status: string) => ({
  length: 4000,
  height: 3000,
  thickness: 200,
  origin: [0, 0, 0] as [number, number, number],
  axisX: [1, 0, 0] as [number, number, number],
  axisZ: [0, 0, 1] as [number, number, number],
  materialName: 'Concrete',
  status,
});

it('writes a Status that differs only in letter case as its enumeration label', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Status' }));
  addDeliveryStorey(doc, unwrap(authoring(doc).addWall(statusWall('Existing'))));
  const step = new TextDecoder().decode(unwrap(await toIfc(doc, meta)));
  expect(step).toMatch(/IFCPROPERTYENUMERATEDVALUE\('Status',\$,\(IFCLABEL\('EXISTING'\)\)/);
});

it('names the record whose Status is outside the Pset enumeration', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Status' }));
  const wall = unwrap(authoring(doc).addWall(statusWall('Planned')));
  addDeliveryStorey(doc, wall);
  expect(await toIfc(doc, meta)).toMatchObject({
    ok: false,
    error: {
      code: 'IFC_INVALID_PROPERTY_VALUE',
      metadata: { record: wall, property: 'Status', value: 'Planned' },
    },
  });
});

it('rejects an unassigned Sign type in IFC4', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Invalid' }));
  unwrap(doc.defineType({ category: 'SIGN', definitionKey: 'marker', name: 'Marker' }));
  expect(await toIfc(doc, { ...meta, ifcSchema: 'IFC4' })).toMatchObject({
    ok: false,
    error: { code: 'IFC_UNSUPPORTED_TYPE' },
  });
});

it('rejects an unlabeled USERDEFINED spatial role before producing bytes', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Bridge' }));
  unwrap(authoring(doc).addBridge({ name: 'B', predefinedType: 'USERDEFINED' }));
  expect(await toIfc(doc, meta)).toMatchObject({
    ok: false,
    error: { code: 'IFC_ROLE_LABEL_REQUIRED' },
  });
});

it('rejects overlapping standard and authored property sets at the same scope', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Wall' }));
  const build = authoring(doc);
  const ref = unwrap(
    build.addWall({
      length: 600,
      height: 320,
      thickness: 100,
      axisX: [0, 1, 0],
      axisZ: [0, 0, 1],
      origin: [0, 0, 0],
      materialName: 'Concrete',
      isExternal: true,
    })
  );
  unwrap(doc.placeIn(ref, unwrap(build.addStorey({ name: 'Level', elevation: 0 }))));
  unwrap(doc.setOccurrence(ref, { properties: { Pset_WallCommon: { IsExternal: false } } }));
  const result = await toIfc(doc, meta);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('Unexpected successful artifact');
  expect(result.error.cause).toBeInstanceOf(Error);
  expect(String(result.error.cause)).toContain('two property sets named Pset_WallCommon');
});

it('preserves custom property scalar types when names also occur in standard templates', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Custom properties' }));
  const typeValues = {
    IsExternal: 'Unknown',
    ThermalTransmittance: 'Unmeasured',
    FireRating: true,
  };
  const occurrenceValues = { IsExternal: 2, ThermalTransmittance: false, FireRating: 45 };
  const type = unwrap(
    doc.defineType({
      definitionKey: 'member',
      category: 'MEMBER',
      name: 'Member',
      properties: { Survey: typeValues },
    })
  );
  const member = unwrap(
    doc.addAuthoredBody({
      category: 'MEMBER',
      definitionKey: type.definitionKey,
      solids: [box(2, 3, 4)],
      placement,
      properties: { Survey: occurrenceValues },
    })
  );
  addDeliveryStorey(doc, member);
  const imported = unwrap(await fromIfc(unwrap(await toIfc(doc, meta)), { skipGeometry: true }));
  try {
    const occurrence = imported.elements.find((el) => el.guid === unwrap(doc.record(member)).guid);
    expect(occurrence?.psets.find((set) => set.name === 'Survey')?.properties).toEqual(
      occurrenceValues
    );
    const definition = [...imported.types.values()].find((t) => t.guid === type.guid);
    expect(definition?.psets.find((set) => set.name === 'Survey')?.properties).toEqual(typeValues);
  } finally {
    disposeImportedModel(imported);
  }
});

it('rejects authored properties incompatible with a known standard template', async () => {
  using doc = new BimDocument();
  unwrap(doc.init({ name: 'Invalid standard property' }));
  unwrap(
    doc.defineType({
      definitionKey: 'wall',
      category: 'WALL',
      name: 'Wall',
      properties: { Pset_WallCommon: { ThermalTransmittance: 'Unmeasured' } },
    })
  );
  const result = await toIfc(doc, meta);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('Expected the incompatible standard measure to block export');
  expect(String(result.error.cause)).toContain('ThermalTransmittance');
});
