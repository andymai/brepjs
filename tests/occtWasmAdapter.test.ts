/**
 * OcctWasmAdapter unit tests — `fromKernel` wrapper retention.
 *
 * Plain stub objects suffice: the adapter constructor never calls into the
 * kernel, so no WASM init is required here.
 */

import { describe, expect, it, vi } from 'vitest';
import { OcctWasmAdapter } from '@/kernel/occtWasm/occtWasmAdapter.js';
import { handle, reportingFaultyEdges } from '@/kernel/occtWasm/helpers.js';
import { faultyEdgeIndexesOf } from '@/kernel/faultyEdges.js';
import type { OcctWasmModule, OcctKernelWasm } from '@/kernel/occtWasm/occtWasmTypes.js';

const stubModule = (): OcctWasmModule => ({}) as unknown as OcctWasmModule;
const stubKernel = (): OcctKernelWasm => ({}) as unknown as OcctKernelWasm;

describe('OcctWasmAdapter.fromKernel', () => {
  it('derives module and raw kernel from an occt-wasm OcctKernel wrapper', () => {
    const module = stubModule();
    const kernel = stubKernel();
    const owner = {
      getRawModule: vi.fn(() => module),
      getRawKernel: vi.fn(() => kernel),
    };

    const adapter = OcctWasmAdapter.fromKernel(owner);

    expect(adapter).toBeInstanceOf(OcctWasmAdapter);
    expect(adapter.kernelId).toBe('occt-wasm');
    expect(owner.getRawModule).toHaveBeenCalledTimes(1);
    expect(owner.getRawKernel).toHaveBeenCalledTimes(1);
  });

  it('retains a strong reference to the wrapper for the adapter lifetime', () => {
    const owner = {
      getRawModule: () => stubModule(),
      getRawKernel: () => stubKernel(),
    };

    const adapter = OcctWasmAdapter.fromKernel(owner);

    expect(adapter.retainedKernelOwner).toBe(owner);
  });

  it('retains nothing when built from a raw module and kernel', () => {
    const adapter = new OcctWasmAdapter(stubModule(), stubKernel());

    expect(adapter.retainedKernelOwner).toBeUndefined();
  });
});

describe('OcctWasmAdapter.exportIGES', () => {
  const exporting = (exportIges: (id: number) => string) => {
    const release = vi.fn();
    const kernel = { exportIges, release, makeCompound: () => 7 } as unknown as OcctKernelWasm;
    class VectorUint32 {
      push_back(): void {}
      delete(): void {}
    }
    const module = { VectorUint32 } as unknown as OcctWasmModule;
    return { adapter: new OcctWasmAdapter(module, kernel), release };
  };
  const shapes = [handle('solid', 1), handle('solid', 2)];

  it('frees the compound that it makes from several shapes', () => {
    const { adapter, release } = exporting((id) => `iges ${id}`);
    expect(adapter.exportIGES(shapes)).toBe('iges 7');
    expect(release.mock.calls).toEqual([[7]]);
  });

  it('frees the compound when the export fails', () => {
    const { adapter, release } = exporting(() => {
      throw new Error('export failed');
    });
    expect(() => adapter.exportIGES(shapes)).toThrow('export failed');
    expect(release.mock.calls).toEqual([[7]]);
  });

  it('keeps the only shape', () => {
    const { adapter, release } = exporting((id) => `iges ${id}`);
    expect(adapter.exportIGES([handle('solid', 1)])).toBe('iges 1');
    expect(release).not.toHaveBeenCalled();
  });
});

describe('reportingFaultyEdges', () => {
  it('turns the facade suffix into indexes of the edges passed in', () => {
    const edges = [handle('edge', 3), handle('edge', 7), handle('edge', 9)];
    let caught: unknown;
    try {
      reportingFaultyEdges(edges, () => {
        throw new Error('fillet: operation failed [faulty edges: 9,3]');
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(faultyEdgeIndexesOf(caught)).toEqual([0, 2]);
    expect((caught as Error).message).toBe('fillet: operation failed [faulty edges: 9,3]');
  });

  it('rethrows errors that name no edges unchanged', () => {
    const original = new Error('fillet: operation failed');
    expect(() =>
      reportingFaultyEdges([handle('edge', 3)], () => {
        throw original;
      })
    ).toThrow(original);
    expect(faultyEdgeIndexesOf(original)).toBeUndefined();
  });
});
