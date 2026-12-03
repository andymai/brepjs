import { csg, measureVolume, unwrap } from 'brepjs';
import {
  el,
  family,
  resolve,
  tTranslate,
  type Element,
  type OccurrenceIntent,
} from 'brepjs-families';
import { beforeAll, expect, it } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { disposeImportedModel, fromIfc, toIfc } from '../src/ifc.js';
import { familiesToBim } from '../src/families.js';

beforeAll(() => initKernel(), 30000);
const storey = family<{ children: readonly Element[]; elevation?: number }>(
  'Deck',
  (p) => el('Group', {}, p.children),
  { archetype: 'storey' }
);
const frame = { origin: [2, 1, 0], axisX: [1, 0, 0], axisZ: [0, 0, 1] } as const;
const member = family<{ intent: OccurrenceIntent }>(
  'Detail',
  () => el('Box', { size: [1, 1, 1] }),
  { semantics: (p) => p.intent }
);

it('projects a cut Roof, its Opening, and ordered bodyless assembly children', async () => {
  const roof = family(
    'Panel',
    () =>
      el('Geometry', {
        node: csg.cutAll(csg.box(10, 6, 1), [csg.translate(csg.box(2, 2, 1), [2, 1, 0])]),
        transform: [tTranslate([7, 0, 0])],
      }),
    {
      semantics: {
        kind: 'occurrence',
        category: 'ROOF',
        placementParent: 'level/module',
        container: 'level',
        opening: { slot: 'hatch', sizeX: 2, sizeY: 2, depth: 1, frame },
      },
    }
  );
  const wrapper = family('Display label', () => roof({ key: 'internal' }));
  const module = family('Module', () => el('Group', { transform: [tTranslate([3, 0, 0])] }), {
    semantics: { kind: 'occurrence', category: 'ELEMENT_ASSEMBLY' },
  });
  using evaluator = new csg.Evaluator();
  const { model, idByKeyPath } = unwrap(
    familiesToBim(
      resolve(
        storey({
          key: 'level',
          children: [
            wrapper({ key: 'roof' }),
            module({ key: 'module' }),
            ...['second', 'first', 'other'].map((key) =>
              member({
                key,
                intent: {
                  kind: 'occurrence',
                  category: 'MEMBER',
                  decomposition: {
                    kind: key === 'other' ? 'aggregate' : 'nest',
                    parent: 'level/module',
                  },
                },
              })
            ),
          ],
        })
      ),
      { project: { name: 'Building' }, bodyEvaluator: evaluator }
    )
  );
  using doc = model;
  const id = (key: string) => {
    const ref = idByKeyPath.get(key);
    if (!ref) throw Error(key);
    return ref;
  };
  expect(doc.getElementAssemblies()[0]).toMatchObject({ representation: 'NONE' });
  expect(doc.getRoofs()).toHaveLength(1);
  expect(unwrap(doc.materialVolume(id('level/roof')))).toBeCloseTo(56);
  expect(doc.getElement(id('level/roof')).placement).toMatchObject({
    relativeTo: id('level/module'),
  });
  const imported = unwrap(
    await fromIfc(unwrap(await toIfc(doc, { applicationName: 'Test', applicationVersion: '1' })))
  );
  try {
    const byKey = (key: string) =>
      imported.elements.find((e) => e.guid === doc.getElement(id(key)).guid);
    const delivered = byKey('level/roof');
    expect(delivered?.geometry.volumeMm3).toBeCloseTo(56);
    expect(delivered?.geometry.bounds?.xMin).toBeCloseTo(7);
    expect(delivered?.spatialStructureExpressId).toBeDefined();
    for (const key of ['level/second', 'level/first']) {
      expect(byKey(key)?.spatialStructureExpressId).toBe(delivered?.spatialStructureExpressId);
    }
    expect(byKey('level/other')?.spatialStructureExpressId).toBeUndefined();
    const opening = imported.elements.filter((e) => e.category === 'OPENING');
    expect(opening).toHaveLength(1);
    expect(opening[0]?.placement?.parentPlacementExpressId).toBe(delivered?.placement?.expressId);
    expect(opening[0]?.placement?.worldMatrix?.slice(12, 15)).toEqual([9, 1, 0]);
    expect(imported.relationships.find((r) => r.ifcClass === 'IFCRELNESTS')?.related).toEqual([
      byKey('level/second')?.expressId,
      byKey('level/first')?.expressId,
    ]);
    expect(imported.relationships).toContainEqual(
      expect.objectContaining({
        ifcClass: 'IFCRELAGGREGATES',
        relating: byKey('level/module')?.expressId,
        related: [byKey('level/other')?.expressId],
      })
    );
  } finally {
    disposeImportedModel(imported);
  }
});

it('lets a nested part name another container and leaves an aggregated part uncontained', () => {
  const assembly = family('Assembly', () => el('Group', {}), {
    semantics: { kind: 'occurrence', category: 'ELEMENT_ASSEMBLY' },
  });
  const children = [
    assembly({ key: 'assembly' }),
    member({
      key: 'moved',
      intent: {
        kind: 'occurrence',
        category: 'MEMBER',
        container: 'root/upper',
        decomposition: { kind: 'nest', parent: 'root/lower/assembly' },
      },
    }),
    member({
      key: 'part',
      intent: {
        kind: 'occurrence',
        category: 'MEMBER',
        decomposition: { kind: 'aggregate', parent: 'root/lower/assembly' },
      },
    }),
  ];
  using evaluator = new csg.Evaluator();
  const { model, idByKeyPath } = unwrap(
    familiesToBim(
      resolve(
        el('Group', { key: 'root' }, [
          storey({ key: 'lower', children }),
          storey({ key: 'upper', children: [] }),
        ])
      ),
      { project: { name: 'Building' }, bodyEvaluator: evaluator }
    )
  );
  using doc = model;
  const id = (path: string) => {
    const ref = idByKeyPath.get(path);
    if (!ref) throw Error(path);
    return ref;
  };
  const containers = (path: string) =>
    doc
      .getAllRelationships()
      .flatMap((edge) =>
        edge.kind === 'CONTAINED_IN' && edge.relatedElements.includes(id(path))
          ? [edge.relatingStructure]
          : []
      );
  expect(containers('root/lower/moved')).toEqual([id('root/upper')]);
  expect(containers('root/lower/part')).toEqual([]);
  for (const [key, kind] of [
    ['moved', 'NESTS'],
    ['part', 'AGGREGATES'],
  ] as const) {
    const ref = id('root/lower/' + key);
    expect(doc.getElement(ref).placement).toMatchObject({ relativeTo: id('root/lower') });
    expect(
      doc
        .getAllRelationships()
        .some(
          (edge) =>
            edge.kind === kind &&
            edge.relatingObject === id('root/lower/assembly') &&
            edge.relatedObjects.includes(ref)
        )
    ).toBe(true);
  }
});

it('rejects an uncontained occurrence and a contained aggregated part', () => {
  const assembly = family('Assembly', () => el('Group', {}), {
    semantics: { kind: 'occurrence', category: 'ELEMENT_ASSEMBLY' },
  });
  using evaluator = new csg.Evaluator();
  const project = (children: readonly Element[]) =>
    familiesToBim(resolve(el('Group', { key: 'root' }, [...children])), {
      project: { name: 'Building' },
      bodyEvaluator: evaluator,
    });
  const level = (children: readonly Element[]) => storey({ key: 'level', children });

  const outside: readonly [string, OccurrenceIntent][] = [
    ['loose', { kind: 'occurrence', category: 'PROXY' }],
    [
      'nested',
      {
        kind: 'occurrence',
        category: 'MEMBER',
        decomposition: { kind: 'nest', parent: 'root/level/assembly' },
      },
    ],
  ];
  for (const [key, intent] of outside) {
    const rejected = project([level([assembly({ key: 'assembly' })]), member({ key, intent })]);
    if (rejected.ok) rejected.value.model[Symbol.dispose]();
    expect(rejected).toMatchObject({
      ok: false,
      error: { code: 'FAMILIES_NO_STOREY', metadata: { keyPath: 'root/' + key } },
    });
  }
  const contained = project([
    level([assembly({ key: 'assembly' })]),
    member({
      key: 'part',
      intent: {
        kind: 'occurrence',
        category: 'MEMBER',
        container: 'root/level',
        decomposition: { kind: 'aggregate', parent: 'root/level/assembly' },
      },
    }),
  ]);
  if (contained.ok) contained.value.model[Symbol.dispose]();
  expect(contained).toMatchObject({
    ok: false,
    error: { code: 'FAMILIES_AGGREGATED_PART_CONTAINED', metadata: { keyPath: 'root/part' } },
  });

  const { model, idByKeyPath } = unwrap(
    project([
      level([assembly({ key: 'assembly' })]),
      member({
        key: 'part',
        intent: {
          kind: 'occurrence',
          category: 'MEMBER',
          decomposition: { kind: 'aggregate', parent: 'root/level/assembly' },
        },
      }),
    ])
  );
  using doc = model;
  const containersOf = (path: string) => {
    const ref = idByKeyPath.get(path);
    if (!ref) throw Error(path);
    return doc
      .getAllRelationships()
      .filter((edge) => edge.kind === 'CONTAINED_IN' && edge.relatedElements.includes(ref));
  };
  expect(containersOf('root/level/assembly')).toHaveLength(1);
  expect(containersOf('root/part')).toEqual([]);
});

it('retains ordered Local and World items at equivalent bounds after the evaluator closes', () => {
  const geom = [csg.box(1, 2, 3), csg.translate(csg.box(2, 1, 1), [4, 0, 0])] as const;
  const make = (world: boolean) =>
    family('Piece', () => el('Box', { size: [1, 2, 3], transform: [tTranslate([10, 0, 0])] }), {
      semantics: {
        kind: 'occurrence',
        category: 'SIGN',
        body: world
          ? {
              frame: 'WORLD',
              items: [csg.translate(geom[0], [10, 0, 17]), csg.translate(geom[1], [10, 0, 17])],
            }
          : { frame: 'LOCAL', items: geom },
      },
    });
  const projected = (() => {
    using ev = new csg.Evaluator();
    return unwrap(
      familiesToBim(
        resolve(
          storey({
            key: 's',
            elevation: 17,
            children: [make(false)({ key: 'local' }), make(true)({ key: 'world' })],
          })
        ),
        { project: { name: 'Items' }, bodyEvaluator: ev }
      )
    );
  })();
  using doc = projected.model;
  for (const ref of ['s/local', 's/world'].map((k) => projected.idByKeyPath.get(k))) {
    if (!ref) throw Error('missing Sign');
    const rec = doc.getElement(ref);
    expect(rec).toMatchObject({ category: 'SIGN', geometry: { kind: 'AUTHORITATIVE' } });
    if (rec.representation !== 'BODY') throw Error('missing Body');
    expect(rec.geometry.solids.map((item) => unwrap(measureVolume(item)))).toEqual([
      expect.closeTo(6),
      expect.closeTo(2),
    ]);
    const { bounds } = unwrap(doc.bounds(ref, 'WORLD'));
    expect(bounds?.xMin).toBeCloseTo(10);
    expect(bounds?.xMax).toBeCloseTo(16);
    expect(bounds?.zMin).toBeCloseTo(17);
    expect(unwrap(doc.materialVolume(ref))).toBeCloseTo(8);
  }
});

it('preserves keyed occurrences, forward type references and untyped siblings beside a civil Site', () => {
  const site = family('Plot', () => el('Group', {}), {
    semantics: { kind: 'site', category: 'site', role: 'transport-site', composition: 'element' },
  });
  const levels = storey({
    key: 'floor',
    children: [
      member({
        key: 'early',
        intent: { kind: 'occurrence', category: 'MEMBER', definitionKey: 'stock' },
      }),
      member({
        key: 'late',
        intent: {
          kind: 'occurrence',
          category: 'MEMBER',
          definition: { key: 'stock', name: 'Stock' },
        },
      }),
      member({ key: 'single', intent: { kind: 'occurrence', category: 'MEMBER' } }),
      member({ key: 'custom', intent: { kind: 'occurrence', category: 'PROXY' } }),
    ],
  });
  using ev = new csg.Evaluator();
  const project = (label: string, children: Element[]) =>
    familiesToBim(resolve(family(label, () => el('Group', {}, children))({ key: 'root' })), {
      project: { name: 'Mixed', projectId: 'mixed' },
      bodyEvaluator: ev,
    });
  const guid = (label: string, children: Element[]) => {
    const { model } = unwrap(project(label, children));
    using doc = model;
    const record = (leaf: string) => doc.getElement(unwrap(doc.lookupKey('root/floor/' + leaf)));
    expect(record('early').definitionKey).toBe('stock');
    expect(record('late').definitionKey).toBe('stock');
    expect(record('single').definitionKey).toBeUndefined();
    expect(record('custom').category).toBe('PROXY');
    return record('early').guid;
  };
  expect(guid('Before', [levels])).toBe(guid('Opening', [site({ key: 'plot' }), levels]));
  const nested = storey({ key: 'floor', children: [site({ key: 'plot' })] });
  expect(project('Hierarchy', [nested])).toMatchObject({
    ok: false,
    error: { code: 'FAMILIES_INVALID_CIVIL_HIERARCHY' },
  });
  const missing = storey({
    key: 'floor',
    children: [
      member({
        key: 'orphan',
        intent: { kind: 'occurrence', category: 'MEMBER', definitionKey: 'unknown' },
      }),
    ],
  });
  expect(project('Types', [missing])).toMatchObject({
    ok: false,
    error: { metadata: { keyPath: 'root/floor/orphan' } },
  });
});

it('merges authored Member properties by set and rejects a conflicting value at the invocation', () => {
  const build = (mark: string) => {
    using ev = new csg.Evaluator();
    const child = member({
      key: 'm',
      psets: { Marks: { Mark: 'A', Origin: 'TSX' } },
      intent: {
        kind: 'occurrence',
        category: 'MEMBER',
        propertySets: { Marks: { Mark: mark, Finish: 'Paint' }, Other: { Code: 7 } },
      },
    });
    return familiesToBim(resolve(storey({ key: 'level', children: [child] })), {
      project: { name: 'Properties' },
      bodyEvaluator: ev,
    });
  };
  using model = unwrap(build('A')).model;
  expect(model.getElement(unwrap(model.lookupKey('level/m'))).properties).toEqual({
    Marks: { Mark: 'A', Origin: 'TSX', Finish: 'Paint' },
    Other: { Code: 7 },
  });
  expect(build('B')).toMatchObject({
    ok: false,
    error: { code: 'FAMILIES_INVALID_PROPERTIES', metadata: { keyPath: 'level/m' } },
  });
});

it('requires an authored set name for flat civil product properties and preserves the civil role', () => {
  const girder = family('Girder', () => el('Box', { size: [8, 4, 2] }), {
    semantics: {
      kind: 'product',
      category: 'beam',
      role: 'cross-girder',
      material: 'Steel',
      dimensionsMm: { length: 8, width: 4, height: 2 },
      properties: { Mark: 'A' },
    },
  });
  using ev = new csg.Evaluator();
  const project = (child: Element) =>
    familiesToBim(resolve(storey({ key: 'floor', children: [child] })), {
      project: { name: 'Civil' },
      bodyEvaluator: ev,
    });
  expect(project(girder({ key: 'g' }))).toMatchObject({
    ok: false,
    error: { code: 'FAMILIES_INVALID_PROPERTIES', metadata: { keyPath: 'floor/g' } },
  });
  using doc = unwrap(project(girder({ key: 'g', psets: { Marks: { Mark: 'A' } } }))).model;
  expect(doc.getElement(unwrap(doc.lookupKey('floor/g')))).toMatchObject({
    category: 'BEAM',
    metadata: { objectType: 'cross-girder' },
  });
  expect(doc.getElement(unwrap(doc.lookupKey('floor/g'))).properties).toEqual({
    Marks: { Mark: 'A' },
  });
});
