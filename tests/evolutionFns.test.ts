import { describe, expect, it, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite, skipIfDiverges } from './helpers/kernelDivergences.js';
import { itRefusesNonFinite } from './helpers/refusedSize.js';
import {
  box,
  cut,
  drawPolysides,
  ellipsoid,
  getKernel,
  translate,
  getEdges,
  getFaces,
  fuseWithEvolution,
  cutWithEvolution,
  intersectWithEvolution,
  filletWithEvolution,
  chamferWithEvolution,
  shellWithEvolution,
  moveFacesWithEvolution,
  stretchWithEvolution,
  setShapeOrigin,
  sphere,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  measureVolume,
} from '@/index.js';
import type { BooleanOptions, Face, Result, ValidSolid } from '@/index.js';
import { getDisposalStats } from '@/core/disposal.js';
import { getFaceOrigins } from '@/topology/metadata/originTrackingFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('fuseWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 0, 0]);
    const result = fuseWithEvolution(a, b);
    expect(isOk(result)).toBe(true);
    const { shape, evolution } = unwrap(result);
    expect(unwrap(measureVolume(shape))).toBeCloseTo(1500, 0);
    expect(evolution).toBeDefined();
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });

  it('evolution tracks face modifications', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 0, 0]);
    const result = fuseWithEvolution(a, b);
    expect(isOk(result)).toBe(true);
    const { evolution } = unwrap(result);
    // Overlapping fuse should have some modified or deleted faces
    const totalTracked =
      evolution.modified.size + evolution.generated.size + evolution.deleted.size;
    expect(totalTracked).toBeGreaterThan(0);
  });
});

// A shape got metadata as a side effect of translate(), and only a shape with
// metadata had its faces tracked. These operands have none.
describe('evolution of shapes without metadata', () => {
  it('tracks the faces of a fuse', () => {
    using a = box(10, 10, 10);
    using b = sphere(6);
    const { shape, evolution } = unwrap(fuseWithEvolution(a, b));
    using _shape = shape;
    expect(evolution.modified.size).toBeGreaterThan(0);
  });

  it('tracks the faces of a cut', () => {
    using a = box(10, 10, 10);
    using b = sphere(6);
    const { shape, evolution } = unwrap(cutWithEvolution(a, b));
    using _shape = shape;
    expect(evolution.modified.size + evolution.deleted.size).toBeGreaterThan(0);
    expect(evolution.generated.size + evolution.modified.size).toBeGreaterThan(0);
  });

  it('tracks the faces of an intersection', () => {
    using a = box(10, 10, 10);
    using b = sphere(6);
    const { shape, evolution } = unwrap(intersectWithEvolution(a, b));
    using _shape = shape;
    expect(evolution.modified.size).toBeGreaterThan(0);
    expect(evolution.deleted.size).toBeGreaterThan(0);
  });

  // A fillet or a chamfer on one edge trims the two faces beside it, and a
  // shell removes its open face and offsets the others.
  it('tracks the faces of a fillet', () => {
    using b = box(10, 10, 10);
    const { shape, evolution } = unwrap(filletWithEvolution(b, getEdges(b).slice(0, 1), 1));
    using _shape = shape;
    expect(evolution.modified.size).toBeGreaterThanOrEqual(2);
  });

  it('tracks the faces of a chamfer', () => {
    using b = box(10, 10, 10);
    const { shape, evolution } = unwrap(chamferWithEvolution(b, getEdges(b).slice(0, 1), 1));
    using _shape = shape;
    expect(evolution.modified.size).toBeGreaterThanOrEqual(2);
  });

  it('tracks the faces of a shell', () => {
    using b = box(10, 10, 10);
    const { shape, evolution } = unwrap(shellWithEvolution(b, getFaces(b).slice(0, 1), 1));
    using _shape = shape;
    const tracked = evolution.modified.size + evolution.generated.size + evolution.deleted.size;
    expect(tracked).toBeGreaterThan(0);
  });
});

describe('cutWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const a = box(10, 10, 10);
    const b = translate(box(5, 5, 20), [2.5, 2.5, -5]);
    const result = cutWithEvolution(a, b);
    expect(isOk(result)).toBe(true);
    const { shape: _shape, evolution } = unwrap(result);
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });

  it('evolution tracks deleted faces from cut', () => {
    const a = box(10, 10, 10);
    const b = translate(box(5, 5, 20), [2.5, 2.5, -5]);
    const result = cutWithEvolution(a, b);
    expect(isOk(result)).toBe(true);
    const { evolution } = unwrap(result);
    const totalTracked =
      evolution.modified.size + evolution.generated.size + evolution.deleted.size;
    expect(totalTracked).toBeGreaterThan(0);
  });
});

describe('intersectWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 5, 5]);
    const result = intersectWithEvolution(a, b);
    expect(isOk(result)).toBe(true);
    const { shape, evolution } = unwrap(result);
    expect(unwrap(measureVolume(shape))).toBeCloseTo(125, 0);
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });
});

describe('filletWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const b = box(10, 10, 10);
    const edges = getEdges(b);
    const result = filletWithEvolution(b, edges.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { shape: _shape, evolution } = unwrap(result);
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });

  it('evolution contains valid tracking data', () => {
    const b = box(10, 10, 10);
    const edges = getEdges(b);
    const result = filletWithEvolution(b, edges.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { evolution } = unwrap(result);
    expect(evolution.modified.size).toBeGreaterThan(0);
    for (const [_key, values] of evolution.modified) {
      expect(Array.isArray(values)).toBe(true);
    }
  });
});

describe('chamferWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const b = box(10, 10, 10);
    const edges = getEdges(b);
    const result = chamferWithEvolution(b, edges.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { shape: _shape, evolution } = unwrap(result);
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });

  it('evolution contains valid tracking data', () => {
    const b = box(10, 10, 10);
    const edges = getEdges(b);
    const result = chamferWithEvolution(b, edges.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { evolution } = unwrap(result);
    // Verify maps/sets are valid structures
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });
});

describe('shellWithEvolution', () => {
  it('returns shape and evolution data', () => {
    const b = box(10, 10, 10);
    const faces = getFaces(b);
    const result = shellWithEvolution(b, faces.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { shape: _shape, evolution } = unwrap(result);
    expect(evolution.modified).toBeInstanceOf(Map);
    expect(evolution.generated).toBeInstanceOf(Map);
    expect(evolution.deleted).toBeInstanceOf(Set);
  });

  it('evolution contains valid map/set structures', () => {
    const b = box(10, 10, 10);
    const faces = getFaces(b);
    const result = shellWithEvolution(b, faces.slice(0, 1), 1);
    expect(isOk(result)).toBe(true);
    const { evolution } = unwrap(result);
    // Shell evolution may or may not populate entries depending on kernel;
    // verify the structures are correct
    for (const [key, value] of evolution.modified) {
      expect(typeof key).toBe('number');
      expect(Array.isArray(value)).toBe(true);
    }
    for (const [key, value] of evolution.generated) {
      expect(typeof key).toBe('number');
      expect(Array.isArray(value)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Validation error branches
// ---------------------------------------------------------------------------

describe('a size that is not finite', () => {
  itRefusesNonFinite('shell', ['shellWithHistory'], 'INVALID_THICKNESS', (thickness) => {
    const b = box(10, 10, 10);
    return shellWithEvolution(b, getFaces(b).slice(0, 1), thickness);
  });
  itRefusesNonFinite('fillet', ['filletWithHistory'], 'INVALID_FILLET_RADIUS', (radius) =>
    filletWithEvolution(box(10, 10, 10), undefined, radius)
  );
  itRefusesNonFinite('fillet pair', ['filletWithHistory'], 'INVALID_FILLET_RADIUS', (radius) =>
    filletWithEvolution(box(10, 10, 10), undefined, [1, radius])
  );
  itRefusesNonFinite('chamfer', ['chamferWithHistory'], 'INVALID_CHAMFER_DISTANCE', (distance) =>
    chamferWithEvolution(box(10, 10, 10), undefined, distance)
  );
  itRefusesNonFinite('chamfer pair', ['chamferWithHistory'], 'INVALID_CHAMFER_DISTANCE', (d) =>
    chamferWithEvolution(box(10, 10, 10), undefined, [1, d])
  );
});

describe('chamferWithEvolution validation errors', () => {
  it('rejects negative distance', () => {
    const b = box(10, 10, 10);
    const result = chamferWithEvolution(b, undefined, -1);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('INVALID_CHAMFER_DISTANCE');
  });

  it('rejects zero distance', () => {
    const b = box(10, 10, 10);
    const result = chamferWithEvolution(b, undefined, 0);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('INVALID_CHAMFER_DISTANCE');
  });

  it('rejects asymmetric distances with negative value', () => {
    const b = box(10, 10, 10);
    const result = chamferWithEvolution(b, undefined, [-1, 2]);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('INVALID_CHAMFER_DISTANCE');
  });

  it('rejects empty edge list', () => {
    const b = box(10, 10, 10);
    const result = chamferWithEvolution(b, [], 1);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('CHAMFER_NO_EDGES');
  });

  it('rejects callback that skips all edges', () => {
    const b = box(10, 10, 10);
    const edges = getEdges(b);
    const result = chamferWithEvolution(b, edges, () => null);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('CHAMFER_NO_EDGES');
  });
});

describe('shellWithEvolution validation errors', () => {
  it('rejects negative thickness', () => {
    const b = box(10, 10, 10);
    const faces = getFaces(b);
    const result = shellWithEvolution(b, faces.slice(0, 1), -1);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('INVALID_THICKNESS');
  });

  it('rejects zero thickness', () => {
    const b = box(10, 10, 10);
    const faces = getFaces(b);
    const result = shellWithEvolution(b, faces.slice(0, 1), 0);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('INVALID_THICKNESS');
  });

  it('rejects empty faces list', () => {
    const b = box(10, 10, 10);
    const result = shellWithEvolution(b, [], 1);
    expect(isErr(result)).toBe(true);
    expect(unwrapErr(result).code).toBe('NO_FACES');
  });

  it('rejects a face of another shape', () => {
    using b = box(10, 10, 10);
    using other = box(4, 4, 4, { at: [30, 0, 0] });
    const result = shellWithEvolution(b, getFaces(other).slice(0, 1), 1);
    expect(unwrapErr(result).code).toBe('FACE_NOT_IN_SHAPE');
  });
});

describe('a kernel that throws', () => {
  type Run = (a: ValidSolid, b: ValidSolid, options?: BooleanOptions) => Result<unknown>;
  const topFace = (s: ValidSolid) => getFaces(s).slice(0, 1) as [Face];
  const BOOLEANS = ['fuse', 'cut', 'intersect'] as const;
  type Modifier = 'fillet' | 'chamfer' | 'shell' | 'moveFaces' | 'stretch';
  type Op = (typeof BOOLEANS)[number] | Modifier;
  const RUN: Record<Op, Run> = {
    fuse: fuseWithEvolution,
    cut: cutWithEvolution,
    intersect: intersectWithEvolution,
    fillet: (s) => filletWithEvolution(s, undefined, 1),
    chamfer: (s) => chamferWithEvolution(s, undefined, 1),
    shell: (s) => shellWithEvolution(s, topFace(s), 1),
    moveFaces: (s) => moveFacesWithEvolution(s, topFace(s), 1),
    stretch: (s) => stretchWithEvolution(s, topFace(s)[0], 2),
  };
  const OPS = Object.keys(RUN) as Op[];
  // A text that translateKernelError changes: the errors must hold the message of the kernel.
  const STOPPED = new Error('invalid edge configuration');
  function stop(): never {
    throw STOPPED;
  }
  const liveHandles = () => getDisposalStats().liveHandles;

  function stopKernel(op: Op, stopWith: () => never = stop) {
    const method = op === 'stretch' ? 'stretchFaceWithHistory' : (`${op}WithHistory` as const);
    return vi.spyOn(getKernel(), method).mockImplementation(stopWith);
  }

  function expectFailure(op: Op, result: Result<unknown>, message = STOPPED.message) {
    const error = unwrapErr(result);
    expect(error.code).toBe(`${op.replace('F', '_F').toUpperCase()}_FAILED`);
    expect(error.message).toMatch(new RegExp(`^${op}( operation)? failed: ${message}$`, 'i'));
    const size = { fillet: { radius: 1 }, chamfer: { distance: 1 } }[op as string];
    expect(error.metadata).toMatchObject({ operation: op, ...size });
    return error.cause;
  }

  let a: ValidSolid;
  let b: ValidSolid;
  beforeEach((ctx) => {
    a = box(10, 10, 10);
    b = box(10, 10, 10, { at: [10, 10, 10] });
    // The faces and edges that a function reads stay in the cache of the solid.
    getFaces(a);
    getEdges(a);
    if (ctx.task.name.startsWith('moveFaces')) skipIfDiverges(ctx, 'moveFaces.occtWasm');
    if (ctx.task.name.startsWith('stretch')) skipIfDiverges(ctx, 'stretch.occtWasm');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    a[Symbol.dispose]();
    b[Symbol.dispose]();
  });

  it.skipIf(shouldSkipSuite('booleanFns.kernelFailure')).each(BOOLEANS)(
    '%s of two valid solids returns the kernel message',
    (op) => {
      using body = ellipsoid(3.863, 9, 8.266);
      using tool = drawPolysides(9, 4, 1.861).sketchOnPlane('XY').extrude(17) as ValidSolid;
      using part = unwrap(cut(body, tool));
      const before = liveHandles();
      expectFailure(op, RUN[op](part, body), `${op}WithHistory: operation failed`);
      expect(liveHandles()).toBe(before);
    }
  );

  it.each(BOOLEANS)('%s throws the reason of a signal that aborts', (op) => {
    const controller = new AbortController();
    const spy = stopKernel(op, () => {
      controller.abort(new Error('user cancelled'));
      return stop();
    });
    const aborted = () => RUN[op](a, b, { signal: controller.signal });
    expect(aborted).toThrow('user cancelled');
    expect(aborted).toThrow('user cancelled');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it.each(OPS)('%s returns the message of the operation', (op) => {
    stopKernel(op);
    const before = liveHandles();
    expect(expectFailure(op, RUN[op](a, b))).toBe(STOPPED);
    expect(liveHandles()).toBe(before);
  });

  it.each([
    ['fillet', 'iterShapes'],
    ['chamfer', 'iterShapes'],
    ['shell', 'isSame'],
    ['stretch', 'isSame'],
  ] as const)('%s returns the message of kernel.%s on its input', (op, method) => {
    getFaces(b);
    vi.spyOn(getKernel(), method).mockImplementation(stop);
    expect(expectFailure(op, RUN[op](b, a))).toBe(STOPPED);
  });

  it.each(OPS.flatMap((op) => [[op, 'once'] as const, [op, 'and the release too'] as const]))(
    '%s releases the result when the metadata copy throws (%s)',
    (op, when) => {
      setShapeOrigin(a, 7);
      const origins = getFaceOrigins(a);
      if (!origins) throw new Error('the box has no origins');
      const stuck = new Error('cannot release');
      const dispose = vi.spyOn(getKernel(), 'dispose');
      // The copy reads the origins of the inputs after the kernel made the result.
      origins[Symbol.iterator] = () => {
        dispose.mockClear();
        if (when !== 'once')
          dispose.mockImplementation(() => {
            throw stuck;
          });
        return stop();
      };
      const before = liveHandles();
      const cause = expectFailure(op, RUN[op](a, b));
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(liveHandles()).toBe(before);
      if (when === 'once') expect(cause).toBe(STOPPED);
      else
        expect(cause).toMatchObject({
          errors: [STOPPED, { name: 'GeometryCleanupError', cause: stuck }],
        });
    }
  );
});
