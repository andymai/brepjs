import { defineConfig, type Plugin } from 'vite';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';
import { copyFileSync, mkdirSync } from 'node:fs';

// The resolve hook must ship as a hand-authored ESM file (not bundled): node:module's
// `register` loads it as an off-thread loader, so it has to stay a clean standalone module.
function copyResolveHook() {
  return {
    name: 'copy-brepjs-resolve-hook',
    closeBundle() {
      const outDir = resolve(import.meta.dirname, 'dist/loader');
      mkdirSync(outDir, { recursive: true });
      copyFileSync(
        resolve(import.meta.dirname, 'src/loader/brepjsResolve.mjs'),
        resolve(outDir, 'brepjsResolve.mjs')
      );
    },
  };
}

// `exports` has a CommonJS file only for the library. The commands and the workers must find their
// own path, and `import.meta.url` is empty in CommonJS, so a CommonJS copy of them does not work.
function commonJsOnlyForLibrary(): Plugin {
  return {
    name: 'commonjs-only-for-library',
    generateBundle({ format }, bundle) {
      if (format !== 'cjs') return;
      const used = new Set<string>();
      const use = (name: string) => {
        const file = bundle[name];
        if (file?.type !== 'chunk' || used.has(name)) return;
        used.add(name);
        [...file.imports, ...file.dynamicImports].forEach(use);
      };
      use('brepjs-cad.cjs');
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type === 'chunk' && !used.has(name)) delete bundle[name];
      }
    },
  };
}

export default defineConfig({
  plugins: [
    dts({ rollupTypes: false, compilerOptions: { declarationMap: false } }),
    copyResolveHook(),
    commonJsOnlyForLibrary(),
  ],
  build: {
    target: 'es2022',
    minify: false,
    lib: {
      entry: {
        'brepjs-cad': resolve(import.meta.dirname, 'src/index.ts'),
        'cli/main': resolve(import.meta.dirname, 'src/cli/main.ts'),
        // Pinned so the CLI's dynamic imports land on stable dist/snapshot/*.js paths
        // (preserves the ../../viewer/dist sibling-depth invariant static.ts relies on).
        'snapshot/static': resolve(import.meta.dirname, 'src/snapshot/static.ts'),
        'snapshot/registry': resolve(import.meta.dirname, 'src/snapshot/registry.ts'),
        'snapshot/shoot': resolve(import.meta.dirname, 'src/snapshot/shoot.ts'),
        'snapshot/serve': resolve(import.meta.dirname, 'src/snapshot/serve.ts'),
        'preview/preview': resolve(import.meta.dirname, 'src/preview/preview.ts'),
        'export3dm/export3dm': resolve(import.meta.dirname, 'src/export3dm/export3dm.ts'),
        'mcp/server': resolve(import.meta.dirname, 'src/mcp/server.ts'),
        // Forked by the MCP server at this fixed path (see session/workerClient.ts).
        'session/worker': resolve(import.meta.dirname, 'src/session/worker.ts'),
      },
      formats: ['es', 'cjs'],
    },
    rollupOptions: {
      external: [
        'brepjs',
        // Resolved at runtime from the USER's project (preview element trees); never bundled.
        'brepjs-families',
        // Same for IFC sessions: resolved from the user's project, never bundled.
        /^brepjs-bim(?:\/|$)/,
        'occt-wasm',
        'commander',
        'puppeteer',
        'rhino3dm',
        'typescript',
        /^@modelcontextprotocol\/sdk/,
        // Optional MCP telemetry — kept external so src/mcp/telemetry.ts can dynamic-import them at
        // runtime and gracefully no-op when they're absent (the shipped MCP never hard-requires them).
        /^@langfuse\//,
        /^@opentelemetry\//,
        /^node:/,
      ],
    },
  },
});
