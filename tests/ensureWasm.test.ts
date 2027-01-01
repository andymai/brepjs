import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';

const script = resolve(dirname(fileURLToPath(import.meta.url)), '../scripts/ensure-wasm.sh');
const SRC = 'packages/brepjs-opencascade/src';

let root = '';

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** Put a command in front of the real one. The commands log each download. */
function fake(name: string, body: string): void {
  write(`bin/${name}`, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(join(root, 'bin', name), 0o755);
}

/** An npm that has these versions. The last one is the latest. */
function publish(...versions: string[]): void {
  fake(
    'npm',
    `spec="\${2#brepjs-opencascade}"; spec="\${spec#@}"
case "$spec" in '' | latest) spec=${versions.at(-1) ?? 'none'} ;; esac
case " ${versions.join(' ')} " in *" $spec "*) ;; *) exit 1 ;; esac
[ "$3" = version ] && echo "$spec" || echo "https://npm.test/$spec.tgz"`
  );
}

function run(exitCode = 0): string {
  const PATH = `${join(root, 'bin')}:${process.env['PATH']}`;
  const env = { ...process.env, PATH, ROOT: root };
  const { status, stdout, stderr } = spawnSync('bash', [script], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  expect(status, stderr).toBe(exitCode);
  return stdout;
}

const read = (path: string): string => readFileSync(join(root, path), 'utf8').trim();
const downloads = (): string[] => read('downloads').split('\n').filter(Boolean);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'brepjs-ensure-wasm-'));
  write('packages/brepjs-opencascade/package.json', '{ "version": "0.16.0" }');
  write(`${SRC}/keep`, '');
  write('downloads', '');
  fake(
    'curl',
    `v=$(basename "$2" .tgz); echo "$v" >> "$ROOT/downloads"
mkdir -p "$ROOT/tar/package/src"; echo "$v" | tee "$ROOT/tar/package/src/brepjs_single."{js,wasm} > /dev/null
tar -czf "$4" -C "$ROOT/tar" package`
  );
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it('records the version of the files that it downloaded, and downloads them one time', () => {
  publish('0.15.5', '0.15.6');
  expect(run()).toContain('npm does not have brepjs-opencascade@0.16.0');
  expect(read(`${SRC}/.wasm-version`)).toBe('0.15.6');
  expect(run()).toContain('npm does not have brepjs-opencascade@0.16.0');
  expect(downloads()).toEqual(['0.15.6']);
});

it('replaces the files when npm gets the version of package.json', () => {
  publish('0.15.6');
  run();
  publish('0.15.6', '0.16.0');
  expect(run()).not.toContain('npm does not have');
  expect(read(`${SRC}/brepjs_single.js`)).toBe('0.16.0');
  expect(read(`${SRC}/.wasm-version`)).toBe('0.16.0');
});

it('keeps the files when npm does not answer', () => {
  publish('0.15.6');
  run();
  publish();
  expect(run()).toContain('stay at v0.15.6');
  expect(downloads()).toEqual(['0.15.6']);
});

it('fails when there are no files and npm does not answer', () => {
  publish();
  expect(run(1)).toContain('Failed to find brepjs-opencascade@0.16.0');
});

it('does not name a version of package.json that it cannot read', () => {
  write('packages/brepjs-opencascade/package.json', '');
  publish('0.15.6');
  expect(run()).not.toContain('npm does not have');
  expect(read(`${SRC}/.wasm-version`)).toBe('0.15.6');
});
