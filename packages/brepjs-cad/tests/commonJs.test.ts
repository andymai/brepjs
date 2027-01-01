import { resolve } from 'node:path';
import { build, type Rolldown } from 'vite';
import { expect, it } from 'vitest';

it('builds the commands only as ES modules, and the library also as CommonJS', async () => {
  const outputs = (await build({
    root: resolve(import.meta.dirname, '..'),
    logLevel: 'silent',
    build: { write: false, rollupOptions: { external: ['brepjs-viewer'] } },
  })) as Rolldown.RolldownOutput[];
  const entries = outputs
    .flatMap(({ output }) => output)
    .filter((file) => file.type === 'chunk' && file.isEntry)
    .map((file) => file.fileName);

  expect(entries.filter((name) => name.endsWith('.cjs'))).toEqual(['brepjs-cad.cjs']);
  expect(entries).toContain('brepjs-cad.js');
  expect(entries).toContain('cli/main.js');
  expect(entries).toContain('mcp/server.js');
});
