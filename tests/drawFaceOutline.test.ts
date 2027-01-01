import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import {
  box,
  curveEndPoint,
  curveStartPoint,
  cut,
  cylinder,
  draw,
  drawFaceOutline,
  drawProjection,
  drawRectangle,
  faceGeomType,
  getEdges,
  getFaces,
  getOrientation,
  measureArea,
  normalAt,
  translate,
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

describe.skipIf(shouldSkipSuite('drawFaceOutline.exactCurves'))('drawFaceOutline', () => {
  it('gives a circle that offset can use', () => {
    using rod = cylinder(5, 10);
    const ends = getFaces(rod).filter((f) => faceGeomType(f) === 'PLANE');
    expect(ends).toHaveLength(2);
    for (const end of ends) {
      const sketch = drawFaceOutline(end).offset(1).sketchOnPlane() as Sketch;
      expect(unwrap(measureArea(sketch.face()))).toBeCloseTo(36 * Math.PI, 6);
    }
  });

  it('keeps the outline in one piece when two faces use an edge in opposite directions', () => {
    using block = box(20, 20, 5);
    using tool = cylinder(6, 20, { at: [20, 10, -5] });
    using plate = unwrap(cut(block, tool));
    const ends = getFaces(plate).filter((f) => Math.abs(normalAt(f)[2]) > 0.9);
    expect(ends).toHaveLength(2);
    for (const end of ends) {
      const sketch = drawFaceOutline(end).sketchOnPlane() as Sketch;
      using outline = sketch.face();
      expect(unwrap(measureArea(outline))).toBeCloseTo(400 - 18 * Math.PI, 6);
      sketch.delete();
    }
  });

  it('gives each edge of a face its direction in the outline', () => {
    using block = box(10, 20, 30);
    for (const face of getFaces(block)) {
      const starts = getEdges(face).map((edge) =>
        (getOrientation(edge) === 'forward' ? curveStartPoint(edge) : curveEndPoint(edge)).join()
      );
      expect(new Set(starts).size).toBe(4);
    }
  });

  it('keeps the round corners of a face as arcs', () => {
    const plate = drawRectangle(20, 10).fillet(3).sketchOnPlane() as Sketch;
    const outline = drawFaceOutline(plate.face());
    expect(outline.toSVGPaths().join(' ').match(/A/g)).toHaveLength(4);
  });

  it('lets the kernel make the curve when the plane coordinates do not keep distances', () => {
    const plate = (drawRectangle(20, 10).sketchOnPlane() as Sketch).face();
    const kernel = getKernel();
    const uvFromPoint = kernel.uvFromPoint.bind(kernel);
    vi.spyOn(kernel, 'uvFromPoint').mockImplementation((shape, point) => {
      const uv = uvFromPoint(shape, point);
      return uv && [uv[0] / 2, uv[1] / 2];
    });
    const extract = vi.spyOn(kernel, 'extractCurve2dFromEdge');

    drawFaceOutline(plate);

    expect(extract).toHaveBeenCalledTimes(4);
  });

  it('lets the kernel make an arc that does not reach its end points', () => {
    const halfDisc = draw([0, 0]).lineTo([10, 0]).threePointsArcTo([0, 0], [5, 5]).close();
    const plate = (halfDisc.sketchOnPlane() as Sketch).face();
    const kernel = getKernel();
    const translateCurve2d = kernel.translateCurve2d.bind(kernel);
    vi.spyOn(kernel, 'translateCurve2d').mockImplementation((curve, dx, dy) =>
      translateCurve2d(curve, dx + 1e-6, dy)
    );
    const extract = vi.spyOn(kernel, 'extractCurve2dFromEdge');

    drawFaceOutline(plate);

    expect(extract).toHaveBeenCalledTimes(1);
  });
});

describe.skipIf(shouldSkipSuite('drawFaceOutline.exactCurves'))('drawProjection', () => {
  it('keeps the lines of a box', () => {
    using block = box(10, 20, 30);
    const { visible } = drawProjection(block, 'front');
    const commands = visible.toSVGPaths().join(' ').match(/[A-Z]/g);
    expect(new Set(commands)).toEqual(new Set(['M', 'L']));
  });

  it('keeps the round corners connected far from the origin', () => {
    const plate = drawRectangle(20, 10).fillet(3).sketchOnPlane().extrude(4);
    const { visible } = drawProjection(translate(plate, [1e6, 1e6, 0]), 'top');
    expect(visible.toSVGPaths()).toHaveLength(1);
  });
});
