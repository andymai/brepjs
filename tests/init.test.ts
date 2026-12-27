/**
 * Tests for the init() convenience function.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OcctKernel } from 'occt-wasm';
import { initKernel, currentKernel } from './setup.js';
import type * as KernelIndex from '@/kernel/index.js';
import { init, getKernel, type KernelAdapter } from '@/kernel/index.js';

vi.mock('@/kernel/optionalBackend.js', () => ({
  importOptionalBackend: vi.fn((specifier: string) =>
    specifier === 'occt-wasm'
      ? import('occt-wasm')
      : Promise.reject(new Error(`${specifier} is not installed`))
  ),
}));

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('init()', () => {
  it('is idempotent — returns current kernel ID when already initialised', async () => {
    // initKernel() has already registered a kernel
    const id = await init();
    expect(id).toBe(currentKernel);
  });

  it('returns the same kernel that getKernel() provides', async () => {
    const id = await init();
    const kernel = getKernel();
    expect(kernel.kernelId).toBe(id);
  });
});

describe('init() before a kernel is registered', () => {
  const spyOnLoad = () => vi.spyOn(OcctKernel, 'init');
  let load: ReturnType<typeof spyOnLoad>;

  beforeEach(() => {
    vi.resetModules();
    load = spyOnLoad();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const meshKernel = async (fresh: typeof KernelIndex) => {
    const adapter = fresh.OcctWasmAdapter.fromKernel(await OcctKernel.init());
    const capabilities = { ...adapter.capabilities, exact: false };
    return Object.create(adapter, { capabilities: { value: capabilities } }) as KernelAdapter;
  };

  it('gives calls that overlap the same kernel', async () => {
    const fresh = await import('@/kernel/index.js');
    const calls = [fresh.init(), fresh.init()];

    await Promise.race(calls);
    const kernel = fresh.getKernel();
    const box = kernel.makeBox(10, 10, 10);
    await Promise.all(calls);

    expect(fresh.getKernel().volume(box)).toBeCloseTo(1000, 6);
    expect(fresh.getKernel() === kernel).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again after a load that failed', async () => {
    const fresh = await import('@/kernel/index.js');
    load.mockRejectedValueOnce(new Error('offline'));

    const outcomes = await Promise.allSettled([fresh.init(), fresh.init()]);
    expect(outcomes.map((o) => o.status)).toEqual(['rejected', 'rejected']);

    await expect(fresh.init()).resolves.toBe('occt-wasm');
    expect(fresh.getKernel().kernelId).toBe('occt-wasm');
  });

  it.each(['occt-wasm', 'occt'])(
    'keeps only the exact kernel that the caller registers as %s during the load',
    async (id) => {
      const fresh = await import('@/kernel/index.js');
      const loaded = await OcctKernel.init();
      const own = fresh.OcctWasmAdapter.fromKernel(await OcctKernel.init());
      load.mockResolvedValueOnce(loaded);
      const freed = vi.spyOn(loaded, Symbol.dispose);

      const pending = fresh.init();
      fresh.registerKernel(id, own);

      await expect(pending).resolves.toBe(id);
      expect(fresh.getKernel() === own).toBe(true);
      expect(freed).toHaveBeenCalledTimes(1);
    }
  );

  it('adds the loaded kernel next to a mesh kernel that the caller registers', async () => {
    const fresh = await import('@/kernel/index.js');
    const other = await meshKernel(fresh);

    const pending = fresh.init();
    fresh.registerKernel('manifold', other);

    await expect(pending).resolves.toBe('manifold');
    expect(fresh.getKernel() === other).toBe(true);
    const exact = fresh.getKernel('occt-wasm');
    expect(exact.volume(exact.makeBox(10, 10, 10))).toBeCloseTo(1000, 6);
  });

  it('waits for the load when a mesh kernel is registered between two calls', async () => {
    const fresh = await import('@/kernel/index.js');
    const other = await meshKernel(fresh);

    const pending = fresh.init();
    fresh.registerKernel('manifold', other);

    await expect(fresh.init()).resolves.toBe('manifold');
    expect(fresh.getKernel('occt-wasm').kernelId).toBe('occt-wasm');
    await pending;
  });

  it('adds the loaded kernel when a mesh kernel has only an exact kernel that it cannot use', async () => {
    const fresh = await import('@/kernel/index.js');
    const other = await meshKernel(fresh);
    const exact = fresh.OcctWasmAdapter.fromKernel(await OcctKernel.init());

    const pending = fresh.init();
    fresh.registerKernel('manifold', other);
    fresh.registerKernel('brepkit', exact);

    await expect(pending).resolves.toBe('manifold');
    expect(fresh.getKernel('occt-wasm').kernelId).toBe('occt-wasm');
  });

  it('loads the fallback kernel for a mesh kernel that the caller registers before', async () => {
    const fresh = await import('@/kernel/index.js');
    const other = await meshKernel(fresh);
    const { importOptionalBackend } = await import('@/kernel/optionalBackend.js');
    vi.mocked(importOptionalBackend)
      .mockRejectedValueOnce(new Error('occt-wasm is not installed'))
      .mockResolvedValueOnce({ default: () => Promise.resolve({}) });

    const pending = fresh.init();
    fresh.registerKernel('manifold', other);

    await expect(pending).resolves.toBe('manifold');
    expect(fresh.getKernel('occt').kernelId).toBe('occt');
  });

  it('adds a loaded fallback kernel next to a mesh kernel too', async () => {
    const fresh = await import('@/kernel/index.js');
    const other = await meshKernel(fresh);
    const { importOptionalBackend } = await import('@/kernel/optionalBackend.js');
    vi.mocked(importOptionalBackend)
      .mockRejectedValueOnce(new Error('occt-wasm is not installed'))
      .mockImplementationOnce(() => {
        fresh.registerKernel('manifold', other);
        return Promise.resolve({ default: () => Promise.resolve({}) });
      });

    await expect(fresh.init()).resolves.toBe('manifold');
    expect(fresh.getKernel() === other).toBe(true);
    expect(fresh.getKernel('occt').kernelId).toBe('occt');
  });

  it.each([
    { name: 'by name', shape: (exports: object) => exports },
    { name: 'on the default export', shape: (exports: object) => ({ default: exports }) },
  ])('loads a brepkit-wasm that gives BrepKernel $name', async ({ shape }) => {
    const fresh = await import('@/kernel/index.js');
    const { importOptionalBackend } = await import('@/kernel/optionalBackend.js');
    const started = vi.fn();
    const BrepKernel = vi.fn();
    vi.mocked(importOptionalBackend)
      .mockRejectedValueOnce(new Error('occt-wasm is not installed'))
      .mockRejectedValueOnce(new Error('brepjs-opencascade is not installed'))
      .mockResolvedValueOnce(shape({ BrepKernel, default: started }));

    await expect(fresh.init()).resolves.toBe('brepkit');
    expect(fresh.getKernel().kernelId).toBe('brepkit');
    expect(BrepKernel).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledBefore(BrepKernel);
  });

  it('gives the reason for each package that did not load', async () => {
    const fresh = await import('@/kernel/index.js');
    const offline = new Error('offline');
    load.mockRejectedValueOnce(offline);

    const error = await fresh.init().catch((e: unknown) => e as Error);
    expect(error).toMatchObject({
      message: expect.stringContaining('no kernel package found') as string,
      cause: {
        errors: [
          { message: 'occt-wasm did not load', cause: offline },
          {
            message: 'brepjs-opencascade did not load',
            cause: { message: 'brepjs-opencascade is not installed' },
          },
          {
            message: 'brepkit-wasm did not load',
            cause: { message: 'brepkit-wasm is not installed' },
          },
        ],
      },
    });
  });

  it('gives a kernel that the caller registers when the load fails', async () => {
    const fresh = await import('@/kernel/index.js');
    const own = fresh.OcctWasmAdapter.fromKernel(await OcctKernel.init());
    load.mockRejectedValueOnce(new Error('offline'));

    const calls = [fresh.init(), fresh.init()];
    fresh.registerKernel('occt-wasm', own);

    await expect(Promise.all(calls)).resolves.toEqual(['occt-wasm', 'occt-wasm']);
    expect(fresh.getKernel() === own).toBe(true);
    const { importOptionalBackend } = await import('@/kernel/optionalBackend.js');
    expect(vi.mocked(importOptionalBackend).mock.calls).toEqual([['occt-wasm']]);
  });

  it('shares its kernel with brepjs/quick', async () => {
    const fresh = await import('@/kernel/index.js');
    await Promise.all([fresh.init(), import('@/quick.js')]);

    expect(load).toHaveBeenCalledTimes(1);
  });
});
