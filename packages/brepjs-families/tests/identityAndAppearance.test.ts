import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { initKernel } from '../../../tests/setup.js';
import { csg } from 'brepjs';
import {
  el,
  evaluateModel,
  family,
  resolve,
  tTranslate,
  type Element,
  type OccurrenceIntent,
  type SurfaceAppearance,
  type TypeDefinitionIntent,
} from '../src/index.js';

beforeAll(async () => {
  await initKernel();
}, 30_000);

const RED: SurfaceAppearance = { name: 'Brick Red', r: 0.8, g: 0.2, b: 0.1 };
const BLUE_GLASS: SurfaceAppearance = {
  name: 'Blue Glass',
  r: 0.2,
  g: 0.5,
  b: 0.9,
  transparency: 0.6,
};
const WALL_TYPE: TypeDefinitionIntent = {
  key: 'wall-200',
  name: 'Exterior Wall 200',
  role: 'STANDARD',
  propertySets: { Pset_WallCommon: { ThermalTransmittance: 0.25 } },
};

describe('declarative type identity, occurrence metadata, and appearance', () => {
  it('captures and trims flat identity props on schema-less families', () => {
    const Boxy = family<{ readonly size: readonly [number, number, number] }>('Boxy', (p) =>
      el('Box', { size: p.size })
    );

    const resolved = resolve(
      Boxy({
        key: 'b1',
        size: [1000, 200, 3000],
        name: '  North Wall  ',
        tag: '  W-01  ',
        description: '  Main exterior wall  ',
        objectType: '  MasonryWall  ',
        appearance: { name: '  Clay Brick  ', r: 0.75, g: 0.25, b: 0.15, transparency: 0.1 },
        definition: {
          key: '  wall-ext-200  ',
          name: '  Exterior Wall 200  ',
          role: '  STANDARD  ',
          objectType: '  ExtWall  ',
        },
      })
    );

    expect(resolved.attributes.name).toBe('  North Wall  ');
    expect(resolved.attributes.tag).toBe('W-01');
    expect(resolved.attributes.description).toBe('Main exterior wall');
    expect(resolved.attributes.objectType).toBe('MasonryWall');
    expect(resolved.attributes.appearance).toEqual({
      name: 'Clay Brick',
      r: 0.75,
      g: 0.25,
      b: 0.15,
      transparency: 0.1,
    });
    expect(resolved.attributes.definition).toEqual({
      key: 'wall-ext-200',
      name: 'Exterior Wall 200',
      role: 'STANDARD',
      objectType: 'ExtWall',
    });
    expect(resolved.attributes.definitionKey).toBeUndefined();
  });

  it('rejects invalid identity prop values at element construction even without a family schema', () => {
    const Free = family<{ readonly size: number }>('Free', (p) =>
      el('Box', { size: [p.size, p.size, p.size] })
    );

    expect(() => Free({ key: 'f', size: 1, appearance: { r: 1.5, g: 0, b: 0 } })).toThrow(
      /brepjs-families: invalid identity prop 'appearance'/
    );
    expect(() => Free({ key: 'f', size: 1, appearance: { r: 0, g: -0.1, b: 0 } })).toThrow(
      /brepjs-families: invalid identity prop 'appearance'/
    );
    expect(() =>
      Free({ key: 'f', size: 1, appearance: { r: 0, g: 0, b: 0, transparency: 1.2 } })
    ).toThrow(/brepjs-families: invalid identity prop 'appearance'/);
    expect(() =>
      Free({ key: 'f', size: 1, appearance: { name: '   ', r: 0, g: 0, b: 0 } })
    ).toThrow(/brepjs-families: invalid identity prop 'appearance'/);
    expect(() =>
      Free({
        key: 'f',
        size: 1,
        appearance: { r: 0, g: 0, b: 0, extra: true } as unknown as SurfaceAppearance,
      })
    ).toThrow(/brepjs-families: invalid identity prop 'appearance'/);

    expect(() => Free({ key: 'f', size: 1, tag: '   ' })).toThrow(
      /brepjs-families: invalid identity prop 'tag'/
    );
    expect(() => Free({ key: 'f', size: 1, description: '' })).toThrow(
      /brepjs-families: invalid identity prop 'description'/
    );
    expect(() => Free({ key: 'f', size: 1, objectType: '\t' })).toThrow(
      /brepjs-families: invalid identity prop 'objectType'/
    );
    expect(() => Free({ key: 'f', size: 1, definitionKey: '  ' })).toThrow(
      /brepjs-families: invalid identity prop 'definitionKey'/
    );
    expect(() => Free({ key: 'f', size: 1, definition: { key: '  ', name: 'Bad' } })).toThrow(
      /brepjs-families: invalid identity prop 'definition'/
    );
    expect(() =>
      Free({ key: 'f', size: 1, definition: { key: 'a', name: 'A' }, definitionKey: 'b' })
    ).toThrow(/brepjs-families: conflicting definition\.key/);

    // Existing legacy behavior: whitespace-only `name` stays allowed at construction.
    expect(() => Free({ key: 'f', size: 1, name: '   ' })).not.toThrow();
  });

  it('supports static and callback FamilyOptions.identity with validation and trimming', () => {
    expect(() =>
      family('BadStatic', () => el('Box', { size: [1, 1, 1] }), {
        identity: { appearance: { r: 2, g: 0, b: 0 } },
      })
    ).toThrow(/brepjs-families: invalid identity prop 'appearance'/);

    expect(() =>
      family('BadStaticKey', () => el('Box', { size: [1, 1, 1] }), {
        identity: { unknownField: 'x' } as unknown as Record<string, unknown>,
      })
    ).toThrow(/brepjs-families: invalid identity.*unrecognized key/);

    const StaticWall = family<{ readonly length: number }>(
      'StaticWall',
      (p) => el('Box', { size: [p.length, 200, 2700] }),
      {
        identity: {
          tag: '  W-DEFAULT  ',
          description: '  Standard wall  ',
          appearance: { name: '  Plaster  ', r: 0.9, g: 0.9, b: 0.85 },
          definition: { key: '  wall-std  ', name: '  Standard Wall  ' },
        },
      }
    );

    const rStatic = resolve(StaticWall({ key: 'w1', length: 4000 }));
    expect(rStatic.attributes.tag).toBe('W-DEFAULT');
    expect(rStatic.attributes.description).toBe('Standard wall');
    expect(rStatic.attributes.appearance).toEqual({ name: 'Plaster', r: 0.9, g: 0.9, b: 0.85 });
    expect(rStatic.attributes.definition).toEqual({ key: 'wall-std', name: 'Standard Wall' });

    const DynamicWallSchema = z.object({
      thickness: z.number().positive().default(200),
      tagged: z.boolean().default(true),
    });
    const DynamicWall = family<
      z.output<typeof DynamicWallSchema>,
      z.input<typeof DynamicWallSchema>
    >('DynamicWall', (p) => el('Box', { size: [4000, p.thickness, 2700] }), {
      props: DynamicWallSchema,
      identity: (p) =>
        p.tagged
          ? {
              tag: `  W-${p.thickness}  `,
              definition: { key: `  wall-${p.thickness}  `, name: `Wall ${p.thickness}` },
            }
          : undefined,
    });

    const rDyn = resolve(DynamicWall({ key: 'w2' }));
    expect(rDyn.attributes.tag).toBe('W-200');
    expect(rDyn.attributes.definition).toEqual({ key: 'wall-200', name: 'Wall 200' });

    const rNone = resolve(DynamicWall({ key: 'w3', tagged: false }));
    expect(rNone.attributes.tag).toBeUndefined();
    expect(rNone.attributes.definition).toBeUndefined();

    const BadCallback = family('BadCallback', () => el('Box', { size: [1, 1, 1] }), {
      identity: () => ({ tag: '   ' }),
    });
    expect(() => resolve(BadCallback({ key: 'bad' }))).toThrow(
      /brepjs-families: invalid identity prop 'tag'/
    );
  });

  it('merges a 3-layer wrapper chain with outer JSX > inner JSX > outer options > inner options and atomic appearance', () => {
    const Inner = family<{ readonly length: number }>(
      'Inner',
      (p) => el('Box', { size: [p.length, 200, 2700] }),
      {
        archetype: 'wall',
        identity: {
          name: 'Inner Default Name',
          tag: 'INNER-OPT-TAG',
          description: 'Inner Default Desc',
          objectType: 'Inner Default ObjType',
          material: 'Inner Material',
          appearance: BLUE_GLASS,
        },
      }
    );

    const Mid = family<{ readonly length: number }>(
      'Mid',
      (p) =>
        Inner({
          length: p.length,
          description: 'Mid JSX Desc',
          material: 'Mid JSX Material',
          appearance: { r: 0.1, g: 0.9, b: 0.1 },
        }),
      {
        identity: {
          tag: 'MID-OPT-TAG',
          objectType: 'Mid Default ObjType',
          appearance: RED,
        },
      }
    );

    const Outer = family<{ readonly length: number }>(
      'Outer',
      (p) => Mid({ length: p.length, objectType: 'Outer-to-Mid JSX ObjType' }),
      {
        identity: {
          name: 'Outer Default Name',
          tag: 'OUTER-OPT-TAG',
        },
      }
    );

    const resolved = resolve(
      Outer({
        key: 'w1',
        length: 4000,
        tag: 'CALLER-JSX-TAG',
      })
    );

    expect(resolved.attributes.tag).toBe('CALLER-JSX-TAG'); // outer JSX
    expect(resolved.attributes.objectType).toBe('Outer-to-Mid JSX ObjType'); // mid JSX
    expect(resolved.attributes.description).toBe('Mid JSX Desc'); // inner JSX
    expect(resolved.attributes.material).toBe('Mid JSX Material'); // inner JSX
    expect(resolved.attributes.name).toBe('Outer Default Name'); // outer options > inner options
    // Atomic appearance: Mid JSX { r: 0.1, g: 0.9, b: 0.1 } replaces Inner BLUE_GLASS completely
    // (does NOT inherit `name` or `transparency` from Inner!).
    expect(resolved.attributes.appearance).toEqual({ r: 0.1, g: 0.9, b: 0.1 });
    expect(resolved.attributes.appearance?.name).toBeUndefined();
    expect(resolved.attributes.appearance?.transparency).toBeUndefined();

    // When caller passes appearance, it overrides Mid JSX atomically too.
    const override = resolve(Outer({ key: 'w2', length: 4000, appearance: RED }));
    expect(override.attributes.appearance).toEqual(RED);
  });

  it('enforces strict type definition conflict checks across wrapper chains and resolves matching definition + definitionKey', () => {
    const Base = family('Base', () => el('Box', { size: [1000, 200, 2700] }), {
      archetype: 'wall',
      identity: { definition: WALL_TYPE },
    });
    const WrapperMatchKey = family('WrapperMatchKey', () => Base({}), {
      identity: { definitionKey: 'wall-200' },
    });
    const WrapperConflictKey = family('WrapperConflictKey', () => Base({}), {
      identity: { definitionKey: 'wall-300' },
    });
    const WrapperConflictDef = family('WrapperConflictDef', () => Base({}), {
      identity: { definition: { key: 'wall-200', name: 'Different Name' } },
    });
    const WrapperEqualDef = family('WrapperEqualDef', () => Base({}), {
      identity: {
        definition: {
          key: 'wall-200',
          name: 'Exterior Wall 200',
          role: 'STANDARD',
          propertySets: { Pset_WallCommon: { ThermalTransmittance: 0.25 } },
        },
      },
    });

    const okMatched = resolve(WrapperMatchKey({ key: 'm1' }));
    expect(okMatched.attributes.definition).toEqual(WALL_TYPE);
    expect(okMatched.attributes.definitionKey).toBeUndefined();

    const okEqual = resolve(WrapperEqualDef({ key: 'm2' }));
    expect(okEqual.attributes.definition).toEqual(WALL_TYPE);

    const okSameNode = resolve(
      Base({ key: 'm3', definition: WALL_TYPE, definitionKey: 'wall-200' })
    );
    expect(okSameNode.attributes.definition).toEqual(WALL_TYPE);

    expect(() => resolve(WrapperConflictKey({ key: 'c1' }))).toThrow(
      /brepjs-families: conflicting type definition key/
    );
    expect(() => resolve(WrapperConflictDef({ key: 'c2' }))).toThrow(
      /brepjs-families: conflicting type definition for key 'wall-200'/
    );
    expect(() => resolve(Base({ key: 'c3', definitionKey: 'wall-999' }))).toThrow(
      /brepjs-families: conflicting type definition key/
    );
  });

  it('parses OccurrenceIntent metadata and definitions with trimming and rejects conflicts with identity props', () => {
    const Member = family<{ readonly intent: OccurrenceIntent }>(
      'Member',
      () => el('Box', { size: [1000, 100, 100] }),
      { semantics: (p) => p.intent }
    );

    const trimmed = resolve(
      Member({
        key: 'm1',
        intent: {
          kind: 'occurrence',
          category: '  MEMBER  ',
          metadata: { tag: '  M-1  ', description: '  Strut  ', objectType: '  SteelStrut  ' },
          definition: { key: '  m-type  ', name: '  Steel Member  ' },
        },
      })
    );

    expect(trimmed.semantics?.kind).toBe('occurrence');
    if (trimmed.semantics?.kind === 'occurrence') {
      expect(trimmed.semantics.category).toBe('MEMBER');
      expect(trimmed.semantics.metadata).toEqual({
        tag: 'M-1',
        description: 'Strut',
        objectType: 'SteelStrut',
      });
      expect(trimmed.semantics.definition).toEqual({ key: 'm-type', name: 'Steel Member' });
    }
    // OccurrenceIntent definitions also surface on resolved.attributes.
    expect(trimmed.attributes.definition).toEqual({ key: 'm-type', name: 'Steel Member' });

    // Static OccurrenceIntent self-conflict fails at family() creation.
    expect(() =>
      family('BadIntent', () => el('Box', { size: [100, 100, 100] }), {
        semantics: {
          kind: 'occurrence',
          category: 'MEMBER',
          definitionKey: 'k1',
          definition: { key: 'k2', name: 'Mismatched' },
        },
      })
    ).toThrow(/definition\.key must match definitionKey/);

    // Matching values across OccurrenceIntent and identity props are accepted.
    expect(() =>
      resolve(
        Member({
          key: 'm-ok',
          tag: 'M-1',
          description: 'Strut',
          objectType: 'SteelStrut',
          appearance: { name: 'Steel', r: 0.5, g: 0.5, b: 0.55 },
          definitionKey: 'm-type',
          name: 'JSX Name Differs From Intent Name',
          intent: {
            kind: 'occurrence',
            category: 'MEMBER',
            metadata: {
              name: 'Intent Name',
              tag: 'M-1',
              description: 'Strut',
              objectType: 'SteelStrut',
            },
            definition: { key: 'm-type', name: 'Steel Member' },
          },
        })
      )
    ).not.toThrow();

    // Conflicting values fail explicitly.
    expect(() =>
      resolve(
        Member({
          key: 'c-tag',
          tag: 'M-2',
          intent: { kind: 'occurrence', category: 'MEMBER', metadata: { tag: 'M-1' } },
        })
      )
    ).toThrow(/brepjs-families: conflicting 'tag'/);

    expect(() =>
      resolve(
        Member({
          key: 'c-desc',
          description: 'Other',
          intent: { kind: 'occurrence', category: 'MEMBER', metadata: { description: 'Strut' } },
        })
      )
    ).toThrow(/brepjs-families: conflicting 'description'/);

    expect(() =>
      resolve(
        Member({
          key: 'c-obj',
          objectType: 'Other',
          intent: { kind: 'occurrence', category: 'MEMBER', metadata: { objectType: 'Strut' } },
        })
      )
    ).toThrow(/brepjs-families: conflicting 'objectType'/);

    expect(() =>
      resolve(
        Member({
          key: 'c-def',
          definitionKey: 'other-type',
          intent: {
            kind: 'occurrence',
            category: 'MEMBER',
            definition: { key: 'm-type', name: 'Steel Member' },
          },
        })
      )
    ).toThrow(/brepjs-families: conflicting type definition key/);
  });

  it('handles z.strictObject schemas cleanly while preserving schema-declared identity transforms and rejecting unknown non-identity props', () => {
    const strictSchema = z
      .strictObject({
        length: z.number().positive(),
        name: z.string().transform((s) => s.toUpperCase()),
      })
      .refine((p) => p.length >= 100);

    const StrictWall = family<z.output<typeof strictSchema>, z.input<typeof strictSchema>>(
      'StrictWall',
      (p) => el('Box', { size: [p.length, 200, 2700] }),
      { props: strictSchema }
    );

    const resolved = resolve(
      StrictWall({
        key: 'sw1',
        length: 4000,
        name: 'south',
        tag: '  W-10  ',
        appearance: RED,
        definition: WALL_TYPE,
      })
    );

    expect(resolved.attributes.name).toBe('SOUTH');
    expect(resolved.attributes.tag).toBe('W-10');
    expect(resolved.attributes.appearance).toEqual(RED);
    expect(resolved.attributes.definition).toEqual(WALL_TYPE);

    expect(() =>
      StrictWall({
        key: 'sw2',
        length: 4000,
        name: 'south',
        tag: 'W-10',
        bogus: 123,
      } as never)
    ).toThrow(/invalid props for family 'StrictWall'/);
  });

  it('preserves structuralHash invariance and mesh cache sharing across differently colored and typed walls', () => {
    const Wall = family<{ readonly length: number }>('Wall', (p) =>
      el('Box', { size: [p.length, 200, 2700] })
    );
    const Storey = family<{ readonly children: readonly Element[] }>('Storey', (p) =>
      el('Group', {}, p.children)
    );

    const tree = resolve(
      Storey({
        key: 's1',
        children: [
          Wall({
            key: 'w1',
            length: 4000,
            tag: 'W-1',
            appearance: RED,
            definition: WALL_TYPE,
          }),
          Wall({
            key: 'w2',
            length: 4000,
            tag: 'W-2',
            appearance: BLUE_GLASS,
            definitionKey: 'wall-200',
          }),
          Wall({ key: 'w3', length: 4000 }),
        ],
      })
    );

    const [w1, w2, w3] = tree.children;
    expect(w1?.geometry.structuralHash).toBe(w2?.geometry.structuralHash);
    expect(w2?.geometry.structuralHash).toBe(w3?.geometry.structuralHash);
    // Repeated invocations without definition/definitionKey stay untyped.
    expect(w3?.attributes.definition).toBeUndefined();
    expect(w3?.attributes.definitionKey).toBeUndefined();

    using ev = new csg.Evaluator();
    const evaluated = evaluateModel(tree, ev);
    const n1 = evaluated.byKeyPath.get('s1/w1');
    const n2 = evaluated.byKeyPath.get('s1/w2');
    expect(n1?.attributes.appearance).toEqual(RED);
    expect(n2?.attributes.appearance).toEqual(BLUE_GLASS);
    expect(n1?.attributes.definition).toEqual(WALL_TYPE);
    expect(n2?.attributes.definitionKey).toBe('wall-200');
    expect(ev.cacheStats().misses).toBe(1);
  });

  it('keeps synthesized Opening attributes empty while preserving fill identity (default and independent cutter)', () => {
    const Door = family<{ readonly width: number; readonly height: number }>(
      'Door',
      (p) => el('Box', { size: [p.width, 60, p.height], transform: [tTranslate([500, 70, 0])] }),
      {
        role: 'fill',
        opening: (p) =>
          el('Box', { size: [p.width, 200, p.height], transform: [tTranslate([500, 0, 0])] }),
        identity: { appearance: RED, definition: { key: 'door-std', name: 'Standard Door' } },
      }
    );
    const Wall = family<{ readonly voids?: readonly Element[] | undefined }>('Wall', (p) =>
      el('Box', { size: [4000, 200, 2700], ...(p.voids ? { voids: p.voids } : {}) })
    );

    const resolved = resolve(
      Wall({
        key: 'w1',
        voids: [Door({ key: 'd1', width: 900, height: 2100, tag: 'D-01' })],
      })
    );

    const opening = resolved.children[0];
    const fill = opening?.children[0];
    expect(opening?.type).toBe('Opening');
    expect(opening?.attributes).toEqual({});
    expect(fill?.attributes.tag).toBe('D-01');
    expect(fill?.attributes.appearance).toEqual(RED);
    expect(fill?.attributes.definition).toEqual({ key: 'door-std', name: 'Standard Door' });
  });

  it('rejects appearance, definition, and definitionKey on plain non-fill voids and fuse tools in project()', () => {
    const Tool = family('Tool', () => el('Box', { size: [500, 500, 500] }));
    const Host = family<{
      readonly voids?: readonly Element[] | undefined;
      readonly fuse?: readonly Element[] | undefined;
    }>('Host', (p) =>
      el('Box', {
        size: [2000, 2000, 2000],
        ...(p.voids ? { voids: p.voids } : {}),
        ...(p.fuse ? { fuse: p.fuse } : {}),
      })
    );

    expect(() => resolve(Host({ key: 'h1', voids: [Tool({ appearance: RED })] }))).toThrow(
      /brepjs-families: projected boolean tool/
    );

    expect(() => resolve(Host({ key: 'h2', voids: [Tool({ definitionKey: 'k1' })] }))).toThrow(
      /brepjs-families: projected boolean tool/
    );

    expect(() => resolve(Host({ key: 'h3', fuse: [Tool({ definition: WALL_TYPE })] }))).toThrow(
      /brepjs-families: projected boolean tool/
    );

    expect(() => resolve(Host({ key: 'h4', fuse: [Tool({ appearance: BLUE_GLASS })] }))).toThrow(
      /brepjs-families: projected boolean tool/
    );

    // Families with static FamilyOptions.identity defaults remain reusable as plain void/fuse tools.
    const StyledTool = family('StyledTool', () => el('Box', { size: [500, 500, 500] }), {
      identity: { appearance: RED, definition: WALL_TYPE },
    });
    expect(() => resolve(Host({ key: 'h5', voids: [StyledTool({})] }))).not.toThrow();
    expect(() => resolve(Host({ key: 'h6', fuse: [StyledTool({})] }))).not.toThrow();
    // Explicit JSX override on that same family inside a boolean tool still throws.
    expect(() =>
      resolve(Host({ key: 'h7', fuse: [StyledTool({ appearance: BLUE_GLASS })] }))
    ).toThrow(/brepjs-families: projected boolean tool/);
  });

  it('keeps the outermost equal definition classification order when merging wrapper layers', () => {
    const classA = { system: 'Catalog', code: 'A' } as const;
    const classB = { system: 'Catalog', code: 'B' } as const;
    const Inner = family('Inner', () => el('Box', { size: [1000, 200, 2000] }), {
      identity: {
        definition: { key: 'k-ord', name: 'Ordered', classifications: [classB, classA] },
      },
    });
    const Outer = family('Outer', () => Inner({}), {
      identity: {
        definition: { key: 'k-ord', name: 'Ordered', classifications: [classA, classB] },
      },
    });
    const resolved = resolve(Outer({ key: 'ord' }));
    expect(resolved.attributes.definition?.classifications).toEqual([classA, classB]);
  });

  it('does not bypass strict z.union branch validation for declared identity props', () => {
    const rangeUnion = z.union([
      z.strictObject({ a: z.number().positive(), tag: z.string().min(5).optional() }),
      z.strictObject({ a: z.number().negative() }),
    ]);
    const RangeFamily = family<z.output<typeof rangeUnion>, z.input<typeof rangeUnion>>(
      'RangeFamily',
      () => el('Box', { size: [100, 100, 100] }),
      { props: rangeUnion }
    );
    expect(() => RangeFamily({ key: 'r-bad', a: 1, tag: 'x' })).toThrow(
      /invalid props for family 'RangeFamily'/
    );
    expect(resolve(RangeFamily({ key: 'r-ok', a: -1, tag: 'W-1' })).attributes.tag).toBe('W-1');

    const supersetUnion = z.union([
      z.strictObject({ a: z.string(), b: z.string(), tag: z.string().min(5).optional() }),
      z.strictObject({ a: z.string() }),
    ]);
    const SupersetFamily = family<z.output<typeof supersetUnion>, z.input<typeof supersetUnion>>(
      'SupersetFamily',
      () => el('Box', { size: [100, 100, 100] }),
      { props: supersetUnion }
    );
    expect(() => SupersetFamily({ key: 's-bad', a: 'ok', b: 'ok', tag: 'x' })).toThrow(
      /invalid props for family 'SupersetFamily'/
    );

    const branchSwitchUnion = z.union([
      z.strictObject({ a: z.number(), tag: z.string().min(5) }),
      z.strictObject({ a: z.number(), c: z.number().optional() }),
    ]);
    const BranchSwitchFamily = family<
      z.output<typeof branchSwitchUnion>,
      z.input<typeof branchSwitchUnion>
    >('BranchSwitchFamily', () => el('Box', { size: [100, 100, 100] }), {
      props: branchSwitchUnion,
    });
    expect(() => BranchSwitchFamily({ key: 'b-bad', a: 1, tag: 'x' })).toThrow(
      /invalid props for family 'BranchSwitchFamily'/
    );
  });

  it('validates leaf intrinsic identity props and rejects identity on opening cutters and pathless fill voids', () => {
    const ValidLeaf = family('ValidLeaf', () =>
      el('Box', { size: [100, 100, 100], appearance: RED, tag: '  LEAF-1  ' })
    );
    const resolvedLeaf = resolve(ValidLeaf({ key: 'leaf1' }));
    expect(resolvedLeaf.attributes.appearance).toEqual(RED);
    expect(resolvedLeaf.attributes.tag).toBe('LEAF-1');

    const InvalidLeaf = family('InvalidLeaf', () =>
      el('Box', { size: [100, 100, 100], appearance: { r: 2, g: 0, b: 0 } })
    );
    expect(() => resolve(InvalidLeaf({ key: 'leaf-bad' }))).toThrow(
      /invalid identity prop 'appearance'/
    );

    const Wall = family<{ readonly voids?: readonly Element[] | undefined }>('Wall', (p) =>
      el('Box', { size: [3000, 200, 2500], ...(p.voids ? { voids: p.voids } : {}) })
    );
    const BadCutterDoor = family('BadCutterDoor', () => el('Box', { size: [900, 60, 2100] }), {
      role: 'fill',
      opening: () => el('Box', { size: [900, 200, 2100], appearance: RED }),
    });
    expect(() => resolve(Wall({ key: 'w1', voids: [BadCutterDoor({ key: 'd1' })] }))).toThrow(
      /brepjs-families: projected boolean tool/
    );

    const FillDoor = family('FillDoor', () => el('Box', { size: [900, 200, 2100] }), {
      role: 'fill',
    });
    const OuterHost = family<{ readonly voids?: readonly Element[] | undefined }>(
      'OuterHost',
      (p) => el('Box', { size: [4000, 400, 3000], ...(p.voids ? { voids: p.voids } : {}) })
    );
    expect(() =>
      resolve(
        OuterHost({
          key: 'outer',
          voids: [Wall({ voids: [FillDoor({ appearance: RED })] })],
        })
      )
    ).toThrow(/brepjs-families: projected boolean tool/);
  });

  it('lets a family with a typed OccurrenceIntent cut or join a host', () => {
    const typed = (semantics: OccurrenceIntent) =>
      family('Pipe', () => el('Box', { size: [200, 200, 400] }), { semantics });
    const host = (tools: {
      readonly voids?: readonly Element[];
      readonly fuse?: readonly Element[];
    }) => el('Box', { key: 'h', size: [1000, 1000, 400], ...tools });
    const plain = el('Box', { size: [200, 200, 400] });
    const cut = resolve(host({ voids: [plain] })).geometry;
    const joined = resolve(host({ fuse: [plain] })).geometry;

    for (const Pipe of [
      typed({
        kind: 'occurrence',
        category: 'MEMBER',
        definition: { key: 'pipe', name: 'Pipe DN100' },
      }),
      typed({ kind: 'occurrence', category: 'MEMBER', definitionKey: 'pipe' }),
    ]) {
      expect(resolve(host({ voids: [Pipe({})] })).geometry.structuralHash).toBe(cut.structuralHash);
      expect(resolve(host({ fuse: [Pipe({})] })).geometry.structuralHash).toBe(
        joined.structuralHash
      );
      expect(() => resolve(host({ voids: [Pipe({ definitionKey: 'pipe' })] }))).toThrow(
        /brepjs-families: projected boolean tool/
      );
    }
  });
});
