import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  cylinder,
  drawFaceOutline,
  drawProjection,
  drawRectangle,
  faceGeomType,
  getFaces,
  measureArea,
  unwrap,
  type Sketch,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('drawFaceOutline', () => {
  it('gives a circle that offset can use', () => {
    using rod = cylinder(5, 10);
    const ends = getFaces(rod).filter((f) => faceGeomType(f) === 'PLANE');
    expect(ends).toHaveLength(2);
    for (const end of ends) {
      const sketch = drawFaceOutline(end).offset(1).sketchOnPlane() as Sketch;
      expect(unwrap(measureArea(sketch.face()))).toBeCloseTo(36 * Math.PI, 6);
    }
  });

  it('keeps the round corners of a face as arcs', () => {
    const plate = drawRectangle(20, 10).fillet(3).sketchOnPlane() as Sketch;
    const outline = drawFaceOutline(plate.face());
    expect(outline.toSVGPaths().join(' ').match(/A/g)).toHaveLength(4);
  });

  it('lets the kernel make the curve when the plane coordinates do not keep distances', () => {
    const face = (drawRectangle(20, 10).sketchOnPlane() as Sketch).face();
    const kernel = getKernel();
    const uvFromPoint = kernel.uvFromPoint.bind(kernel);
    vi.spyOn(kernel, 'uvFromPoint').mockImplementation((shape, point) => {
      const uv = uvFromPoint(shape, point);
      return uv && [uv[0] / 2, uv[1] / 2];
    });
    const extract = vi.spyOn(kernel, 'extractCurve2dFromEdge');

    drawFaceOutline(face);

    expect(extract).toHaveBeenCalledTimes(4);
  });
});

describe('drawProjection', () => {
  it('keeps the lines of a box', () => {
    using block = box(10, 20, 30);
    const { visible } = drawProjection(block, 'front');
    const commands = visible.toSVGPaths().join(' ').match(/[A-Z]/g);
    expect(new Set(commands)).toEqual(new Set(['M', 'L']));
  });
});
