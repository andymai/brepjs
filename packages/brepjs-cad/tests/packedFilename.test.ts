import { describe, it, expect } from 'vitest';
import { packedFilename } from '../scripts/packedFilename.js';

const entry = { name: 'brepjs-cad', filename: 'brepjs-cad-1.2.3.tgz' };

describe('packedFilename', () => {
  it('reads the array that npm 11 prints', () => {
    expect(packedFilename(JSON.stringify([entry]))).toBe('brepjs-cad-1.2.3.tgz');
  });

  it('reads the object keyed by package name that npm 12 prints', () => {
    expect(packedFilename(JSON.stringify({ 'brepjs-cad': entry }))).toBe('brepjs-cad-1.2.3.tgz');
  });

  it.each(['[]', '{}', '[{"name":"brepjs-cad"}]'])('throws for %s', (payload) => {
    expect(() => packedFilename(payload)).toThrow('no tarball filename');
  });
});
