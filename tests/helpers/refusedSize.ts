import { expect, it, vi } from 'vitest';
import { getKernel, unwrapErr } from '@/index.js';
import type { Result } from '@/index.js';
import type { KernelAdapter } from '@/kernel/types.js';

export const NON_FINITE = [NaN, Infinity, -Infinity];

/**
 * Run `call` with kernel methods that throw, and assert that it reaches none of them. A real kernel
 * call with a size that is not finite can block the thread, and a test timeout cannot stop that.
 */
export function withoutKernel(methods: (keyof KernelAdapter)[], call: () => void): void {
  const kernel = getKernel();
  const present = methods.filter((method) => kernel[method] !== undefined);
  const spies = present.map((method) =>
    vi.spyOn(kernel, method as 'extrude').mockImplementation(() => {
      throw new Error(`the call reached kernel.${method}`);
    })
  );
  try {
    call();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
}

/** Test that `call` refuses each of `sizes` with `code`, before the kernel runs. */
export function itRefusesNonFinite(
  name: string,
  methods: (keyof KernelAdapter)[],
  code: string,
  call: (size: number) => Result<unknown>,
  sizes = NON_FINITE
): void {
  it.each(sizes)(`${name} refuses %s before the kernel runs`, (size) => {
    withoutKernel(methods, () => {
      expect(unwrapErr(call(size))).toMatchObject({ kind: 'VALIDATION', code });
    });
  });
}
