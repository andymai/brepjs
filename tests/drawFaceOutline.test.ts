import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from './setup.js';
import {
  cylinder,
  drawFaceOutline,
  drawRectangle,
  faceGeomType,
  getFaces,
  measureArea,
  unwrap,
  type Sketch,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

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
});
