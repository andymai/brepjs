import { unwrap } from 'brepjs';
import * as W from 'web-ifc';
import { beforeAll, expect, it } from 'vitest';
import { currentKernel, initKernel } from '../../../tests/setup.js';
import { fromIfc, disposeImportedModel, effectiveImportedProperty } from '../src/index.js';
import { bodyFixture } from './helpers/importedBodyFixture.js';
import { nativeShapeCount } from './helpers/nativeArena.js';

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

const MILLIMETRE_PROJECT = [
  '#1=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);',
  '#2=IFCUNITASSIGNMENT((#1));',
  `#3=IFCPROJECT('${guid(3)}',$,'Project',$,$,$,$,$,#2);`,
];

it('imports a file with more semantic diagnostics than one call can take as arguments', async () => {
  const count = 200_000;
  const source = file([
    ...MILLIMETRE_PROJECT,
    ...Array.from({ length: count }, (_, i) => `#${i + 10}=IFCSTYLEDITEM($,(),$);`),
  ]);
  const model = unwrap(await fromIfc(source, { skipGeometry: true }));
  try {
    expect(model.diagnostics.issues.filter((d) => d.code === 'UNRESOLVED_STYLE')).toHaveLength(
      count
    );
  } finally {
    disposeImportedModel(model);
  }
});

it('reads a surface colour through an IFC2X3 presentation style assignment', async () => {
  const source = file(
    [
      ...MILLIMETRE_PROJECT,
      '#10=IFCCOLOURRGB($,1.,0.4,0.);',
      '#11=IFCSURFACESTYLERENDERING(#10,0.1,$,$,$,$,$,$,.NOTDEFINED.);',
      "#12=IFCSURFACESTYLE('Safety orange',.BOTH.,(#11));",
      '#13=IFCCURVESTYLE($,$,$,$);',
      '#14=IFCPRESENTATIONSTYLEASSIGNMENT((#12));',
      '#15=IFCPRESENTATIONSTYLEASSIGNMENT((#13));',
      '#16=IFCCARTESIANPOINT((0.,0.,0.));',
      '#17=IFCSTYLEDITEM(#16,(#14),$);',
      '#18=IFCSTYLEDITEM(#16,(#15),$);',
    ],
    'IFC2X3'
  );
  const model = unwrap(await fromIfc(source, { skipGeometry: true }));
  try {
    expect(model.styles.map((style) => style.styleExpressIds)).toEqual([[14], [15]]);
    expect(model.styles[0]?.surfaces).toEqual([
      expect.objectContaining({ expressId: 12, name: 'Safety orange', r: 1, g: 0.4, b: 0 }),
    ]);
    expect(model.styles[1]?.surfaces).toEqual([]);
    expect(model.diagnostics.issues.filter((d) => d.code.endsWith('_STYLE'))).toEqual([]);
  } finally {
    disposeImportedModel(model);
  }
});

function cubeFaces(): string[] {
  const corners = [
    [0, 0, 0],
    [1000, 0, 0],
    [1000, 1000, 0],
    [0, 1000, 0],
    [0, 0, 1000],
    [1000, 0, 1000],
    [1000, 1000, 1000],
    [0, 1000, 1000],
  ];
  const loops = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ];
  return [
    ...corners.map(
      (c, i) => `#${100 + i}=IFCCARTESIANPOINT((${c.map((v) => `${v}.`).join(',')}));`
    ),
    ...loops.flatMap((loop, i) => [
      `#${110 + i}=IFCPOLYLOOP((${loop.map((k) => '#' + (100 + k)).join(',')}));`,
      `#${120 + i}=IFCFACEOUTERBOUND(#${110 + i},.T.);`,
      `#${130 + i}=IFCFACE((#${120 + i}));`,
    ]),
  ];
}

function surfaceModelProxy(faceSets: readonly number[][]): Uint8Array {
  return file([
    ...MILLIMETRE_PROJECT,
    '#10=IFCCARTESIANPOINT((0.,0.,0.));',
    '#11=IFCAXIS2PLACEMENT3D(#10,$,$);',
    '#12=IFCLOCALPLACEMENT($,#11);',
    "#13=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#11,$);",
    ...cubeFaces(),
    ...faceSets.map(
      (faces, i) =>
        `#${140 + i}=IFCCONNECTEDFACESET((${faces.map((f) => '#' + (130 + f)).join(',')}));`
    ),
    `#150=IFCFACEBASEDSURFACEMODEL((${faceSets.map((_, i) => '#' + (140 + i)).join(',')}));`,
    "#151=IFCSHAPEREPRESENTATION(#13,'Body','SurfaceModel',(#150));",
    '#152=IFCPRODUCTDEFINITIONSHAPE($,$,(#151));',
    `#153=IFCBUILDINGELEMENTPROXY('${guid(153)}',$,'Proxy',$,$,#12,#152,$,$);`,
  ]);
}

it.each([
  ['one connected face set', [[0, 1, 2, 3, 4, 5]]],
  [
    'two connected face sets',
    [
      [0, 1, 2],
      [3, 4, 5],
    ],
  ],
])('reconstructs a closed surface model of %s as one solid', async (_label, faceSets) => {
  const model = unwrap(await fromIfc(surfaceModelProxy(faceSets)));
  try {
    const geometry = model.elements[0]?.geometry;
    expect([geometry?.completeness, geometry?.fidelity]).toEqual([
      'COMPLETE',
      'TESSELLATED_MANIFOLD',
    ]);
    expect((geometry?.volumeMm3 ?? 0) / 1e9).toBeCloseTo(1, 3);
  } finally {
    disposeImportedModel(model);
  }
});

it.runIf(currentKernel === 'occt-wasm')(
  'releases every kernel shape when an open surface model stays a mesh',
  async () => {
    const source = surfaceModelProxy([[0, 1, 2, 3, 4]]);
    const before = nativeShapeCount();
    for (let cycle = 0; cycle < 3; cycle++) {
      const model = unwrap(await fromIfc(source));
      try {
        expect(model.elements[0]?.geometry.fidelity).toBe('TESSELLATED_LOSSY');
      } finally {
        disposeImportedModel(model);
      }
    }
    expect(nativeShapeCount()).toBe(before);
  }
);

it('subtracts a Body opening from a triangulated host', async () => {
  const corners = [
    [0, 0, 0],
    [4000, 0, 0],
    [4000, 200, 0],
    [0, 200, 0],
    [0, 0, 3000],
    [4000, 0, 3000],
    [4000, 200, 3000],
    [0, 200, 3000],
  ];
  const triangles = [
    [1, 3, 2],
    [1, 4, 3],
    [5, 6, 7],
    [5, 7, 8],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 4, 8],
    [3, 8, 7],
    [4, 1, 5],
    [4, 5, 8],
  ];
  const tuple = (values: readonly (number | string)[]) => `(${values.join(',')})`;
  const model = unwrap(
    await fromIfc(
      file([
        ...MILLIMETRE_PROJECT,
        '#10=IFCCARTESIANPOINT((0.,0.,0.));',
        '#11=IFCAXIS2PLACEMENT3D(#10,$,$);',
        '#12=IFCLOCALPLACEMENT($,#11);',
        "#13=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#11,$);",
        `#20=IFCCARTESIANPOINTLIST3D((${corners.map((c) => tuple(c.map((v) => `${v}.`))).join(',')}));`,
        `#21=IFCTRIANGULATEDFACESET(#20,$,.T.,(${triangles.map(tuple).join(',')}),$);`,
        "#22=IFCSHAPEREPRESENTATION(#13,'Body','Tessellation',(#21));",
        '#23=IFCPRODUCTDEFINITIONSHAPE($,$,(#22));',
        `#24=IFCWALL('${guid(24)}',$,'Wall',$,$,#12,#23,$,.STANDARD.);`,
        '#30=IFCCARTESIANPOINT((1500.,100.,500.));',
        '#31=IFCAXIS2PLACEMENT3D(#30,$,$);',
        '#32=IFCLOCALPLACEMENT(#12,#31);',
        '#33=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,1000.,400.);',
        '#34=IFCDIRECTION((0.,0.,1.));',
        '#35=IFCEXTRUDEDAREASOLID(#33,#11,#34,2000.);',
        "#36=IFCSHAPEREPRESENTATION(#13,'Body','SweptSolid',(#35));",
        '#37=IFCPRODUCTDEFINITIONSHAPE($,$,(#36));',
        `#38=IFCOPENINGELEMENT('${guid(38)}',$,'Opening',$,$,#32,#37,$,.OPENING.);`,
        `#39=IFCRELVOIDSELEMENT('${guid(39)}',$,$,$,#24,#38);`,
      ])
    )
  );
  try {
    const geometry = model.elements.find((element) => element.ifcClass === 'IFCWALL')?.geometry;
    expect([geometry?.completeness, geometry?.fidelity]).toEqual([
      'COMPLETE',
      'TESSELLATED_MANIFOLD',
    ]);
    expect((geometry?.volumeMm3 ?? 0) / 1e9).toBeCloseTo(2.4 - 0.4, 3);
  } finally {
    disposeImportedModel(model);
  }
});

it('keeps the first of several enumerated values and reports the others', async () => {
  const model = unwrap(
    await fromIfc(
      file([
        ...MILLIMETRE_PROJECT,
        `#24=IFCWALL('${guid(24)}',$,'Wall',$,$,$,$,$,.STANDARD.);`,
        "#50=IFCPROPERTYENUMERATION('PEnum_ElementStatus',(IFCLABEL('NEW'),IFCLABEL('EXISTING'),IFCLABEL('DEMOLISH')),$);",
        "#51=IFCPROPERTYENUMERATEDVALUE('Status',$,(IFCLABEL('NEW'),IFCLABEL('EXISTING'),$),#50);",
        `#52=IFCPROPERTYSET('${guid(52)}',$,'Pset_WallCommon',$,(#51));`,
        `#53=IFCRELDEFINESBYPROPERTIES('${guid(53)}',$,$,$,(#24),#52);`,
      ]),
      { skipGeometry: true }
    )
  );
  try {
    expect(model.elements[0]?.psets[0]?.properties).toEqual({ Status: 'NEW' });
    expect(model.diagnostics.issues).toContainEqual(
      expect.objectContaining({
        severity: 'warning',
        code: 'PARTIAL_PROPERTY_VALUE',
        entity: 51,
        message: 'Kept the first of 3 enumerated values',
        context: { psetId: 52, kept: 'NEW', omitted: ['EXISTING', null] },
      })
    );
    expect(model.diagnostics.issues.map((d) => d.code)).not.toContain('UNSUPPORTED_PROPERTY');
  } finally {
    disposeImportedModel(model);
  }
});

it('keeps a spatial node whose placement chain is too deep to compose', async () => {
  const depth = 20_000;
  const source = file([
    ...MILLIMETRE_PROJECT,
    '#10=IFCCARTESIANPOINT((0.,0.,0.));',
    '#11=IFCAXIS2PLACEMENT3D(#10,$,$);',
    '#100=IFCLOCALPLACEMENT($,#11);',
    ...Array.from({ length: depth }, (_, i) => `#${101 + i}=IFCLOCALPLACEMENT(#${100 + i},#11);`),
    `#90000=IFCBUILDINGSTOREY('${guid(4)}',$,'Deep',$,$,#${100 + depth},$,$,.ELEMENT.,0.);`,
    `#90001=IFCRELAGGREGATES('${guid(5)}',$,$,$,#3,(#90000));`,
  ]);
  const model = unwrap(await fromIfc(source, { skipGeometry: true }));
  try {
    expect(model.spatialTree?.children.map((node) => node.name)).toEqual(['Deep']);
    expect(model.diagnostics.issues.map((d) => d.code)).toContain('UNRESOLVED_PLACEMENT');
  } finally {
    disposeImportedModel(model);
  }
});
