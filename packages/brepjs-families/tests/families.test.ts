/**
 * Family layer — element trees, key paths (children and prop-embedded),
 * opening synthesis as relationship data, cache economics on prop edits,
 * jsx runtime parity, and the Phase 3 identity gate: identical recipes share
 * one materialization while identities and attribute records stay distinct.
 */

import { describe, expect, it, beforeAll } from 'vitest';
import { z } from 'zod';
import { initKernel } from '../../../tests/setup.js';
import { csg, getBounds, isOk, isShape3D, unwrap, measureVolume } from 'brepjs';
import type { AnyShape, Dimension } from 'brepjs';
import {
  family,
  el,
  jsx,
  Fragment,
  resolve,
  evaluateModel,
  tTranslate,
  tRotate,
  type Element,
  type ResolvedElement,
  type TransformOp,
} from '../src/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

function vol(s: AnyShape<Dimension>): number {
  if (!isShape3D(s)) throw new Error('Expected a 3D family shape');
  return unwrap(measureVolume(s));
}

interface BinProps {
  readonly size: readonly [number, number, number];
  readonly pockets: ReadonlyArray<{
    readonly at: readonly [number, number, number];
    readonly size: readonly [number, number, number];
  }>;
  readonly at: readonly [number, number, number];
}

const Bin = family<BinProps>('Bin', (p) =>
  el('Box', {
    size: p.size,
    voids: p.pockets.map((pk) => el('Box', { size: pk.size, transform: [tTranslate(pk.at)] })),
    transform: [tTranslate(p.at)],
  })
);

interface DoorProps {
  readonly width: number;
  readonly height: number;
  readonly thickness: number;
  readonly at: readonly [number, number, number];
}

const Door = family<DoorProps>(
  'Door',
  (p) =>
    el('Box', {
      size: [p.width, p.thickness, p.height],
      transform: [tTranslate(p.at)],
    }),
  { role: 'fill' }
);

interface WallProps {
  readonly length: number;
  readonly height: number;
  readonly thickness: number;
  readonly voids?: readonly Element[] | undefined;
  readonly psets?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined;
}

const Wall = family<WallProps>('Wall', (p) =>
  el('Box', {
    size: [p.length, p.thickness, p.height],
    voids: p.voids ?? [],
  })
);

const Storey = family<{ readonly walls: readonly Element[] }>('Storey', (p) =>
  el('Group', {}, p.walls)
);

const bogusNode = {
  kind: 'Bogus',
  structuralHash: 1n,
  freeParams: new Set<string>(),
} as unknown as csg.IRNode;

describe('end to end', () => {
  it('materializes the bin with correct volume', () => {
    using ev = new csg.Evaluator();
    const bin = Bin({
      key: 'bin-1',
      size: [100, 60, 20],
      pockets: [
        { at: [10, 10, 10], size: [20, 20, 10] },
        { at: [50, 10, 10], size: [20, 20, 10] },
      ],
      at: [5, 0, 0],
    });
    const resolved = resolve(bin);
    expect(resolved.keyPath).toBe('bin-1');
    const r = ev.evaluate(resolved.geometry);
    expect(isOk(r)).toBe(true);
    expect(vol(unwrap(r))).toBeCloseTo(120000 - 8000, 0);
  });

  it('prop edit re-evaluates only the changed subtree', () => {
    using ev = new csg.Evaluator();
    const pockets = [
      { at: [10, 10, 10] as const, size: [20, 20, 10] as const },
      { at: [50, 10, 10] as const, size: [20, 20, 10] as const },
    ];
    const v1 = resolve(Bin({ key: 'b', size: [100, 60, 20], pockets, at: [5, 0, 0] }));
    expect(isOk(ev.evaluate(v1.geometry))).toBe(true);
    const s1 = ev.cacheStats();
    const v2 = resolve(Bin({ key: 'b', size: [100, 60, 20], pockets, at: [7, 0, 0] }));
    expect(isOk(ev.evaluate(v2.geometry))).toBe(true);
    const s2 = ev.cacheStats();
    expect(s2.misses - s1.misses).toBe(1);
    expect(s2.hits - s1.hits).toBe(1);
  });
});

describe('jsx runtime', () => {
  it('jsx(Bin, props) produces hash-identical IR to Bin(props)', () => {
    const props: BinProps = {
      size: [100, 60, 20],
      pockets: [{ at: [10, 10, 10], size: [20, 20, 10] }],
      at: [0, 0, 0],
    };
    const viaFn = resolve(Bin({ key: 'b', ...props }));
    const viaJsx = resolve(jsx(Bin, { ...props }, 'b'));
    expect(viaJsx.geometry.structuralHash).toBe(viaFn.geometry.structuralHash);
    expect(viaJsx.keyPath).toBe(viaFn.keyPath);
  });
});

describe('key paths and opening synthesis', () => {
  function buildStorey(): ResolvedElement {
    const door = Door({ key: 'd1', width: 90, height: 210, thickness: 20, at: [100, 0, 0] });
    const wall = Wall({ key: 'w1', length: 400, height: 270, thickness: 20, voids: [door] });
    return resolve(Storey({ key: 'storey-1', walls: [wall] }));
  }

  it('assigns hierarchical key paths and synthesizes Opening relationships', () => {
    const storey = buildStorey();
    const wall = storey.children[0];
    expect(wall?.keyPath).toBe('storey-1/w1');
    const opening = wall?.children[0];
    expect(opening?.type).toBe('Opening');
    expect(opening?.keyPath).toBe('storey-1/w1/voids:d1');
    expect(opening?.children[0]?.keyPath).toBe('storey-1/w1/voids:d1/fill');
    expect(wall?.relationships).toContainEqual({ kind: 'Voids', target: 'storey-1/w1/voids:d1' });
    expect(opening?.relationships).toContainEqual({
      kind: 'Fills',
      target: 'storey-1/w1/voids:d1/fill',
    });
    expect(storey.relationships).toContainEqual({ kind: 'Contains', target: 'storey-1/w1' });
  });

  it('duplicate sibling keys throw', () => {
    const w = (): Element => Wall({ key: 'w1', length: 100, height: 100, thickness: 10 });
    expect(() => resolve(Storey({ key: 's', walls: [w(), w()] }))).toThrow(/duplicate/i);
  });

  it('duplicate void slot keys throw (explicit and index-fallback collisions)', () => {
    const door = (key?: string): Element =>
      key !== undefined
        ? Door({ key, width: 90, height: 210, thickness: 20, at: [100, 0, 0] })
        : Door({ width: 90, height: 210, thickness: 20, at: [200, 0, 0] });
    expect(() =>
      resolve(
        Wall({ key: 'w', length: 400, height: 270, thickness: 20, voids: [door('d1'), door('d1')] })
      )
    ).toThrow(/duplicate void slot/i);
    // Explicit key '1' collides with the second void's index fallback.
    expect(() =>
      resolve(
        Wall({ key: 'w', length: 400, height: 270, thickness: 20, voids: [door('1'), door()] })
      )
    ).toThrow(/duplicate void slot/i);
  });

  it("rejects ':' in user keys (reserved for prop-embedded slot segments)", () => {
    expect(() =>
      resolve(
        Storey({
          key: 's',
          walls: [Wall({ key: 'voids:d1', length: 100, height: 100, thickness: 10 })],
        })
      )
    ).toThrow(/reserved/i);
  });

  it('a transformed host carries its openings and fills into the same frame', () => {
    const TransformedWall = family<WallProps & { readonly at: readonly [number, number, number] }>(
      'TWall',
      (p) =>
        el('Box', {
          size: [p.length, p.thickness, p.height],
          voids: p.voids ?? [],
          transform: [tTranslate(p.at)],
        })
    );
    const door = Door({ key: 'd1', width: 90, height: 210, thickness: 20, at: [100, 0, 0] });
    const wall = resolve(
      TransformedWall({
        key: 'w',
        length: 400,
        height: 270,
        thickness: 20,
        at: [1000, 2000, 0],
        voids: [door],
      })
    );
    const opening = wall.children[0];
    const fill = opening?.children[0];
    // Expected: the door's local recipe wrapped in the host transform.
    const localDoor = csg.translate(csg.box(90, 20, 210), [100, 0, 0]);
    const worldDoor = csg.translate(localDoor, [1000, 2000, 0]);
    expect(opening?.geometry.structuralHash).toBe(worldDoor.structuralHash);
    expect(fill?.geometry.structuralHash).toBe(worldDoor.structuralHash);
  });
});

describe('identity beside content addressing (Phase 3 gate)', () => {
  it('two identical walls: one materialization, distinct identity records', () => {
    using ev = new csg.Evaluator();
    const dims = { length: 400, height: 270, thickness: 20 };
    const storey = resolve(
      Storey({
        key: 'storey-1',
        walls: [
          Wall({ key: 'w1', ...dims, psets: { Pset_WallCommon: { FireRating: '60' } } }),
          Wall({ key: 'w2', ...dims, psets: { Pset_WallCommon: { FireRating: '90' } } }),
        ],
      })
    );
    const model = evaluateModel(storey, ev, {}, { shapes: true });
    const n1 = model.byKeyPath.get('storey-1/w1');
    const n2 = model.byKeyPath.get('storey-1/w2');
    expect(n1 && n2).toBeTruthy();
    if (!n1 || !n2) return;
    // One materialized solid under two identities (shapes opted in).
    expect(n1.shape && isOk(n1.shape) && n2.shape && isOk(n2.shape)).toBe(true);
    if (n1.shape && isOk(n1.shape) && n2.shape && isOk(n2.shape)) {
      expect(n1.shape.value).toBe(n2.shape.value);
    }
    expect(ev.cacheStats().entries).toBe(1);
    // Distinct identity records beside the shared geometry.
    expect(n1.keyPath).not.toBe(n2.keyPath);
    expect(n1.attributes['psets']).toEqual({ Pset_WallCommon: { FireRating: '60' } });
    expect(n2.attributes['psets']).toEqual({ Pset_WallCommon: { FireRating: '90' } });
    // Containers are identity-only: no geometry entry for the storey.
    expect(model.byKeyPath.has('storey-1')).toBe(false);
  });
});

describe('mesh-primary evaluation (Phase 5 gate)', () => {
  const dims = { length: 400, height: 270, thickness: 20 };

  function threeWalls(w1Length: number): ResolvedElement {
    return resolve(
      Storey({
        key: 's',
        walls: [
          Wall({ key: 'w1', ...dims, length: w1Length }),
          Wall({ key: 'w2', ...dims }),
          Wall({ key: 'w3', ...dims }),
        ],
      })
    );
  }

  it('meshes are the primary output; identical recipes share one tessellation', () => {
    using ev = new csg.Evaluator();
    const model = evaluateModel(threeWalls(500), ev);
    const n2 = model.byKeyPath.get('s/w2');
    const n3 = model.byKeyPath.get('s/w3');
    expect(n2 && n3).toBeTruthy();
    if (!n2 || !n3) return;
    expect(isOk(n2.mesh)).toBe(true);
    if (isOk(n2.mesh)) {
      expect(n2.mesh.value.vertices.length).toBeGreaterThan(0);
      expect(n2.mesh.value.triangles.length).toBeGreaterThan(0);
    }
    // One tessellation under two identities, straight from the mesh cache.
    if (isOk(n2.mesh) && isOk(n3.mesh)) expect(n2.mesh.value).toBe(n3.mesh.value);
    // Shapes are strictly opt-in.
    expect(n2.shape).toBeUndefined();
  });

  it('a prop edit re-meshes only the edited element', () => {
    using ev = new csg.Evaluator();
    const before = evaluateModel(threeWalls(500), ev);
    const after = evaluateModel(threeWalls(600), ev);
    const pick = (m: typeof before, k: string) => {
      const n = m.byKeyPath.get(k);
      if (!n || !isOk(n.mesh)) throw new Error(`no mesh for ${k}`);
      return n.mesh.value;
    };
    // Unchanged siblings are pure mesh-cache hits (same object).
    expect(pick(after, 's/w2')).toBe(pick(before, 's/w2'));
    expect(pick(after, 's/w3')).toBe(pick(before, 's/w3'));
    expect(pick(after, 's/w1')).not.toBe(pick(before, 's/w1'));
  });

  it('meshes survive shape-cache eviction as pure data hits', () => {
    using ev = new csg.Evaluator({ maxCacheEntries: 1 });
    const storey = threeWalls(500);
    const first = evaluateModel(storey, ev);
    // Evict every wall shape by materializing an unrelated node.
    ev.evaluate(csg.box(5, 6, 7));
    const missesBefore = ev.cacheStats().misses;
    const again = evaluateModel(storey, ev);
    const n1a = first.byKeyPath.get('s/w1');
    const n1b = again.byKeyPath.get('s/w1');
    if (!n1a || !isOk(n1a.mesh) || !n1b || !isOk(n1b.mesh)) throw new Error('mesh missing');
    expect(n1b.mesh.value).toBe(n1a.mesh.value);
    // No shape was re-materialized to serve the cached meshes.
    expect(ev.cacheStats().misses).toBe(missesBefore);
  });
});

describe('props validation (Zod)', () => {
  const Sized = family<
    { readonly size: number; readonly label: string },
    { readonly size: number; readonly label?: string | undefined }
  >('Sized', (p) => el('Box', { size: [p.size, p.size, p.size] }), {
    props: z.object({ size: z.number().positive(), label: z.string().default('unit') }),
  });

  it('rejects invalid props at element construction', () => {
    expect(() => Sized({ key: 's', size: -1 })).toThrow(/invalid props for family 'Sized'/);
  });

  it('applies schema defaults before render and identity capture', () => {
    const r = resolve(Sized({ key: 's', size: 2 }));
    expect(r.props['label']).toBe('unit');
  });

  it('families without a schema accept props untouched', () => {
    const Free = family<{ readonly anything: unknown }>('Free', () =>
      el('Box', { size: [1, 1, 1] })
    );
    expect(() => Free({ key: 'f', anything: { odd: true } })).not.toThrow();
  });

  it('identity props ride past the schema into attributes', () => {
    const r = resolve(
      Sized({
        key: 's',
        size: 2,
        name: 'South wall',
        material: 'Brick',
        psets: { Pset_WallCommon: { IsExternal: true } },
      })
    );
    expect(r.attributes['name']).toBe('South wall');
    expect(r.attributes['material']).toBe('Brick');
    expect(r.attributes['psets']).toEqual({ Pset_WallCommon: { IsExternal: true } });
  });

  it('a schema-declared identity prop keeps its validated value', () => {
    const Named = family<{ readonly name: string }>('Named', () => el('Box', { size: [1, 1, 1] }), {
      props: z.object({ name: z.string().transform((s) => s.toUpperCase()) }),
    });
    const r = resolve(Named({ key: 'n', name: 'ground' }));
    expect(r.attributes['name']).toBe('GROUND');
  });
});

describe('keyed tracking', () => {
  it('marks explicit keys, index fallbacks, and void slots', () => {
    const keyedWall = Wall({ key: 'w1', length: 100, height: 100, thickness: 10 });
    const unkeyedWall = Wall({ length: 100, height: 100, thickness: 10 });
    const storey = resolve(Storey({ key: 's', walls: [keyedWall, unkeyedWall] }));
    expect(storey.keyed).toBe(true);
    expect(storey.children[0]?.keyed).toBe(true);
    expect(storey.children[1]?.keyed).toBe(false);

    const unkeyedDoor = Door({ width: 90, height: 210, thickness: 20, at: [100, 0, 0] });
    const voided = resolve(
      Wall({ key: 'w', length: 400, height: 270, thickness: 20, voids: [unkeyedDoor] })
    );
    const opening = voided.children[0];
    expect(opening?.keyed).toBe(false);
    expect(opening?.children[0]?.keyed).toBe(false);
  });
});

describe('intrinsic vocabulary', () => {
  it('Cylinder resolves and materializes with exact volume', () => {
    const Column = family<{ readonly radius: number; readonly height: number }>('Column', (p) =>
      el('Cylinder', { radius: p.radius, height: p.height })
    );
    using ev = new csg.Evaluator();
    const model = evaluateModel(
      resolve(Column({ key: 'c1', radius: 150, height: 3000 })),
      ev,
      {},
      { shapes: true }
    );
    const node = model.byKeyPath.get('c1');
    expect(node?.shape && isOk(node.shape)).toBe(true);
    if (node?.shape && isOk(node.shape)) {
      expect(vol(node.shape.value)).toBeCloseTo(Math.PI * 150 * 150 * 3000, -2);
    }
  });

  it('Geometry bridges the full csg vocabulary (profile + extrude wall)', () => {
    const ProfiledWall = family<{ readonly length: number; readonly height: number }>('Wall', (p) =>
      el('Geometry', {
        node: csg.extrude(
          csg.profile(
            csg.contour(
              [0, 0],
              [csg.lineTo([p.length, 0]), csg.lineTo([p.length, 200]), csg.lineTo([0, 200])]
            )
          ),
          [0, 0, p.height]
        ),
        voids: [el('Box', { size: [1000, 300, 2100], transform: [tTranslate([1500, -50, 0])] })],
      })
    );
    using ev = new csg.Evaluator();
    const model = evaluateModel(
      resolve(ProfiledWall({ key: 'w', length: 4000, height: 2700 })),
      ev,
      {},
      { shapes: true }
    );
    const node = model.byKeyPath.get('w');
    expect(node?.shape && isOk(node.shape)).toBe(true);
    if (node?.shape && isOk(node.shape)) {
      // 4000 x 200 x 2700 wall minus a 1000 x 200 x 2100 doorway.
      expect(vol(node.shape.value)).toBeCloseTo(4000 * 200 * 2700 - 1000 * 200 * 2100, -2);
    }
  });

  it('Geometry without an IR node throws with a clear message', () => {
    const Bad = family('Bad', () => el('Geometry', { node: { not: 'a node' } }));
    expect(() => resolve(Bad({ key: 'b' }))).toThrow(/requires a csg IR node/);
  });

  it.each([
    ['of an unknown kind', { kind: 'Bogus', structuralHash: 1n }],
    ['without its operand', { kind: 'Translate', structuralHash: 1n }],
    ['with an unknown child', csg.compound([bogusNode])],
    ['with an unknown second operand', csg.fuse(csg.box(1, 1, 1), bogusNode)],
  ])('Geometry with a node %s throws with a clear message', (_, node) => {
    const Bad = family('Bad', () => el('Geometry', { node }));
    expect(() => resolve(Bad({ key: 'b' }))).toThrow(/requires a csg IR node/);
  });

  it('unknown intrinsics name the vocabulary in the error', () => {
    const Bad = family('Bad', () => el('Torus', {}));
    expect(() => resolve(Bad({ key: 'b' }))).toThrow(/intrinsics: Box, Cylinder, Geometry/);
  });
});

describe('composition (children, hierarchical transforms, rotation)', () => {
  const Level = family<{ readonly children?: readonly Element[] | undefined }>('Level', (p) =>
    el('Group', {}, p.children ?? [])
  );

  it('children passed to a family reach its render function', () => {
    const tree = resolve(
      Level({ key: 'l', children: [Wall({ key: 'w', length: 100, height: 50, thickness: 10 })] })
    );
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0]?.keyPath).toBe('l/w');
  });

  it('jsx invokes the component: schema validation and defaults apply', () => {
    const Sized = family<
      { readonly size: number; readonly label: string },
      { readonly size: number; readonly label?: string | undefined }
    >('Sized', (p) => el('Box', { size: [p.size, p.size, p.size] }), {
      props: z.object({ size: z.number().positive(), label: z.string().default('unit') }),
    });
    expect(() => jsx(Sized, { size: -1 }, 's')).toThrow(/invalid props for family 'Sized'/);
    const e = jsx(Sized, { size: 2 }, 's');
    expect(e.props['label']).toBe('unit');
  });

  it('jsx normalizes children: conditionals and nested arrays compose', () => {
    const walls = [
      Wall({ key: 'a', length: 100, height: 50, thickness: 10 }),
      Wall({ key: 'b', length: 100, height: 50, thickness: 10 }),
    ];
    const e = jsx(Level, { children: [false, null, walls, undefined] }, 'l');
    expect(e.children).toHaveLength(2);
  });

  it('a parent transform carries resolved children with it', () => {
    const tree = resolve(
      Level({
        key: 'l',
        children: [
          el('Group', { key: 'g', transform: [tTranslate([1000, 0, 0])] }, [
            Wall({ key: 'w', length: 100, height: 50, thickness: 10 }),
          ]),
        ],
      })
    );
    const wall = tree.children[0]?.children[0];
    expect(wall?.keyPath).toBe('l/g/w');
    using ev = new csg.Evaluator();
    const shape = unwrap(ev.evaluate(wall?.geometry as csg.IRNode));
    const b = getBounds(shape);
    expect(b.xMin).toBeCloseTo(1000, 5);
    expect(b.xMax).toBeCloseTo(1100, 5);
  });

  it('nested transforms compose parent-out', () => {
    const inner = el('Group', { key: 'inner', transform: [tTranslate([0, 200, 0])] }, [
      Wall({ key: 'w', length: 100, height: 50, thickness: 10 }),
    ]);
    const tree = resolve(
      el('Group', { key: 'outer', transform: [tTranslate([1000, 0, 0])] }, [inner])
    );
    const wall = tree.children[0]?.children[0];
    using ev = new csg.Evaluator();
    const b = getBounds(unwrap(ev.evaluate(wall?.geometry as csg.IRNode)));
    expect(b.xMin).toBeCloseTo(1000, 5);
    expect(b.yMin).toBeCloseTo(200, 5);
  });

  it('tRotate rotates in degrees about the given axis', () => {
    const Beam = family('Beam', () =>
      el('Box', { size: [400, 10, 10], transform: [tRotate(90, { axis: [0, 0, 1] })] })
    );
    const tree = resolve(Beam({ key: 'b' }));
    using ev = new csg.Evaluator();
    const b = getBounds(unwrap(ev.evaluate(tree.geometry)));
    expect(b.yMax - b.yMin).toBeCloseTo(400, 5);
    expect(b.xMax - b.xMin).toBeCloseTo(10, 5);
  });

  it('fragments inline: no key-path segment, children join the parent', () => {
    const tree = resolve(
      Level({
        key: 'l',
        children: [
          jsx(Fragment, {
            children: [
              Wall({ key: 'w1', length: 100, height: 50, thickness: 10 }),
              Wall({ key: 'w2', length: 100, height: 50, thickness: 10 }),
            ],
          }),
        ],
      })
    );
    expect(tree.children.map((c) => c.keyPath)).toEqual(['l/w1', 'l/w2']);
  });
});

describe('archetype', () => {
  const Door = family<{ readonly w: number }>(
    'Door',
    (p) => el('Box', { size: [p.w, 300, 2100] }),
    {
      role: 'fill',
      archetype: 'door',
    }
  );

  it('rides from the family declaration onto the resolved element', () => {
    const Level = family<{ readonly items: readonly Element[] }>(
      'Level',
      (p) => el('Group', {}, p.items),
      { archetype: 'storey' }
    );
    const tree = resolve(Level({ key: 'l', items: [] }));
    expect(tree.type).toBe('Level');
    expect(tree.archetype).toBe('storey');
  });

  it('is undefined for families that declare none, and for intrinsics', () => {
    const Plain = family('Plain', () => el('Box', { size: [1, 1, 1] }));
    expect(resolve(Plain({ key: 'p' })).archetype).toBeUndefined();
    expect(resolve(el('Box', { key: 'b', size: [1, 1, 1] })).archetype).toBeUndefined();
  });

  it('comes from the outermost family when one wraps another', () => {
    const Inner = family('Inner', () => el('Box', { size: [1, 1, 1] }), { archetype: 'inner' });
    const Outer = family('Outer', () => Inner({}), { archetype: 'outer' });
    expect(resolve(Outer({ key: 'o' })).archetype).toBe('outer');
  });

  it('marks synthesized openings, and fills keep their own', () => {
    const Wall = family<{ readonly voids: readonly Element[] }>('Wall', (p) =>
      el('Box', { size: [4000, 200, 2700], voids: p.voids })
    );
    const tree = resolve(Wall({ key: 'w', voids: [Door({ key: 'd', w: 1000 })] }));
    const opening = tree.children[0];
    expect(opening?.type).toBe('Opening');
    expect(opening?.archetype).toBe('opening');
    expect(opening?.children[0]?.archetype).toBe('door');
  });
});

it('reports mixed recipe and occurrence ownership on the same Family or in either wrapper order', () => {
  const box = () => el('Box', { size: [1, 1, 1] });
  const occurrence = { semantics: { kind: 'occurrence', category: 'SIGN' } } as const;
  const recipe = { archetype: 'beam' };
  const beam = family('Beam', box, recipe);
  const sign = family('Sign', box, occurrence);
  for (const wrapper of [
    family('Both', box, { ...occurrence, ...recipe }),
    family('OuterSign', () => beam({}), occurrence),
    family('OuterBeam', () => sign({}), recipe),
  ]) {
    expect(() => resolve(el('Group', { key: 'root' }, [wrapper({ key: 'item' })]))).toThrow(
      'Conflicting Family declarations at root/item'
    );
  }
});

it('validates classification dates and named property sets on occurrences and definitions', () => {
  const render = () => el('Box', { size: [1, 1, 1] });
  for (const scope of ['occurrence', 'definition']) {
    const declare = (editionDate: string, properties: Record<string, number>) => {
      const fields = {
        classifications: [{ system: 'Catalog', code: 'A', editionDate }],
        propertySets: { Measures: properties },
      };
      return family('Detail', render, {
        semantics: {
          kind: 'occurrence',
          category: 'MEMBER',
          ...(scope === 'occurrence'
            ? fields
            : { definition: { key: 'type', name: 'Type', ...fields } }),
        },
      });
    };
    expect(() => declare('2023-02-29', { Width: 1 })).toThrow(/date/i);
    expect(() => declare('2024-02-29', {})).toThrow(/at least one property/);
    expect(() => declare('2024-02-29', { Width: 1 })).not.toThrow();
  }
});

it('requires an occurrence container to name a key path', () => {
  const declare = (container: unknown) =>
    family('Detail', () => el('Box', { size: [1, 1, 1] }), {
      semantics: { kind: 'occurrence', category: 'MEMBER', container } as never,
    });
  expect(() => declare(null)).toThrow(/container/);
  expect(() => declare('level')).not.toThrow();
});

describe('independent opening cutters for fill-role families', () => {
  interface WindowProps {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly wallThickness: number;
    readonly at: readonly [number, number];
  }

  const WindowWithOpening = family<WindowProps>(
    'WindowWithOpening',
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
          size: [p.width, p.wallThickness, p.height],
          transform: [tTranslate([p.at[0], 0, p.at[1]])],
        }),
    }
  );

  it('cuts the host with the opening cutter while preserving the thinner fill solid', () => {
    using ev = new csg.Evaluator();
    const tree = resolve(
      Wall({
        key: 'w1',
        length: 3000,
        thickness: 300,
        height: 2000,
        voids: [
          WindowWithOpening({
            key: 'win1',
            width: 1000,
            height: 1000,
            depth: 200,
            wallThickness: 300,
            at: [1000, 500],
          }),
        ],
      })
    );

    const opening = tree.children[0];
    const fill = opening?.children[0];
    expect(opening?.type).toBe('Opening');
    expect(opening?.keyPath).toBe('w1/voids:win1');
    expect(fill?.keyPath).toBe('w1/voids:win1/fill');
    expect(opening?.geometry.structuralHash).not.toBe(fill?.geometry.structuralHash);
    expect(opening?.localGeometry?.structuralHash).not.toBe(fill?.localGeometry?.structuralHash);

    const model = evaluateModel(tree, ev, {}, { shapes: true });
    const wallNode = model.byKeyPath.get('w1');
    const openingNode = model.byKeyPath.get('w1/voids:win1');
    const fillNode = model.byKeyPath.get('w1/voids:win1/fill');
    expect(wallNode?.shape && isOk(wallNode.shape)).toBe(true);
    expect(openingNode?.shape && isOk(openingNode.shape)).toBe(true);
    expect(fillNode?.shape && isOk(fillNode.shape)).toBe(true);
    if (
      wallNode?.shape &&
      isOk(wallNode.shape) &&
      openingNode?.shape &&
      isOk(openingNode.shape) &&
      fillNode?.shape &&
      isOk(fillNode.shape)
    ) {
      // 3000 x 300 x 2000 (1.800 m^3) minus full-depth 1000 x 300 x 1000 (0.300 m^3) = 1.500 m^3
      expect(vol(wallNode.shape.value) / 1e9).toBeCloseTo(1.5, 6);
      expect(vol(openingNode.shape.value) / 1e9).toBeCloseTo(0.3, 6);
      expect(vol(fillNode.shape.value) / 1e9).toBeCloseTo(0.2, 6);
    }
  });

  it('changing fill depth updates only the fill while keeping the opening and host cut unchanged', () => {
    using ev = new csg.Evaluator();
    const build = (depth: number) =>
      resolve(
        Wall({
          key: 'w1',
          length: 3000,
          thickness: 300,
          height: 2000,
          voids: [
            WindowWithOpening({
              key: 'win1',
              width: 1000,
              height: 1000,
              depth,
              wallThickness: 300,
              at: [1000, 500],
            }),
          ],
        })
      );

    const v200 = build(200);
    const v120 = build(120);
    const op200 = v200.children[0];
    const op120 = v120.children[0];
    const fill200 = op200?.children[0];
    const fill120 = op120?.children[0];

    expect(fill120?.geometry.structuralHash).not.toBe(fill200?.geometry.structuralHash);
    expect(op120?.geometry.structuralHash).toBe(op200?.geometry.structuralHash);
    expect(v120.geometry.structuralHash).toBe(v200.geometry.structuralHash);

    const wallShape120 = unwrap(ev.evaluate(v120.geometry));
    const fillShape120 = unwrap(ev.evaluate(fill120?.geometry as csg.IRNode));
    expect(vol(wallShape120) / 1e9).toBeCloseTo(1.5, 6);
    expect(vol(fillShape120) / 1e9).toBeCloseTo(0.12, 6);
  });

  it('carries both opening cutter and fill cleanly across host and ancestor transforms', () => {
    using ev = new csg.Evaluator();
    const TransformedWall = family<WallProps & { readonly transform?: readonly TransformOp[] }>(
      'TWall',
      (p) =>
        el('Box', {
          size: [p.length, p.thickness, p.height],
          voids: p.voids ?? [],
          transform: p.transform ?? [],
        })
    );

    const tree = resolve(
      el('Group', { key: 'site', transform: [tTranslate([0, 0, 500])] }, [
        TransformedWall({
          key: 'w1',
          length: 3000,
          thickness: 300,
          height: 2000,
          transform: [tRotate(90, { axis: [0, 0, 1] }), tTranslate([1000, 2000, 0])],
          voids: [
            WindowWithOpening({
              key: 'win1',
              width: 1000,
              height: 1000,
              depth: 200,
              wallThickness: 300,
              at: [1000, 500],
            }),
          ],
        }),
      ])
    );

    const wall = tree.children[0];
    const opening = wall?.children[0];
    const fill = opening?.children[0];
    // Opening passes placement through so host-relative fill.localTransforms are not double-applied.
    expect(opening?.localTransforms).toEqual([]);
    expect(opening?.worldTransforms).toEqual([
      tTranslate([1000, 0, 500]),
      tRotate(90, { axis: [0, 0, 1] }),
      tTranslate([1000, 2000, 0]),
      tTranslate([0, 0, 500]),
    ]);
    expect(fill?.worldTransforms).toEqual([
      tTranslate([1000, 50, 500]),
      tRotate(90, { axis: [0, 0, 1] }),
      tTranslate([1000, 2000, 0]),
      tTranslate([0, 0, 500]),
    ]);

    const ob = getBounds(unwrap(ev.evaluate(opening?.geometry as csg.IRNode)));
    const fb = getBounds(unwrap(ev.evaluate(fill?.geometry as csg.IRNode)));
    // Rotating [x, y] by +90 deg around Z maps (x, y) -> (-y, x), then +[1000, 2000, 500]:
    // opening local x:[1000,2000], y:[0,300], z:[500,1500] -> world x:[700,1000], y:[3000,4000], z:[1000,2000]
    expect(ob.xMin).toBeCloseTo(700, 5);
    expect(ob.xMax).toBeCloseTo(1000, 5);
    expect(ob.yMin).toBeCloseTo(3000, 5);
    expect(ob.yMax).toBeCloseTo(4000, 5);
    expect(ob.zMin).toBeCloseTo(1000, 5);
    expect(ob.zMax).toBeCloseTo(2000, 5);
    // fill local y:[50,250] -> world x:[750,950], same y:[3000,4000], z:[1000,2000]
    expect(fb.xMin).toBeCloseTo(750, 5);
    expect(fb.xMax).toBeCloseTo(950, 5);
    expect(fb.yMin).toBeCloseTo(3000, 5);
    expect(fb.yMax).toBeCloseTo(4000, 5);
    expect(fb.zMin).toBeCloseTo(1000, 5);
    expect(fb.zMax).toBeCloseTo(2000, 5);
    expect(vol(unwrap(ev.evaluate(wall?.geometry as csg.IRNode))) / 1e9).toBeCloseTo(1.5, 6);
  });

  it('remains backwards-compatible when opening is omitted', () => {
    const door = Door({ key: 'd1', width: 90, height: 210, thickness: 20, at: [100, 0, 0] });
    const wall = resolve(
      Wall({ key: 'w1', length: 400, height: 270, thickness: 20, voids: [door] })
    );
    const opening = wall.children[0];
    const fill = opening?.children[0];
    expect(opening?.geometry.structuralHash).toBe(fill?.geometry.structuralHash);
    expect(opening?.localGeometry?.structuralHash).toBe(fill?.localGeometry?.structuralHash);
    expect(opening?.localTransforms).toEqual([]);
    expect(opening?.worldTransforms).toEqual(fill?.worldTransforms);
  });

  it("throws when 'opening' is declared without role: 'fill' or is not a function", () => {
    expect(() =>
      family('BadOpening', () => el('Box', { size: [10, 10, 10] }), {
        opening: () => el('Box', { size: [10, 20, 10] }),
      })
    ).toThrow(/brepjs-families:.*opening.*role: 'fill'/);
    expect(() =>
      family('NonFnOpening', () => el('Box', { size: [10, 10, 10] }), {
        role: 'fill',
        opening: 'not-a-fn' as unknown as () => Element,
      })
    ).toThrow(/brepjs-families:.*opening.*function/);
  });

  it('throws when an opening cutter resolves to a Group with children', () => {
    const GroupCutterFill = family<{ readonly width: number }>(
      'GroupCutterFill',
      (p) => el('Box', { size: [p.width, 100, 1000] }),
      {
        role: 'fill',
        opening: (p) => el('Group', {}, [el('Box', { size: [p.width, 300, 1000] })]),
      }
    );
    expect(() =>
      resolve(
        Wall({
          key: 'w1',
          length: 3000,
          thickness: 300,
          height: 2000,
          voids: [GroupCutterFill({ key: 'f1', width: 1000 })],
        })
      )
    ).toThrow(/Group children are not cut/);
  });

  it('throws when an untyped opening cutter callback does not return an Element', () => {
    const UndefinedCutterFill = family<{ readonly width: number }>(
      'UndefinedCutterFill',
      (p) => el('Box', { size: [p.width, 100, 1000] }),
      {
        role: 'fill',
        opening: (() => undefined) as unknown as () => Element,
      }
    );
    const NullCutterFill = family<{ readonly width: number }>(
      'NullCutterFill',
      (p) => el('Box', { size: [p.width, 100, 1000] }),
      {
        role: 'fill',
        opening: (() => null) as unknown as () => Element,
      }
    );

    expect(() =>
      resolve(
        Wall({
          key: 'w1',
          length: 3000,
          thickness: 300,
          height: 2000,
          voids: [UndefinedCutterFill({ key: 'f1', width: 1000 })],
        })
      )
    ).toThrow(/brepjs-families: opening cutter for 'w1\/voids:f1' must return an Element/);

    expect(() =>
      resolve(
        el('Group', {
          key: 'outer',
          fuse: [
            Wall({
              length: 3000,
              thickness: 300,
              height: 2000,
              voids: [NullCutterFill({ width: 1000 })],
            }),
          ],
        })
      )
    ).toThrow(/brepjs-families: opening cutter for 'NullCutterFill' must return an Element/);
  });

  it('uses the opening cutter during pathless projection of nested hosts, while fuse keeps fill geometry', () => {
    using ev = new csg.Evaluator();
    const win = WindowWithOpening({
      width: 1000,
      height: 1000,
      depth: 200,
      wallThickness: 300,
      at: [1000, 500],
    });
    const hostWall = Wall({ length: 3000, thickness: 300, height: 2000, voids: [win] });

    // Projecting the wall pathlessly via `fuse` cuts with the 300 mm opening cutter (1.500 m^3, not 1.600 m^3).
    const projectedHost = resolve(el('Group', { key: 'outer', fuse: [hostWall] }));
    expect(vol(unwrap(ev.evaluate(projectedHost.geometry))) / 1e9).toBeCloseTo(1.5, 6);

    // Projecting the wall pathlessly as a nested void leaves only the 300 mm opening volume (0.300 m^3, not 0.200 m^3).
    const subtractedHost = resolve(
      el('Box', { key: 'envelope', size: [3000, 300, 2000], voids: [hostWall] })
    );
    expect(vol(unwrap(ev.evaluate(subtractedHost.geometry))) / 1e9).toBeCloseTo(0.3, 6);

    // Passing the fill family itself in `fuse` projects its thinner fill solid (0.200 m^3), not the opening cutter.
    const fusedFill = resolve(el('Group', { key: 'fused', fuse: [win] }));
    expect(vol(unwrap(ev.evaluate(fusedFill.geometry))) / 1e9).toBeCloseTo(0.2, 6);
  });

  it('supports composed family cutters, wrapped fill families, and empty Group cutters', () => {
    using ev = new csg.Evaluator();
    const CutterBox = family<{ readonly w: number; readonly d: number; readonly h: number }>(
      'CutterBox',
      (p) => el('Box', { size: [p.w, p.d, p.h], transform: [tTranslate([1000, 0, 500])] })
    );
    const ComposedCutterWindow = family<WindowProps>(
      'ComposedCutterWindow',
      (p) =>
        el('Box', {
          size: [p.width, p.depth, p.height],
          transform: [tTranslate([p.at[0], (p.wallThickness - p.depth) / 2, p.at[1]])],
        }),
      {
        role: 'fill',
        opening: (p) => CutterBox({ w: p.width, d: p.wallThickness, h: p.height }),
      }
    );
    const WrappedWindow = family<WindowProps>('WrappedWindow', (p) => ComposedCutterWindow(p), {
      role: 'fill',
    });

    const wrappedWall = resolve(
      Wall({
        key: 'w-wrap',
        length: 3000,
        thickness: 300,
        height: 2000,
        voids: [
          WrappedWindow({
            key: 'win',
            width: 1000,
            height: 1000,
            depth: 200,
            wallThickness: 300,
            at: [1000, 500],
          }),
        ],
      })
    );
    expect(vol(unwrap(ev.evaluate(wrappedWall.geometry))) / 1e9).toBeCloseTo(1.5, 6);

    const SurfaceFill = family<{ readonly width: number }>(
      'SurfaceFill',
      (p) => el('Box', { size: [p.width, 50, 1000], transform: [tTranslate([1000, 0, 500])] }),
      { role: 'fill', opening: () => el('Group', {}) }
    );
    const uncutWall = resolve(
      el('Box', {
        key: 'w-empty',
        size: [3000, 300, 2000],
        transform: [tTranslate([100, 0, 0])],
        voids: [SurfaceFill({ key: 'sf', width: 1000 })],
      })
    );
    expect(uncutWall.children[0]?.geometry.kind).toBe('Empty');
    const evaluated = evaluateModel(uncutWall, ev, {}, { shapes: true });
    expect(evaluated.byKeyPath.has('w-empty/voids:sf')).toBe(false);
    expect(evaluated.byKeyPath.has('w-empty/voids:sf/fill')).toBe(true);
    const uncutNode = evaluated.byKeyPath.get('w-empty');
    expect(uncutNode?.shape && isOk(uncutNode.shape)).toBe(true);
    if (uncutNode?.shape && isOk(uncutNode.shape)) {
      expect(vol(uncutNode.shape.value) / 1e9).toBeCloseTo(1.8, 6);
    }
  });
});
