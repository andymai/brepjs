import { describe, expect, it, vi } from 'vitest';
import { isAbsolute, join } from 'node:path';
import { existsSync } from 'node:fs';
import { initManifold } from 'brepjs-manifold';

describe('initManifold', () => {
  it('passes the native filename and prefix to a custom locator and caches the initialized module', async () => {
    const calls: Array<{ path: string; prefix: string }> = [];
    const wasm = await initManifold({
      locateFile(path, prefix) {
        calls.push({ path, prefix });
        return join(prefix, path);
      },
    });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    if (call === undefined) throw new Error('Native loader did not invoke the locator');
    expect(call.path).toBe('manifold.wasm');
    expect(isAbsolute(call.prefix)).toBe(true);
    expect(existsSync(join(call.prefix, call.path))).toBe(true);
    const cube = wasm.Manifold.cube([1, 2, 3]);
    try {
      expect(cube.volume()).toBeCloseTo(6, 10);
    } finally {
      cube.delete();
    }
    expect(await initManifold()).toBe(wasm);
  });

  it('gives calls that overlap the same module, and loads again after a failure', async () => {
    vi.resetModules();
    const fresh = await import('brepjs-manifold');
    const offline = () => {
      throw new Error('offline');
    };
    await expect(fresh.initManifold({ locateFile: offline })).rejects.toThrow('offline');

    const [first, second] = await Promise.all([fresh.initManifold(), fresh.initManifold()]);
    expect(first === second).toBe(true);
  });
});
