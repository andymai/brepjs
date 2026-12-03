import type * as preview from '../src/preview/evaluate.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const MISSING = "IFC export needs 'brepjs-bim' installed in this project";

async function load() {
  return import('../src/session/bim.js');
}

describe('importBim', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('../src/preview/evaluate.js');
  });

  it('returns the installed brepjs-bim when it has the document API', async () => {
    const { importBim } = await load();
    const loaded = await importBim(process.cwd(), MISSING);
    expect(loaded.ok).toBe(true);
  });

  it('tries the cwd installation when a project adapter fails to import', async () => {
    vi.doMock('../src/preview/evaluate.js', async (importOriginal) => {
      const original = await importOriginal<typeof preview>();
      return {
        resolveProjectPackageEntry: (name: string, from: string, subpath?: '.' | `./${string}`) =>
          from === '/broken/project.ts'
            ? '/missing/adapter.js'
            : original.resolveProjectPackageEntry(name, from, subpath),
      };
    });
    const { importBim } = await load();
    expect((await importBim('/broken/project.ts', MISSING)).ok).toBe(true);
  });

  it('reports BIM_OUTDATED for a brepjs-bim with missing adapter subpaths', async () => {
    vi.doMock('../src/preview/evaluate.js', () => ({
      resolveProjectPackageEntry: (_name: string, _from: string, subpath?: string) =>
        subpath ? undefined : '/old/dist/index.js',
    }));
    const { importBim, MIN_BIM_VERSION } = await load();
    const loaded = await importBim(process.cwd(), MISSING);
    expect(loaded).toEqual({
      ok: false,
      code: 'BIM_OUTDATED',
      message: expect.stringContaining(`brepjs-bim ${MIN_BIM_VERSION} or later`) as unknown,
    });
  });

  it('reports the import error when every installed brepjs-bim fails to load', async () => {
    vi.doMock('../src/preview/evaluate.js', () => ({
      resolveProjectPackageEntry: () => '/missing/adapter.js',
    }));
    const { importBim } = await load();
    expect(await importBim('/broken/project.ts', MISSING)).toEqual({
      ok: false,
      code: 'BIM_LOAD_FAILED',
      message: expect.stringMatching(
        /^brepjs-bim is installed but failed to load: .*\/missing\/adapter\.js/
      ) as unknown,
    });
  });

  it('reports BIM_MISSING with the caller message when brepjs-bim does not resolve', async () => {
    vi.doMock('../src/preview/evaluate.js', () => ({
      resolveProjectPackageEntry: () => undefined,
    }));
    const { importBim } = await load();
    expect(await importBim(process.cwd(), MISSING)).toEqual({
      ok: false,
      code: 'BIM_MISSING',
      message: MISSING,
    });
  });
});
