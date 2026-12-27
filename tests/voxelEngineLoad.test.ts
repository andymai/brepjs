import { describe, expect, it } from 'vitest';
import { loadVoxelEngine } from 'brepjs-voxel';

describe('loadVoxelEngine', () => {
  it('gives calls that overlap the same engine', async () => {
    const [first, second] = await Promise.all([loadVoxelEngine(), loadVoxelEngine()]);
    expect(first === second).toBe(true);
    expect(await loadVoxelEngine()).toBe(first);
  });
});
