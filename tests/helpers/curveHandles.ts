import { vi } from 'vitest';
import { getKernel } from '@/kernel/index.js';

/** Runs `make`, and gives the number of its new 2D curve handles that nobody deleted. */
export function withLiveCurves<T>(make: () => T): { result: T; live: number } {
  const kernel = getKernel();
  const wrapHandle = kernel.wrapCurve2dHandle.bind(kernel);
  const live = new Set<object>();
  const spy = vi.spyOn(kernel, 'wrapCurve2dHandle').mockImplementation((raw) => {
    const handle = wrapHandle(raw);
    const free = handle.delete;
    live.add(handle);
    // Manifold copies its curves with structuredClone, which refuses an enumerable function.
    Object.defineProperty(handle, 'delete', {
      configurable: true,
      value: () => {
        live.delete(handle);
        free?.call(handle);
      },
    });
    return handle;
  });
  try {
    return { result: make(), live: live.size };
  } finally {
    spy.mockRestore();
  }
}
