// @vitest-environment node
/**
 * Manifold compound ownership: a one-operand makeCompound or sewAndSolidify must
 * return a native solid of its own.
 *
 * The adapter's dispose() frees `handle.manifold`. Sketches.extrude compounds its
 * parts and then disposes them, so an identity result for a single profile hands
 * back a solid that is already freed ("Cannot pass deleted object as a pointer of
 * type Manifold" on the next operation).
 */
import { describe, it, beforeAll, expect } from 'vitest';
import { initKernel, initOCCT } from './setup.js';
import {
  Sketches,
  box,
  compound,
  getKernel,
  mesh,
  sketchRectangle,
  translate,
  withKernel,
} from '@/index.js';
import type { AnyShape } from '@/index.js';

beforeAll(async () => {
  await initOCCT();
  await initKernel('manifold');
}, 60_000);

function vertexCount(shape: AnyShape): number {
  return mesh(shape).vertices.length;
}

describe('manifold compound ownership', () => {
  it('extrudes a single profile into a usable solid', () => {
    withKernel('manifold', () => {
      const solid = new Sketches([sketchRectangle(10, 10)]).extrude(5);
      const moved = translate(solid, [1, 0, 0]);
      expect(vertexCount(moved)).toBeGreaterThan(0);
      moved.delete();
      solid.delete();
    });
  });

  it('combines the face of a single profile', () => {
    withKernel('manifold', () => {
      const faces = new Sketches([sketchRectangle(10, 10)]).faces();
      expect(faces).toBeTruthy();
      faces.delete();
    });
  });

  it('keeps a one-member compound usable after its member is disposed', () => {
    withKernel('manifold', () => {
      const member = box(10, 10, 10);
      const group = compound([member]);
      member.delete();
      expect(vertexCount(group)).toBeGreaterThan(0);
      group.delete();
    });
  });

  it('keeps the member usable after a one-member compound is disposed', () => {
    withKernel('manifold', () => {
      const member = box(10, 10, 10);
      const group = compound([member]);
      group.delete();
      expect(vertexCount(member)).toBeGreaterThan(0);
      member.delete();
    });
  });

  it('returns a solid of its own from sewAndSolidify', () => {
    withKernel('manifold', () => {
      const kernel = getKernel();
      const source = box(10, 10, 10);
      const sewn = kernel.sewAndSolidify([source.wrapped], 1e-6);
      kernel.dispose(sewn);
      expect(vertexCount(source)).toBeGreaterThan(0);
      source.delete();
    });
  });
});
