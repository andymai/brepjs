import { defineConfig, parseSync, Visitor, type Plugin } from 'vite';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';

/** Leave out the comments that only the coverage tool reads. */
const withoutCoverageComments: Plugin = {
  name: 'without-coverage-comments',
  transform: (code) => ({ code: code.replace(/\/\* v8 ignore .*?\*\//gs, ''), map: null }),
};

/**
 * Remove the tabs at the start of each line, because the printer of the bundler has no option for
 * this. A template literal keeps its tabs: they are part of a string. The bundler prints the code
 * again after `renderChunk`, so this must be `generateBundle`.
 */
const withoutIndentation: Plugin = {
  name: 'without-indentation',
  generateBundle({ sourcemap }, bundle) {
    // The positions in a source map count the tabs.
    if (sourcemap) return;
    for (const file of Object.values(bundle)) {
      if (file.type !== 'chunk') continue;
      const texts: { start: number; end: number }[] = [];
      new Visitor({ TemplateElement: ({ start, end }) => void texts.push({ start, end }) }).visit(
        parseSync(file.fileName, file.code, { lang: 'js' }).program
      );
      file.code = file.code.replace(/^\t+/gm, (tabs, at: number) =>
        texts.some(({ start, end }) => start <= at && at < end) ? tabs : ''
      );
    }
  },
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
    withoutIndentation,
    ...(mode === 'cjs'
      ? []
      : [dts({ rollupTypes: false, compilerOptions: { declarationMap: false } })]),
  ],
  build: {
    emptyOutDir: mode !== 'cjs',
    target: 'es2022',
    // The published files keep their names and line breaks. Only the indentation is left out, and an
    // app minifies them in its own build.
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
