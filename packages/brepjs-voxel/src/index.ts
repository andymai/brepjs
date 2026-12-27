import initWasm, * as wasm from 'brepjs-voxel-wasm';

/**
 * The wasm surface re-exposed to consumers, derived directly from the
 * `brepjs-voxel-wasm` generated types so it tracks the artifact and cannot
 * drift. Structurally matches `VoxelEngine` in `brepjs`, so the loaded engine
 * can be passed straight to `initVoxel()` with no adapter.
 */
export type VoxelEngine = Pick<
  typeof import('brepjs-voxel-wasm'),
  | 'winding_numbers'
  | 'points_inside'
  | 'repair_mesh'
  | 'lattice_infill'
  | 'tpms_box'
  | 'offset_mesh'
  | 'shell_mesh'
  | 'voxel_boolean'
  | 'VoxelField'
  | 'Sdf'
  | 'ScalarField'
  | 'version'
>;

let engine: Promise<VoxelEngine> | null = null;

/**
 * Load and instantiate the brepjs-voxel-wasm engine for the current environment.
 *
 * Browser: the wasm is fetched relative to the module URL. Node: the bytes are
 * read from the resolved package path, because wasm-bindgen's `web` target
 * cannot `fetch` a `file://` URL.
 *
 * Idempotent — repeated calls return the same engine, and so do calls that
 * overlap. A call after a failed load tries again.
 */
export function loadVoxelEngine(): Promise<VoxelEngine> {
  engine ??= instantiate().catch((e: unknown) => {
    engine = null;
    throw e;
  });
  return engine;
}

async function instantiate(): Promise<VoxelEngine> {
  const isNode = typeof process !== 'undefined' && process.versions?.node != null;
  if (isNode) {
    const { createRequire } = await import('node:module');
    const { readFile } = await import('node:fs/promises');
    const require = createRequire(import.meta.url);
    const wasmPath = require.resolve('brepjs-voxel-wasm/index_bg.wasm');
    const bytes = await readFile(wasmPath);
    await initWasm({ module_or_path: bytes });
  } else {
    await initWasm();
  }

  // The wasm-bindgen module functions operate on the instantiated singleton;
  // referencing them directly (no `this`) yields a clean VoxelEngine.
  return {
    winding_numbers: wasm.winding_numbers,
    points_inside: wasm.points_inside,
    repair_mesh: wasm.repair_mesh,
    lattice_infill: wasm.lattice_infill,
    tpms_box: wasm.tpms_box,
    offset_mesh: wasm.offset_mesh,
    shell_mesh: wasm.shell_mesh,
    voxel_boolean: wasm.voxel_boolean,
    VoxelField: wasm.VoxelField,
    Sdf: wasm.Sdf,
    ScalarField: wasm.ScalarField,
    version: wasm.version,
  };
}
