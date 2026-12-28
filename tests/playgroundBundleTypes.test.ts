import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { bundleTypes } from '../apps/playground/scripts/bundleTypes.js';

it('finds the declarations when the entry path has backslashes, as on Windows', () => {
  const dist = mkdtempSync(join(tmpdir(), 'bundle-types-'));
  try {
    const entry = join(dist, 'index.d.ts');
    mkdirSync(join(dist, 'csg'));
    writeFileSync(join(dist, 'csg/index.d.ts'), 'export interface Part {}');
    writeFileSync(entry, `export * as csg from './csg/index.js';\nexport interface Part {}`);
    const types = bundleTypes(entry.replaceAll('/', '\\'), 'csg');
    expect(types).toEqual(bundleTypes(entry, 'csg'));
    expect(types.namespace.exports).toEqual(['type Part']);
  } finally {
    rmSync(dist, { recursive: true });
  }
});
