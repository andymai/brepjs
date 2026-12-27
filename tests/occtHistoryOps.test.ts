/**
 * Cleanup and error paths of the opencascade.js history operations, on a fake
 * module that counts live objects, so no kernel is loaded.
 */
import { describe, expect, it, vi } from 'vitest';
import { makeHistoryOps } from '@/kernel/occt/historyOps.js';
import { booleanWithEvolution, modifierWithEvolution } from '@/kernel/occt/evolutionOps.js';
import type { KernelType } from '@/kernel/types.js';

const HASH_MAX = 2147483647;
const FAILURE = 'native failure';

/** A module whose every class makes tracked objects; the named method (or constructor) throws. */
function fakeOC(failing: string) {
  const live = new Set<object>();
  let created = 0;
  const makeObject = (): object => {
    const remaining = { faces: 1 };
    const object: object = new Proxy(
      {},
      {
        get: (_target, method) => {
          if (method === 'delete') return () => live.delete(object);
          if (method === failing) {
            return () => {
              throw new Error(FAILURE);
            };
          }
          if (method === 'More') return () => remaining.faces-- > 0;
          return () => undefined;
        },
      }
    );
    created++;
    live.add(object);
    return object;
  };
  const constructible = (name: string) =>
    function construct() {
      if (name === failing) throw new Error(FAILURE);
      return makeObject();
    };
  const enumLike = new Proxy({}, { get: (_target, name) => name });
  const oc = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (typeof name !== 'string' || name === 'EvolutionExtractor') return undefined;
        if (name === 'shapeHashCode') return () => 1;
        if (name === 'TopoDS_Cast') {
          return { Edge: (edge: unknown) => edge, Face: (face: unknown) => face };
        }
        if (/Enum$|_Mode$|_JoinType$|_FilletShape$/.test(name)) return enumLike;
        return constructible(name);
      },
    }
  ) as KernelType;
  return { ops: makeHistoryOps(oc), live, created: () => created };
}

type Ops = ReturnType<typeof makeHistoryOps>;

const shape = {};
const operations: Record<string, (ops: Ops) => unknown> = {
  translate: (ops) => ops.translateWithHistory(shape, 1, 0, 0, [], HASH_MAX),
  rotate: (ops) => ops.rotateWithHistory(shape, 1, [], HASH_MAX, [0, 0, 1], [0, 0, 0]),
  mirror: (ops) => ops.mirrorWithHistory(shape, [0, 0, 0], [1, 0, 0], [], HASH_MAX),
  scale: (ops) => ops.scaleWithHistory(shape, [0, 0, 0], 2, [], HASH_MAX),
  'general transform': (ops) =>
    ops.generalTransformWithHistory(
      shape,
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      [0, 0, 0],
      true,
      [],
      HASH_MAX
    ),
  fuse: (ops) => ops.fuseWithHistory(shape, shape, [], HASH_MAX, {}),
  fillet: (ops) => ops.filletWithHistory(shape, [{}], 1, [], HASH_MAX),
  chamfer: (ops) => ops.chamferWithHistory(shape, [{}], 1, [], HASH_MAX),
  shell: (ops) => ops.shellWithHistory(shape, [{}], 1, [], HASH_MAX, 1e-3),
  thicken: (ops) => ops.thickenWithHistory(shape, 1, [], HASH_MAX),
  offset: (ops) => ops.offsetWithHistory(shape, 1, [], HASH_MAX, 1e-6),
  draft: (ops) => ops.draftWithHistory(shape, [{}], [0, 0, 1], [0, 0, 0], 5, [], HASH_MAX),
};

describe('opencascade.js history operations delete what they made when the kernel throws', () => {
  it.each([
    ['translate', 'Shape'],
    ['rotate', 'gp_Dir_5'],
    ['rotate', 'Shape'],
    ['mirror', 'gp_Dir_5'],
    ['mirror', 'Shape'],
    ['scale', 'Shape'],
    ['general transform', 'SetValues'],
    ['general transform', 'Shape'],
    ['fuse', 'Build'],
    ['fillet', 'Add_2'],
    ['fillet', 'Build'],
    ['fillet', 'Shape'],
    ['chamfer', 'Current'],
    ['chamfer', 'Add_2'],
    ['chamfer', 'Build'],
    ['chamfer', 'Shape'],
    ['shell', 'MakeThickSolidByJoin'],
    ['shell', 'Shape'],
    ['thicken', 'MakeThickSolidBySimple'],
    ['thicken', 'Build'],
    ['thicken', 'Shape'],
    ['offset', 'PerformByJoin'],
    ['offset', 'Shape'],
    ['draft', 'Add'],
    ['draft', 'Build'],
    ['draft', 'Shape'],
  ])('%s, when %s throws', (operation, failing) => {
    const { ops, live, created } = fakeOC(failing);
    expect(() => operations[operation]?.(ops)).toThrow(FAILURE);
    expect(created()).toBeGreaterThan(0);
    expect(live.size).toBe(0);
  });

  it('fillet, when the radius callback throws', () => {
    const { ops, live } = fakeOC('');
    const radius = () => {
      throw new Error('no radius');
    };
    expect(() => ops.filletWithHistory(shape, [{}], radius, [], HASH_MAX)).toThrow('no radius');
    expect(live.size).toBe(0);
  });

  it.each(Object.keys(operations))('%s, when nothing throws', (operation) => {
    const { ops, live, created } = fakeOC('');
    operations[operation]?.(ops);
    expect(created()).toBeGreaterThan(0);
    expect(live.size).toBe(0);
  });
});

describe('an evolution that fails', () => {
  const evolutionOC = {
    EvolutionExtractor: {
      extract: () => ({
        getModifiedPtr: () => {
          throw new Error(FAILURE);
        },
        delete: vi.fn(),
      }),
    },
  } as KernelType;
  const failing = () => {
    const result = { delete: vi.fn() };
    return { result, builder: { Shape: () => result } as KernelType };
  };

  it('frees the result of a modifier', () => {
    const { result, builder } = failing();
    const run = () => modifierWithEvolution(evolutionOC, builder, shape, [1], HASH_MAX);
    expect(run).toThrow(FAILURE);
    expect(result.delete).toHaveBeenCalledTimes(1);
  });

  it('frees the result of a boolean', () => {
    const { result, builder } = failing();
    const run = () => booleanWithEvolution(evolutionOC, builder, [shape], [1], HASH_MAX, false);
    expect(run).toThrow(FAILURE);
    expect(result.delete).toHaveBeenCalledTimes(1);
  });
});

describe('booleanWithEvolution', () => {
  const run = (hasErrors: boolean) => {
    const builder = { SimplifyResult: vi.fn(), Shape: vi.fn(() => shape) };
    const result = booleanWithEvolution({}, builder as KernelType, [shape], [], HASH_MAX, true, {
      hasErrors,
      hasWarnings: false,
      messages: [],
    });
    expect(result.shape).toBe(shape);
    return builder.SimplifyResult;
  };

  it('simplifies the result of a boolean without errors', () => {
    expect(run(false)).toHaveBeenCalledTimes(1);
  });

  it('does not simplify the result of a boolean with errors', () => {
    expect(run(true)).not.toHaveBeenCalled();
  });
});
