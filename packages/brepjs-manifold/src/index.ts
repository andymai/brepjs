import Module from 'manifold-3d';
import type { ManifoldToplevel } from 'manifold-3d';

export interface InitManifoldOptions {
  locateFile?: (path: string, prefix: string) => string;
}

let manifold: Promise<ManifoldToplevel> | null = null;

export function initManifold(options?: InitManifoldOptions): Promise<ManifoldToplevel> {
  manifold ??= instantiate(options).catch((e: unknown) => {
    manifold = null;
    throw e;
  });
  return manifold;
}

async function instantiate(options?: InitManifoldOptions): Promise<ManifoldToplevel> {
  const locateFile = options?.locateFile;
  const wasm = await Module(
    locateFile
      ? { locateFile: (path = 'manifold.wasm', prefix = '') => locateFile(path, prefix) }
      : undefined
  );
  wasm.setup();
  return wasm;
}
