// Build the checkout. Only tarballs and the consumer programs cross into the install.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const scripts = import.meta.dirname;
const output = resolve(process.argv[2] || 'exchange');
const profiles = { bridge: 'esm', building: 'cjs', members: 'esm' };
const selected = process.argv[3] ? [process.argv[3]] : Object.keys(profiles);
for (const name of selected) assert(Object.hasOwn(profiles, name), 'Unknown fixture ' + name);
const changes = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
assert.equal(changes.trim(), '', 'Qualify from a clean checkout before packing exchange artifacts');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const consumer = mkdtempSync(join(realpathSync(tmpdir()), 'bim-consumer-'));
assert(!consumer.startsWith(realpathSync(root) + '/'));
mkdirSync(output, { recursive: true });
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const version = (name) => json(join(root, 'node_modules', name, 'package.json')).version;
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/^npm_config_|^NODE_PATH$|^NODE_OPTIONS$/i.test(key)
  )
);
const run = (bin, args, cwd = consumer) => execFileSync(bin, args, { cwd, env, stdio: 'inherit' });
try {
  run('npm', ['run', 'build'], root);
  run('npm', ['run', 'build', '-w', 'brepjs-families', '-w', 'brepjs-bim'], root);
  const files = ['.', 'packages/brepjs-families', 'packages/brepjs-bim'].map((pkg) => {
    const dest = pkg.endsWith('brepjs-bim') ? output : consumer;
    run(
      'npm',
      [
        'pack',
        '--pack-destination',
        dest,
        ...(pkg === '.' ? [] : ['--workspace=' + basename(pkg)]),
      ],
      root
    );
    const manifest = json(join(root, pkg, 'package.json'));
    return join(dest, manifest.name + '-' + manifest.version + '.tgz');
  });
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  run('npm', [
    'install',
    '--no-audit',
    '--no-fund',
    ...files,
    'typescript-floor@npm:typescript@5.8.3',
    // Use Node 24 declarations compatible with both tested TypeScript versions.
    '@types/node@24.10.0',
    ...['occt-wasm', 'web-ifc', 'typescript'].map((name) => name + '@' + version(name)),
  ]);
  const tarball = basename(files[2]);
  const integrity =
    'sha512-' + createHash('sha512').update(readFileSync(files[2])).digest('base64');
  const installed = json(join(consumer, 'package-lock.json')).packages['node_modules/brepjs-bim'];
  assert.equal(installed.integrity, integrity);
  assert.equal(
    realpathSync(join(consumer, 'node_modules/brepjs-bim')),
    join(consumer, 'node_modules/brepjs-bim')
  );

  writeFileSync(
    join(output, 'packed-bim.json'),
    JSON.stringify({ commit, tarball, integrity }, null, 2)
  );
  for (const file of ['document.mjs', 'consumer.mts'])
    copyFileSync(join(scripts, 'packed', file), join(consumer, file));
  copyFileSync(join(consumer, 'consumer.mts'), join(consumer, 'consumer.cts'));
  for (const compiler of ['typescript-floor', 'typescript'])
    run(process.execPath, [
      join(consumer, 'node_modules', compiler, 'bin/tsc'),
      '--target',
      'esnext',
      '--module',
      'NodeNext',
      '--strict',
      '--types',
      'node',
      '--skipLibCheck',
      'false',
      'consumer.mts',
      'consumer.cts',
    ]);
  for (const [format, file] of [
    ['esm', 'consumer.mjs'],
    ['cjs', 'consumer.cjs'],
  ]) {
    run(process.execPath, ['document.mjs', format]);
    run(process.execPath, [file]);
  }
  copyFileSync(
    join(scripts, 'generateExchangeFixtures.mjs'),
    join(consumer, 'generateExchangeFixtures.mjs')
  );
  for (const name of selected)
    run(process.execPath, ['generateExchangeFixtures.mjs', output, name, profiles[name]]);
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
