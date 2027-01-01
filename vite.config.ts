import { defineConfig, type Plugin } from 'vite';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';

/** Leave out the comments that only the coverage tool reads. */
const withoutCoverageComments: Plugin = {
  name: 'without-coverage-comments',
  transform: (code) => ({ code: code.replace(/\/\* v8 ignore .*?\*\//gs, ''), map: null }),
};

// flatbush has no CommonJS build. A bundled copy keeps `require('brepjs')` working in tools that
// cannot load an ES module with `require()`. `external` is the same for all formats of one build,
// so `npm run build` makes each format with its own mode. Without a mode, one build makes both.
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    withoutCoverageComments,
    ...(mode === 'cjs'
      ? []
      : [dts({ rollupTypes: false, compilerOptions: { declarationMap: false } })]),
  ],
  build: {
    emptyOutDir: mode !== 'cjs',
    target: 'es2022',
    // minify: false — library convention; consumers handle minification in their own build
    minify: false,
    lib: {
      entry: {
        brepjs: resolve(import.meta.dirname, 'src/index.ts'),
        core: resolve(import.meta.dirname, 'src/core.ts'),
        result: resolve(import.meta.dirname, 'src/result.ts'),
        vectors: resolve(import.meta.dirname, 'src/vectors.ts'),
        topology: resolve(import.meta.dirname, 'src/topology.ts'),
        operations: resolve(import.meta.dirname, 'src/operations.ts'),
        '2d': resolve(import.meta.dirname, 'src/2d.ts'),
        sketching: resolve(import.meta.dirname, 'src/sketching.ts'),
        text: resolve(import.meta.dirname, 'src/text.ts'),
        projection: resolve(import.meta.dirname, 'src/projection.ts'),
        query: resolve(import.meta.dirname, 'src/query.ts'),
        measurement: resolve(import.meta.dirname, 'src/measurement.ts'),
        io: resolve(import.meta.dirname, 'src/io.ts'),
        worker: resolve(import.meta.dirname, 'src/worker.ts'),
        shapeRef: resolve(import.meta.dirname, 'src/shapeRef.ts'),
        'kernel/occtWasm/occtWasmAdapter': resolve(
          import.meta.dirname,
          'src/kernel/occtWasm/occtWasmAdapter.ts'
        ),
      },
      formats: mode === 'es' || mode === 'cjs' ? [mode] : ['es', 'cjs'],
    },
    rollupOptions: {
      // The default writes a line with the path of each module into the published files.
      experimental: { attachDebugInfo: 'none' },
      external: [
        'brepjs-opencascade',
        'occt-wasm',
        'opentype.js',
        ...(mode === 'es' ? ['flatbush'] : []),
      ],
      output: {
        comments: { legal: true, annotation: true, jsdoc: false },
      },
    },
  },
}));
