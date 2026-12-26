import { defineConfig, type Plugin } from 'vite';
import dts from 'vite-plugin-dts';

const entries = ['index', 'authoring', 'ifc', 'families', 'ids/index', 'bcf/index', 'cobie/index'];

function documentBoundary(): Plugin {
  return {
    name: 'bim-document-boundary',
    generateBundle(_options, bundle) {
      // Follow shared chunks as well as the entry itself in both module formats.
      const visited = new Set<string>();
      const visit = (file: string) => {
        if (visited.has(file)) return;
        visited.add(file);
        const chunk = bundle[file];
        if (chunk?.type !== 'chunk') return;
        for (const id of Object.keys(chunk.modules)) {
          if (
            /\/(?:web-ifc|brepjs-families)\//.test(id) ||
            /\/brepjs-bim\/src\/(?:families|ifcRuntime|ifc-writer\/|serialize\/|import\/)/.test(id)
          )
            this.error(`Document entry includes adapter module ${id}`);
        }
        for (const imported of [...chunk.imports, ...chunk.dynamicImports]) {
          if (/^(?:web-ifc|brepjs-families)(?:\/|$)/.test(imported))
            this.error(`Document entry imports ${imported}`);
          visit(imported);
        }
      };
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry && chunk.name === 'brepjs-bim')
          visit(chunk.fileName);
      }
    },
  };
}

export default defineConfig({
  plugins: [
    dts({ rollupTypes: false, compilerOptions: { declarationMap: false } }),
    documentBoundary(),
  ],
  build: {
    target: 'es2022',
    minify: false,
    lib: {
      entry: Object.fromEntries(
        entries.map((name) => [
          name === 'index' ? 'brepjs-bim' : name.split('/')[0],
          'src/' + name + '.ts',
        ])
      ),
      formats: ['es', 'cjs'],
    },
    rollupOptions: {
      external: ['brepjs', 'brepjs-families', 'brepjs-families/identity', 'web-ifc', 'zod'],
    },
  },
});
