import { describe, expect, it } from 'vitest';
import * as brepjs from '@/index.js';
import * as core from '@/core.js';
import { castResultShape } from '@/core/shapeTypes.js';

describe('public cast exports', () => {
  it('exports castResultShape from brepjs and brepjs/core', () => {
    expect(brepjs.castResultShape).toBe(castResultShape);
    expect(core.castResultShape).toBe(castResultShape);
  });
});
