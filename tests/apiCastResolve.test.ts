/**
 * Coverage for the thin public helpers resolve3D (Shapeable→Shape3D) and
 * castShape3D (raw kernel shape→branded AnyShape). Neither is exercised by
 * existing suites beyond the export-name check in public-api-types.test.ts.
 */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initKernel } from './setup.js';
import { box, getKernel, resolve3D, castShape3D, isSolid } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('resolve3D', () => {
  it('returns the underlying Shape3D for a raw solid handle', () => {
    const solid = box(2, 3, 4);
    const resolved = resolve3D(solid);
    expect(isSolid(resolved)).toBe(true);
  });
});

describe('castShape3D', () => {
  it('brands a raw kernel shape back into a Solid handle', () => {
    const solid = box(2, 3, 4);
    const cast = castShape3D(solid.wrapped);
    expect(isSolid(cast)).toBe(true);
  });

  it('keeps the type, so a type check does not call the kernel', () => {
    using solid = box(2, 3, 4);
    using cast = castShape3D(getKernel().copyShape(solid.wrapped));
    using shapeType = vi.spyOn(getKernel(), 'shapeType');
    expect(isSolid(cast)).toBe(true);
    expect(shapeType).not.toHaveBeenCalled();
  });
});
