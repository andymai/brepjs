// Node's synchronous hook covers both ESM imports and CommonJS require.
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const commonjs = process.argv[2] === 'cjs';
const load = commonjs ? require : (name) => import(name);
const ts = await import('typescript');
const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), 'node_modules/brepjs-bim'));
for (const suffix of ['', '/authoring', '/ifc', '/families', '/ids', '/bcf', '/cobie']) {
  const spec = 'brepjs-bim' + suffix;
  const mode = commonjs ? ts.ModuleKind.CommonJS : ts.ModuleKind.ESNext;
  const consumer = join(dirname(root), '..', commonjs ? 'consumer.cts' : 'consumer.mts');
  const declaration = ts.resolveModuleName(
    spec,
    consumer,
    { moduleResolution: ts.ModuleResolutionKind.NodeNext },
    ts.sys,
    undefined,
    undefined,
    mode
  ).resolvedModule;
  assert(declaration && realpathSync(declaration.resolvedFileName).startsWith(root + sep), spec);
  const target = commonjs ? require.resolve(spec) : fileURLToPath(import.meta.resolve(spec));
  assert(realpathSync(target).startsWith(root + sep), spec);
  assert(target.endsWith(commonjs ? '.cjs' : '.js'), spec);
}
const attempts = [];
registerHooks({
  resolve(name, ctx, next) {
    if (/^(web-ifc|brepjs-families)(\/|$)/.test(name)) {
      attempts.push(name);
      throw Error('Blocked adapter dependency ' + name);
    }
    return next(name, ctx);
  },
});
await assert.rejects(async () => load('web-ifc'), /Blocked adapter dependency/);
assert.deepEqual(attempts.splice(0), ['web-ifc']);
const bim = await load('brepjs-bim');
using doc = new bim.BimDocument();
assert.equal(doc.init({ name: 'Packed document' }).ok, true);
for (const moved of [
  'authoring',
  'fromIfc',
  'toIfc',
  'familiesToBim',
  'parseIdsXml',
  'parseBcfFiles',
  'deriveCobieModel',
])
  assert(!(moved in bim));
assert.deepEqual(attempts, []);
