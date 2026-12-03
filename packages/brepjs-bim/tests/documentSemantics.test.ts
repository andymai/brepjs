import { box, unwrap } from 'brepjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import { authoring } from '../src/authoring.js';
import { BimDocument, type BimTypeSpec } from '../src/index.js';
import { fromIfc, toIfc, disposeImportedModel } from '../src/ifc.js';
import { identityPlacement } from '../src/types/placementDefinition.js';
import { addDeliveryStorey } from './helpers/deliveryStorey.js';

beforeAll(() => initKernel(), 30_000);

const META = { applicationName: 'Step 4', applicationVersion: '1' };

describe('authored shared definitions and occurrence semantics', () => {
  it('reuses declared identity, rejects conflicting declarations, and snapshots shared data', () => {
    using doc = new BimDocument();
    unwrap(doc.init({ name: 'A', projectId: 'fixture' }));
    const properties = { Product: { Rated: true, Model: 'A' } };
    const ref = { system: 'Index', code: 'M', edition: '2024', parent: { code: 'P' } };
    const edition = { ...ref, edition: '2025' };
    const spec: BimTypeSpec = {
      definitionKey: 'catalogue:A',
      name: 'Brace',
      category: 'MEMBER',
      role: 'BRACE',
      properties,
      classifications: [ref, edition],
    };
    const first = unwrap(doc.defineType(spec));
    expect(
      unwrap(
        doc.defineType({
          ...spec,
          classifications: [edition, ref],
          properties: { Product: { Model: 'A', Rated: true } },
        })
      )
    ).toBe(first);
    for (const changed of [
      { category: 'SIGN' as const },
      { role: 'POST' },
      { name: 'Strut' },
      { properties: { Product: { Rated: false } } },
      { classifications: [ref] },
    ]) {
      const revision = doc.revision;
      expect(doc.defineType({ ...spec, ...changed })).toMatchObject({
        ok: false,
        error: { code: 'CONFLICTING_TYPE_DEFINITION' },
      });
      expect(doc.revision).toBe(revision);
    }
    const second = unwrap(doc.defineType({ ...spec, definitionKey: 'catalogue:B' }));
    expect(first.guid).not.toBe(second.guid);
    properties.Product.Model = 'mutated';
    ref.parent.code = 'changed';
    expect(first.properties?.['Product']?.['Model']).toBe('A');
    expect(first.classifications?.[0]?.parent?.code).toBe('P');
    expect(doc.getTypeDefinitions()).toEqual([first, second]);

    using rebuilt = new BimDocument();
    unwrap(rebuilt.init({ name: 'Renamed', projectId: 'fixture' }));
    expect(unwrap(rebuilt.defineType({ ...spec, name: 'Renamed' })).guid).toBe(first.guid);
  });

  it('keeps type, occurrence overrides, metadata, appearance and associations across Body replacement', () => {
    using doc = new BimDocument();
    unwrap(doc.init({ name: 'Exchange' }));
    const type = unwrap(
      doc.defineType({
        definitionKey: 'speed',
        category: 'SIGN',
        name: 'Speed limit',
        properties: { Label: { Speed: 60 } },
      })
    );
    const metadata = {
      name: 'West sign',
      description: 'Approach',
      objectType: 'Roadside',
      tag: '001',
    };
    const id = unwrap(
      doc.addAuthoredBody({
        category: 'SIGN',
        stableKey: 'west',
        definitionKey: type.definitionKey,
        metadata,
        properties: { Label: { Speed: 40 } },
        solids: [box(2, 3, 4)],
        placement: identityPlacement,
      })
    );
    metadata.tag = 'changed';
    unwrap(doc.addMaterial({ materialName: 'Aluminium' }, [id]));
    unwrap(doc.addClassification({ system: 'Index', edition: '2025', code: 'abc' }, [id]));
    unwrap(doc.setSurfaceStyle(id, { name: 'Blue', r: 0, g: 0, b: 1 }));
    const initial = unwrap(doc.record(id));
    const edges = doc.getAllRelationships();
    unwrap(
      doc.replaceBody({ localId: id, body: { kind: 'AUTHORITATIVE', solids: [box(8, 9, 10)] } })
    );
    const current = unwrap(doc.record(id));
    expect(current).toMatchObject({
      stableKey: 'west',
      guid: initial.guid,
      definitionKey: type.definitionKey,
      metadata: { ...metadata, tag: '001' },
      properties: { Label: { Speed: 40 } },
    });
    expect(doc.getAllRelationships()).toEqual(edges);
    expect(doc.getSurfaceStyle(id)?.name).toBe('Blue');
    expect(type.properties?.['Label']?.['Speed']).toBe(60);
    expect(doc.assignType(id, 'missing')).toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN_TYPE' },
    });
    unwrap(
      doc.defineType({ definitionKey: 'brace', category: 'MEMBER', role: 'BRACE', name: 'Brace' })
    );
    expect(doc.assignType(id, 'brace')).toMatchObject({
      ok: false,
      error: { code: 'INCOMPATIBLE_TYPE' },
    });
    expect(doc.setOccurrence(id, { role: 'PICTORAL' })).toMatchObject({
      ok: false,
      error: { code: 'INCOMPATIBLE_TYPE' },
    });
    expect(unwrap(doc.record(id))).toBe(current);
    unwrap(doc.assignType(id, null));
    expect(unwrap(doc.record(id)).definitionKey).toBeUndefined();
  });

  it('rejects clearing a role override that would expose an incompatible recipe role', async () => {
    using doc = new BimDocument();
    unwrap(doc.init({ name: 'Typed slab' }));
    const slab = unwrap(
      authoring(doc).addSlab({
        length: 2000,
        width: 1000,
        thickness: 200,
        materialName: 'Concrete',
        origin: [0, 0, 0],
        axisX: [1, 0, 0],
        axisZ: [0, 0, 1],
        predefinedType: 'FLOOR',
      })
    );
    addDeliveryStorey(doc, slab);
    unwrap(doc.setOccurrence(slab, { role: 'LANDING' }));
    unwrap(
      doc.defineType({
        definitionKey: 'landing',
        category: 'SLAB',
        role: 'LANDING',
        name: 'Landing',
      })
    );
    unwrap(doc.assignType(slab, 'landing'));
    unwrap(doc.setOccurrence(slab, { metadata: { name: 'North landing' } }));
    const before = unwrap(doc.record(slab));
    const revision = doc.revision;
    // @ts-expect-error JavaScript callers can explicitly clear an optional field.
    expect(doc.setOccurrence(slab, { role: undefined })).toMatchObject({
      ok: false,
      error: { code: 'INCOMPATIBLE_TYPE' },
    });
    expect(doc.revision).toBe(revision);
    expect(unwrap(doc.record(slab))).toBe(before);
    expect((await toIfc(doc, META)).ok).toBe(true);
  });

  it('rejects missing durable keys and missing explicitly required types at delivery', async () => {
    using doc = new BimDocument();
    unwrap(doc.init({ name: 'Unkeyed' }));
    const id = unwrap(
      doc.addAuthoredBody({
        category: 'MEMBER',
        placement: identityPlacement,
        solids: [box(2, 3, 4)],
      })
    );
    addDeliveryStorey(doc, id);
    expect(await toIfc(doc, { ...META, requireStableKeys: true })).toMatchObject({
      ok: false,
      error: { code: 'IFC_STABLE_KEY_REQUIRED' },
    });
    expect(await toIfc(doc, { ...META, typePolicy: 'REQUIRE_EXPLICIT' })).toMatchObject({
      ok: false,
      error: { code: 'IFC_TYPE_REQUIRED' },
    });
  });

  it('keeps ambiguous key strings distinct and refuses name- or pre-project-scoped identities on strict delivery', async () => {
    const member = (doc: BimDocument, stableKey: string) =>
      unwrap(
        doc.addAuthoredBody({
          category: 'MEMBER',
          stableKey,
          placement: identityPlacement,
          solids: [box(2, 3, 4)],
        })
      );
    using first = new BimDocument();
    const project = unwrap(first.init({ name: 'A', projectId: 'a' }));
    const positionalLookalike = member(first, 'PROJECT:1');
    expect(first.getElement(positionalLookalike).guid).not.toBe(first.getElement(project).guid);
    using second = new BimDocument();
    unwrap(second.init({ name: 'AB', projectId: 'a:b' }));
    expect(first.getElement(member(first, 'b:c')).guid).not.toBe(
      second.getElement(member(second, 'c')).guid
    );

    using unscoped = new BimDocument();
    const early = member(unscoped, 'early');
    unwrap(unscoped.init({ name: 'Late project', projectId: 'real-project' }));
    addDeliveryStorey(unscoped, early);
    expect(await toIfc(unscoped, { ...META, requireStableKeys: true })).toMatchObject({
      ok: false,
      error: { code: 'UNSCOPED_STABLE_KEY' },
    });
    using unnamedScope = new BimDocument();
    unwrap(unnamedScope.init({ name: 'Only a display name' }));
    addDeliveryStorey(unnamedScope, member(unnamedScope, 'member'));
    expect(await toIfc(unnamedScope, { ...META, requireStableKeys: true })).toMatchObject({
      ok: false,
      error: { code: 'PROJECT_ID_REQUIRED' },
    });
  });

  it('preserves ordered nesting and independent aggregation with every related identity', async () => {
    using doc = new BimDocument();
    unwrap(doc.init({ name: 'Assembly graph' }));
    const create = (key: string) =>
      unwrap(
        doc.addAuthoredBody({
          category: 'MEMBER',
          stableKey: key,
          placement: identityPlacement,
          solids: [box(1, 2, 3)],
        })
      );
    const first = create('first'),
      second = create('second'),
      third = create('third');
    const parent = unwrap(
      authoring(doc).addElementAssembly({ name: 'Module' }, { stableKey: 'assembly' })
    );
    // SPS007: nested parts keep their own container; the aggregated part does not.
    const level = addDeliveryStorey(doc, parent, first, second);
    unwrap(doc.nest(parent, second));
    unwrap(doc.nest(parent, first));
    unwrap(doc.aggregate(parent, third));
    const edges = doc.getAllRelationships();
    const nested = edges.find((e) => e.kind === 'NESTS');
    const aggregated = edges.find((e) => e.kind === 'AGGREGATES' && e.relatingObject === parent);
    expect(doc.aggregate(parent, first)).toMatchObject({
      ok: false,
      error: { code: 'MULTIPLE_DECOMPOSITION_PARENTS' },
    });
    expect(doc.connectElements(parent, level)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_RELATIONSHIP_ROLE' },
    });
    const group = unwrap(authoring(doc).addZone({ name: 'Zone' }));
    expect(doc.assignToGroup(group, [first])).toMatchObject({
      ok: false,
      error: { code: 'INVALID_RELATIONSHIP_ROLE' },
    });
    expect(doc.addMaterial({ materialName: 'Steel' }, [group])).toMatchObject({
      ok: false,
      error: { code: 'INVALID_RELATIONSHIP_ROLE' },
    });
    expect(doc.getAllRelationships()).toEqual(edges);

    const reference = { system: 'Index', code: 'Steel' };
    const classA = unwrap(doc.addClassification(reference, [first]));
    const classB = unwrap(doc.addClassification(reference, [second]));
    const materialA = unwrap(doc.addMaterial({ materialName: 'Steel' }, [first]));
    const materialB = unwrap(doc.addMaterial({ materialName: 'Steel' }, [second]));
    expect(doc.addMaterial({ materialName: 'Aluminium' }, [second])).toMatchObject({
      ok: false,
      error: { code: 'MULTIPLE_MATERIALS' },
    });
    const bytes = unwrap(await toIfc(doc, META));
    const imported = unwrap(await fromIfc(bytes, { skipGeometry: true }));
    try {
      const idOf = (ref: typeof first) =>
        imported.elements.find((el) => el.guid === doc.getElement(ref).guid)?.expressId;
      expect(imported.relationships.find((edge) => edge.guid === nested?.guid)).toMatchObject({
        ifcClass: 'IFCRELNESTS',
        relating: idOf(parent),
        related: [idOf(second), idOf(first)],
      });
      expect(imported.relationships.find((edge) => edge.guid === aggregated?.guid)).toMatchObject({
        ifcClass: 'IFCRELAGGREGATES',
        relating: idOf(parent),
        related: [idOf(third)],
      });
      for (const [edgeRef, member] of [
        [materialA, first],
        [materialB, second],
        [classA, first],
        [classB, second],
      ] as const) {
        const edge = doc.getAllRelationships().find((rel) => rel.localId === edgeRef);
        expect(imported.relationships.find((rel) => rel.guid === edge?.guid)).toMatchObject({
          related: [idOf(member)],
        });
      }
    } finally {
      disposeImportedModel(imported);
    }
  });
});
