import { describe, it, expect, onTestFinished } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgRoot = fileURLToPath(new URL('..', import.meta.url));

function push(json: string) {
  const dir = mkdtempSync(join(tmpdir(), 'brepjs-cad-push-'));
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const file = join(dir, 'card.json');
  writeFileSync(file, json);
  const env = { ...process.env };
  delete env['LANGFUSE_PUBLIC_KEY'];
  delete env['LANGFUSE_SECRET_KEY'];
  return spawnSync('npx', ['tsx', 'bench/pushScorecard.ts', file], {
    cwd: pkgRoot,
    encoding: 'utf8',
    env,
  });
}

describe('pushScorecard', () => {
  it.each(['{}', 'null', '{"results":3}'])('rejects %s, which has no results list', (json) => {
    const run = push(json);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('has no "results" array');
  });

  it('accepts a scorecard', () => {
    const run = push('{"model":"m","brepjsVersion":"0.0.0","date":"2026-01-01","results":[]}');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('no LANGFUSE_* keys set');
  });
});
