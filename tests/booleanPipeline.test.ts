import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  cylinder,
  translate,
  booleanPipeline,
  isShape3D,
  isOk,
  unwrap,
  measureVolume,
  getFaces,
  tagFaces,
  findFacesByTag,
  getKernel,
  registerKernel,
  withKernel,
} from '@/index.js';
import type { KernelAdapter } from '@/index.js';
import { makeBooleanPipelineOps } from '@/kernel/occt/booleanPipelineOps.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('booleanPipeline', () => {
  it('executes a fuse+cut chain and returns valid solid', () => {
    const base = box(10, 10, 10);
    const addBox = translate(box(5, 5, 5), [5, 5, 5]);
    const hole = cylinder(2, 20);

    const result = booleanPipeline(base, [
      { op: 'fuse', tool: addBox },
      { op: 'cut', tool: hole },
    ]);

    expect(result).toMatchObject({ ok: true });
    const shape = unwrap(result);
    expect(isShape3D(shape)).toBe(true);
    const vol = unwrap(measureVolume(shape));
    expect(vol).toBeGreaterThan(0);
  });

  it('returns a copy of the base for an empty pipeline', () => {
    using base = box(10, 10, 10);
    const result = unwrap(booleanPipeline(base, []));
    expect(result).not.toBe(base);
    expect(result.wrapped).not.toBe(base.wrapped);
    expect(unwrap(measureVolume(result))).toBeCloseTo(1000, 0);
    result[Symbol.dispose]();
    expect(unwrap(measureVolume(base))).toBeCloseTo(1000, 6);
  });

  it('keeps face tags on the copy of the base for an empty pipeline', () => {
    using base = box(10, 10, 10);
    const first = getFaces(base)[0];
    if (!first) throw new Error('box has no faces');
    tagFaces(base, [first], 'kept');
    using result = unwrap(booleanPipeline(base, []));
    expect(findFacesByTag(result, 'kept')).toHaveLength(1);
  });

  it('handles 8-step fuse pipeline', () => {
    const shapes = Array.from({ length: 8 }, (_, i) => translate(box(3, 3, 3), [i * 2, 0, 0]));
    const base = shapes[0];
    const tools = shapes.slice(1);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- length is 8, guaranteed
    const result = booleanPipeline(base!, [
      ...tools.map((t) => ({ op: 'fuse' as const, tool: t })),
    ]);
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('mixed fuse+cut pipeline', () => {
    const result = booleanPipeline(box(20, 20, 20), [
      { op: 'fuse', tool: translate(box(10, 10, 10), [10, 0, 0]) },
      { op: 'cut', tool: cylinder(3, 40) },
    ]);
    expect(isOk(result)).toBe(true);
    expect(isShape3D(unwrap(result))).toBe(true);
  });

  it('runs the steps one by one on an OCCT build without the pipeline class', () => {
    const withoutPipeline = Object.assign(
      Object.create(getKernel()),
      { booleanPipeline: undefined },
      makeBooleanPipelineOps({})
    ) as KernelAdapter;
    registerKernel('occt-without-pipeline', withoutPipeline);
    const result = withKernel('occt-without-pipeline', () =>
      booleanPipeline(box(20, 20, 20), [
        { op: 'fuse', tool: translate(box(10, 20, 20), [20, 0, 0]) },
        { op: 'cut', tool: translate(box(5, 20, 20), [25, 0, 0]) },
      ])
    );
    expect(result).toMatchObject({ ok: true });
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(10000, 3);
    expect(getFaces(unwrap(result))).toHaveLength(6);
  });
});
