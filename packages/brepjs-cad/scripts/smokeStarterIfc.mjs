// Run from the freshly installed starter after its export:ifc script.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const cad = resolve('node_modules/brepjs-cad');
const { bin } = JSON.parse(readFileSync(resolve(cad, 'package.json'), 'utf8'));
const client = new Client({ name: 'starter-smoke', version: '1' });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve(cad, bin['brep-mcp'])],
      cwd: process.cwd(),
    })
  );
  const result = await client.callTool({
    name: 'open_model',
    arguments: { path: resolve('dist/model.ifc') },
  });
  const [item] = result.content;
  assert.equal(item.type, 'text');
  const opened = JSON.parse(item.text);
  assert.equal(opened.ok, true, item.text);
  assert.equal(opened.byCategory.WALL, 1);
} finally {
  await client.close();
}
