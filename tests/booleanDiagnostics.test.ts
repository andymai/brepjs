import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from './setup.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import {
  box,
  fuse,
  cut,
  intersect,
  translate,
  checkBoolean,
  isOk,
  unwrap,
  measureVolume,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('boolean diagnostics', () => {
  it('successful fuse does not carry error diagnostics', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 0, 0]);
    const result = fuse(a, b);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(1500, 0);
  });

  it('successful cut does not carry error diagnostics', () => {
    const a = box(10, 10, 10);
    const b = translate(box(5, 5, 5), [2.5, 2.5, 2.5]);
    const result = cut(a, b);
    expect(isOk(result)).toBe(true);
  });

  it('successful intersect does not carry error diagnostics', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 5, 5]);
    const result = intersect(a, b);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(125, 0);
  });
});

describe('a boolean whose kernel reports errors', () => {
  const operations = [
    ['fuse', fuse, 1500],
    ['cut', cut, 500],
    ['intersect', intersect, 500],
  ] as const;
  const diagnostics = { hasErrors: true, hasWarnings: false, messages: [] };

  /** Report errors from the history path of `name`, with a result that is null when `isNull`. */
  function reportErrors(name: 'fuse' | 'cut' | 'intersect', isNull: boolean) {
    const kernel = getKernel();
    const withHistory = kernel[`${name}WithHistory`].bind(kernel);
    const kernelIsNull = kernel.isNull.bind(kernel);
    const nullShapes = new Set<KernelShape>();
    vi.spyOn(kernel, `${name}WithHistory`).mockImplementation((...args) => {
      const result = withHistory(...args);
      if (isNull) nullShapes.add(result.shape);
      return { ...result, diagnostics };
    });
    vi.spyOn(kernel, 'isNull').mockImplementation((s) => nullShapes.has(s) || kernelIsNull(s));
    return {
      retry: vi.spyOn(kernel, name),
      warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    };
  }

  afterEach(() => vi.restoreAllMocks());

  it.each(operations)('%s warns and keeps the shape', (name, operation, volume) => {
    const { retry, warn } = reportErrors(name, false);
    const result = operation(box(10, 10, 10), translate(box(10, 10, 10), [5, 0, 0]));
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(volume, 6);
    expect(retry).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`${name} reported`), diagnostics);
  });

  it.each(operations)('%s without a shape tries again', (name, operation, volume) => {
    const { retry, warn } = reportErrors(name, true);
    const result = operation(box(10, 10, 10), translate(box(10, 10, 10), [5, 0, 0]));
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(volume, 6);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`${name} history path produced null result`),
      diagnostics
    );
  });
});

describe('checkBoolean', () => {
  it('returns valid for two valid operands', () => {
    const a = box(10, 10, 10);
    const b = translate(box(5, 5, 5), [5, 5, 5]);
    const result = checkBoolean(a, b, 'fuse');
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('returns valid for cut operation', () => {
    const a = box(10, 10, 10);
    const b = box(5, 5, 5);
    const result = checkBoolean(a, b, 'cut');
    expect(result.valid).toBe(true);
  });

  it('returns valid for intersect operation', () => {
    const a = box(10, 10, 10);
    const b = translate(box(10, 10, 10), [5, 5, 5]);
    const result = checkBoolean(a, b, 'intersect');
    expect(result.valid).toBe(true);
  });

  it('result has correct structure', () => {
    const a = box(10, 10, 10);
    const b = box(10, 10, 10);
    const result = checkBoolean(a, b, 'fuse');
    expect(result).toHaveProperty('valid');
    expect(result).toHaveProperty('issues');
    expect(Array.isArray(result.issues)).toBe(true);
  });
});
