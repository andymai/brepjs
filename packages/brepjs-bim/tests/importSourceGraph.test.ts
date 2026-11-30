import { unwrap } from 'brepjs';
import * as W from 'web-ifc';
import { beforeAll, expect, it } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { fromIfc, disposeImportedModel, effectiveImportedProperty } from '../src/index.js';
import { bodyFixture } from './helpers/importedBodyFixture.js';

beforeAll(() => initKernel(), 30000);

function guid(n: number) {
  return '0' + n.toString().padStart(21, '0');
}
function file(lines: string[], schema = 'IFC4X3_ADD2') {
  return new TextEncoder().encode(
    [
      'ISO-10303-21;',
      'HEADER;',
      "FILE_DESCRIPTION(('test'),'2;1');",
      "FILE_NAME('test','2026-10-01T00:00:00',('Tester'),('Tester'),'Reader','Reader','');",
      `FILE_SCHEMA(('${schema}'));`,
      'ENDSEC;',
      'DATA;',
      ...lines,
      'ENDSEC;',
      'END-ISO-10303-21;',
    ].join('\n')
  );
}

it('retains Road, Railway and their parts in the source spatial tree', async () => {
  const decomposition: readonly [number, number[]][] = [
    [1, [2, 4]],
    [2, [3]],
    [4, [5]],
  ];
  const source = [
    `#1=IFCPROJECT('${guid(1)}',$,'Project',$,$,$,$,$,$);`,
    ...['ROAD', 'ROADPART', 'RAILWAY', 'RAILWAYPART'].map(
      (category, index) =>
        `#${index + 2}=IFC${category}('${guid(index + 2)}',$,'${category}',$,$,$,$,$,.ELEMENT.,${category.endsWith('PART') ? '.REGION.,' : ''}.NOTDEFINED.);`
    ),
    ...decomposition.map(
      ([parent, children], index) =>
        `#${index + 6}=IFCRELAGGREGATES('${guid(index + 6)}',$,$,$,#${parent},(${children.map((i) => '#' + i).join(',')}));`
    ),
  ];
  const model = unwrap(await fromIfc(file(source), { skipGeometry: true }));
  expect(model.schemaRelease).toBe('IFC4X3_ADD2');
  expect(
    model.spatialTree?.children.map((node) => [node.category, node.children[0]?.category])
  ).toEqual([
    ['ROAD', 'ROAD_PART'],
    ['RAILWAY', 'RAILWAY_PART'],
  ]);
});

it('preserves the class, identity and endpoints of a foreign IfcRelCoversBldgElements', async () => {
  const bytes = file(
    [
      `#1=IFCSLAB('${guid(1)}',$,'Host',$,$,$,$,$,.FLOOR.);`,
      `#2=IFCCOVERING('${guid(2)}',$,'Finish',$,$,$,$,$,.FLOORING.);`,
      `#3=IFCRELCOVERSBLDGELEMENTS('${guid(3)}',$,$,$,#1,(#2));`,
    ],
    'IFC4'
  );
  const model = unwrap(await fromIfc(bytes, { skipGeometry: true }));
  try {
    expect(model.relationships).toContainEqual(
      expect.objectContaining({
        ifcClass: 'IFCRELCOVERSBLDGELEMENTS',
        guid: guid(3),
        relating: 1,
        related: [2],
      })
    );
  } finally {
    disposeImportedModel(model);
  }
});

it('keeps an unsupported occurrence, source identities, memberships, scoped values and every classification when a sibling item fails', async () => {
  const bytes = await bodyFixture({ extrudedCubes: 1, unsupportedItems: 1 });
  const source = new TextDecoder().decode(bytes);
  const wall = /^#(\d+)=IFCWALL\(/m.exec(source)?.[1];
  if (!wall) throw new Error('Missing Wall fixture');
  const records = [
    `#800=IFCWALLTYPE('${guid(800)}',$,'Wall T',$,$,(#801),$,$,$,.SHEAR.);`,
    `#801=IFCPROPERTYSET('${guid(801)}',$,'P',$,(#802,#803));`,
    "#802=IFCPROPERTYSINGLEVALUE('Finish',$,IFCLABEL('T'),$);",
    "#803=IFCPROPERTYSINGLEVALUE('Width',$,IFCLENGTHMEASURE(0.25),#817);",
    `#804=IFCRELDEFINESBYTYPE('${guid(804)}',$,$,$,(#${wall}),#800);`,
    `#805=IFCPROPERTYSET('${guid(805)}',$,'P',$,(#806));`,
    "#806=IFCPROPERTYSINGLEVALUE('Finish',$,IFCLABEL('F'),$);",
    `#807=IFCRELDEFINESBYPROPERTIES('${guid(807)}',$,$,$,(#${wall}),#805);`,
    "#808=IFCCLASSIFICATION($,'2020',$,'System',$,'urn:system:2020',$);",
    "#809=IFCCLASSIFICATIONREFERENCE('urn:ref:parent','Parent',$,#808,$,$);",
    "#810=IFCCLASSIFICATIONREFERENCE('urn:ref:A','A',$,#809,$,$);",
    `#811=IFCRELASSOCIATESCLASSIFICATION('${guid(811)}',$,$,$,(#800,#${wall}),#810);`,
    "#812=IFCCLASSIFICATION($,'2024',$,'System',$,'urn:system:2024',$);",
    "#813=IFCCLASSIFICATIONREFERENCE($,'A',$,#812,$,$);",
    `#814=IFCRELASSOCIATESCLASSIFICATION('${guid(814)}',$,$,$,(#${wall}),#813);`,
    `#815=IFCFURNITURE('${guid(815)}',$,'Untouched',$,$,$,$,$,.CHAIR.);`,
    '#817=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);',
    `#816=IFCRELNESTS('${guid(816)}',$,$,$,#815,(#${wall}));`,
  ];
  const text = source.replace('ENDSEC;\nEND-ISO', records.join('\n') + '\nENDSEC;\nEND-ISO');
  const model = unwrap(await fromIfc(new TextEncoder().encode(text)));
  try {
    const element = model.byExpressId.get(Number(wall));
    if (!element) throw new Error('Missing source Wall');
    expect(model.byExpressId.get(815)).toMatchObject({
      category: 'UNSUPPORTED',
      ifcClass: 'IFCFURNITURE',
      guid: guid(815),
      geometry: { completeness: 'ABSENT' },
    });
    expect(model.semantics.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNSUPPORTED_ELEMENT_CLASS', entity: 815 })
    );
    expect(model.relationships).toContainEqual(
      expect.objectContaining({ ifcClass: 'IFCRELNESTS', relating: 815, related: [Number(wall)] })
    );
    expect(element.geometry).toMatchObject({
      coordinateSpace: 'WORLD',
      completeness: 'PARTIAL',
      volumeMm3: null,
      bounds: null,
      items: [
        { kind: 'SOLID' },
        { kind: 'FAILED', diagnostics: [{ code: 'UNSUPPORTED_REPRESENTATION_ITEM' }] },
      ],
    });
    expect(element.placement?.worldMatrix?.slice(12, 15)).toEqual([1000, 2000, 3000]);
    expect(element.typeExpressId).toBe(800);
    const definition = model.types.get(800);
    expect(definition).toMatchObject({
      guid: guid(800),
      ifcClass: 'IFCWALLTYPE',
      name: 'Wall T',
      psets: [{ properties: { Finish: 'T', Width: 0.25 } }],
      classifications: [{ expressId: 811 }],
    });
    expect(effectiveImportedProperty(model, element, 'P', 'Finish')).toEqual({
      value: 'F',
      scope: 'OCCURRENCE',
      sourceExpressId: Number(wall),
      measureType: W.IFCLABEL,
    });
    expect(effectiveImportedProperty(model, element, 'P', 'Width')).toEqual({
      value: 0.25,
      scope: 'TYPE',
      sourceExpressId: 800,
      measureType: W.IFCLENGTHMEASURE,
      unit: {
        expressId: 817,
        ifcClass: 'IFCSIUNIT',
        name: 'METRE',
        unitType: 'LENGTHUNIT',
        prefix: 'MILLI',
      },
    });
    expect(element.classifications).toMatchObject([
      {
        expressId: 811,
        system: { edition: '2020', location: 'urn:system:2020' },
        references: [{ code: 'A', location: 'urn:ref:A' }, { code: 'Parent' }],
      },
      { expressId: 814, system: { edition: '2024' }, references: [{ code: 'A' }] },
    ]);
  } finally {
    disposeImportedModel(model);
  }
});

it.each(['IFCGRIDPLACEMENT($,$)', 'IFCLINEARPLACEMENT($,$,$)'])(
  'keeps unresolved %s placement identifiable during metadata-only import',
  async (raw) => {
    const model = unwrap(
      await fromIfc(file([`#1=IFCWALL('${guid(1)}',$,'Unresolved',$,$,#2,$,$,$);`, `#2=${raw};`]), {
        skipGeometry: true,
      })
    );
    expect(model.elements[0]?.placement).toMatchObject({
      expressId: 2,
      ifcClass: raw.split('(')[0],
      worldMatrix: null,
    });
    expect(model.semantics.completeness).toBe('PARTIAL');
    expect(model.semantics.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNRESOLVED_PLACEMENT', entity: 2 })
    );
  }
);

it('preserves representation and item order across two Body representations and validates indirect mesh indices', async () => {
  const model = unwrap(
    await fromIfc(
      file([
        `#1=IFCWALL('${guid(1)}',$,'Panel',$,$,$,#2,$,$);`,
        '#2=IFCPRODUCTDEFINITIONSHAPE($,$,(#3,#4));',
        "#3=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#5));",
        "#4=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#6));",
        '#5=IFCTRIANGULATEDFACESET(#7,$,.F.,((1,2,3)),(2,3,4));',
        '#6=IFCTRIANGULATEDFACESET(#7,$,.F.,((1,2,6)),$);',
        '#7=IFCCARTESIANPOINTLIST3D(((9.,9.,9.),(0.,0.,0.),(0.,1.,0.),(1.,0.,0.)),$);',
      ])
    )
  );
  try {
    const geometry = model.byExpressId.get(1)?.geometry;
    expect(geometry).toMatchObject({
      fidelity: 'TESSELLATED_LOSSY',
      completeness: 'NONE',
      bounds: null,
      volumeMm3: null,
      items: [
        { expressId: 5, representationExpressId: 3, kind: 'MESH' },
        { expressId: 6, representationExpressId: 4, kind: 'FAILED' },
      ],
    });
    const mesh = geometry?.items[0];
    if (mesh?.kind !== 'MESH') throw new Error('Expected retained open triangle');
    expect([...mesh.indices]).toEqual([1, 2, 3]);
    expect([...mesh.vertices.slice(3)]).toEqual([0, 0, 0, 0, 1000, 0, 1000, 0, 0]);
    expect(geometry?.items[1]?.diagnostics.length).toBeGreaterThan(0);
  } finally {
    disposeImportedModel(model);
  }
});
