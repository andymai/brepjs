import { describe, expect, it } from 'vitest';
import { kernelRefusal, type ThickResultSpec } from '@/topology/thickResultCheck.js';
import { unwrapErr } from '@/index.js';
import type { BrepError } from '@/core/errors.js';

const shell: ThickResultSpec = { operation: 'shell', distance: -6, tolerance: 1e-3 };
const offset: ThickResultSpec = { operation: 'offset', distance: -6, tolerance: 1e-6 };

function refused(spec: ThickResultSpec, thrown: unknown): BrepError {
  const result = kernelRefusal(spec, thrown);
  if (result === undefined) throw new Error('kernelRefusal did not recognise the message');
  return unwrapErr(result);
}

// The messages occt-wasm >= 5.22.3 throws when it refuses a thick-solid result.
describe('kernelRefusal', () => {
  it('reports a shell the kernel refused as too thick as SHELL_NO_EFFECT', () => {
    const thrown = new Error('shell: the solid is too thin for this depth');
    const error = refused(shell, thrown);
    expect(error.code).toBe('SHELL_NO_EFFECT');
    expect(error.metadata).toMatchObject({ reason: 'unchanged', kernelMessage: thrown.message });
    expect(error.cause).toBe(thrown);
  });

  it('reports a shell with no valid result as SHELL_INVALID_RESULT', () => {
    const error = refused(shell, new Error('shell: the result is not a valid solid'));
    expect(error.code).toBe('SHELL_INVALID_RESULT');
    expect(error.metadata).toMatchObject({ reason: 'invalid' });
  });

  it('reports an offset that consumed the solid as OFFSET_INVALID_RESULT', () => {
    const error = refused(
      offset,
      new Error('offset: operation failed, nothing is left of the solid')
    );
    expect(error.code).toBe('OFFSET_INVALID_RESULT');
    expect(error.metadata).toMatchObject({ reason: 'empty', distance: -6 });
  });

  it('reports an offset deeper than the solid allows as OFFSET_INVALID_RESULT', () => {
    const error = refused(offset, new Error('offset: the depth is too large for this solid'));
    expect(error.metadata).toMatchObject({ reason: 'invalid' });
  });

  it('leaves any other kernel failure to the caller', () => {
    expect(kernelRefusal(shell, new Error('BRep_API: command not done'))).toBeUndefined();
    expect(kernelRefusal(offset, 'a thrown string')).toBeUndefined();
  });
});
