import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { expectClose, getToleranceFor } from './helpers/kernelDivergences.js';
import FaceSketcher from '@/sketching/faceSketcher.js';
import { BlueprintSketcher } from '@/2d/blueprints/blueprintSketcher.js';
import { make2dSegmentCurve } from '@/2d/lib/makeCurves.js';
import { Drawing } from '@/sketching/drawing.js';
import { DisposalScope } from '@/core/disposal.js';
import { getKernel } from '@/kernel/index.js';
import { makeNewFaceWithinFace } from '@/topology/surfaceBuilders.js';
import {
  draw,
  drawRectangle,
  drawSingleCircle,
  drawSingleEllipse,
  drawEllipse,
  drawPolysides,
  drawPointsInterpolation,
  drawParametricFunction,
  drawProjection,
  drawFaceOutline,
  deserializeDrawing,
  sketchRectangle,
  makeBaseBox,
  box,
  cylinder,
  drawCircle,
  faceGeomType,
  isValid,
  getEdges,
  getFaces,
  measureArea,
  measureVolume,
  closedWire,
  line,
  Sketch,
  threePointArc,
  unwrap,
  wire,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('BlueprintSketcher 2D', () => {
  it('lineTo and close', () => {
    expect(
      new BlueprintSketcher().lineTo([10, 0]).lineTo([10, 10]).lineTo([0, 10]).close()
    ).toBeDefined();
  });

  it('line draws relative', () => {
    expect(new BlueprintSketcher().line(10, 0).line(0, 10).line(-10, 0).close()).toBeDefined();
  });

  it('vLine and hLine', () => {
    expect(new BlueprintSketcher().hLine(10).vLine(10).hLine(-10).close()).toBeDefined();
  });

  it('vLineTo and hLineTo', () => {
    expect(new BlueprintSketcher().hLineTo(10).vLineTo(10).hLineTo(0).close()).toBeDefined();
  });

  it('polarLine', () => {
    expect(
      new BlueprintSketcher().polarLine(10, 0).polarLine(10, 90).polarLine(10, 180).close()
    ).toBeDefined();
  });

  it('tangentLine', () => {
    expect(new BlueprintSketcher().hLine(10).tangentLine(5).lineTo([0, 15]).close()).toBeDefined();
  });

  it('threePointsArcTo', () => {
    expect(
      new BlueprintSketcher()
        .threePointsArcTo([10, 0], [5, 5])
        .lineTo([10, -5])
        .lineTo([0, -5])
        .close()
    ).toBeDefined();
  });

  it('sagittaArcTo', () => {
    expect(
      new BlueprintSketcher().sagittaArcTo([10, 0], 3).lineTo([10, -5]).lineTo([0, -5]).close()
    ).toBeDefined();
  });

  it('sagittaArc', () => {
    expect(
      new BlueprintSketcher().sagittaArc(10, 0, 3).line(0, -5).line(-10, 0).close()
    ).toBeDefined();
  });

  it('vSagittaArc and hSagittaArc', () => {
    expect(
      new BlueprintSketcher()
        .hLine(5)
        .vSagittaArc(10, 2)
        .hLine(-5)
        .vLine(-5)
        .hSagittaArc(-5, 1)
        .close()
    ).toBeDefined();
  });

  it('bulgeArcTo', () => {
    expect(
      new BlueprintSketcher().bulgeArcTo([10, 0], 0.5).lineTo([10, -5]).lineTo([0, -5]).close()
    ).toBeDefined();
  });

  it('tangentArcTo', () => {
    expect(
      new BlueprintSketcher().hLine(5).tangentArcTo([10, 5]).lineTo([0, 10]).close()
    ).toBeDefined();
  });

  it('tangentArc', () => {
    expect(new BlueprintSketcher().hLine(5).tangentArc(5, 5).lineTo([0, 10]).close()).toBeDefined();
  });

  it('ellipseTo', () => {
    expect(
      new BlueprintSketcher().ellipseTo([10, 0], 3, 5).lineTo([10, -5]).lineTo([0, -5]).close()
    ).toBeDefined();
  });

  it('halfEllipseTo', () => {
    expect(
      new BlueprintSketcher().halfEllipseTo([10, 0], 5).lineTo([10, -5]).lineTo([0, -5]).close()
    ).toBeDefined();
  });

  it('bezierCurveTo', () => {
    expect(
      new BlueprintSketcher()
        .bezierCurveTo(
          [10, 0],
          [
            [3, 5],
            [7, 5],
          ]
        )
        .lineTo([10, -5])
        .lineTo([0, -5])
        .close()
    ).toBeDefined();
  });

  it('quadraticBezierCurveTo', () => {
    expect(
      new BlueprintSketcher()
        .quadraticBezierCurveTo([10, 0], [5, 5])
        .lineTo([10, -5])
        .lineTo([0, -5])
        .close()
    ).toBeDefined();
  });

  it('cubicBezierCurveTo', () => {
    expect(
      new BlueprintSketcher()
        .cubicBezierCurveTo([10, 0], [3, 5], [7, 5])
        .lineTo([10, -5])
        .lineTo([0, -5])
        .close()
    ).toBeDefined();
  });

  it('smoothSplineTo', () => {
    expect(
      new BlueprintSketcher().smoothSplineTo([10, 0], {}).lineTo([10, -5]).lineTo([0, -5]).close()
    ).toBeDefined();
  });

  it('closeWithMirror', () => {
    expect(new BlueprintSketcher().hLine(5).vLine(5).hLine(5).closeWithMirror()).toBeDefined();
  });

  it('customCorner applies fillet', () => {
    expect(
      new BlueprintSketcher().hLine(10).customCorner(1).vLine(10).hLine(-10).close()
    ).toBeDefined();
  });

  it('customCorner applies chamfer', () => {
    expect(
      new BlueprintSketcher().hLine(10).customCorner(1, 'chamfer').vLine(10).hLine(-10).close()
    ).toBeDefined();
  });

  it('closeWithCustomCorner fillet', () => {
    expect(
      new BlueprintSketcher().hLine(10).vLine(10).hLine(-10).closeWithCustomCorner(1, 'fillet')
    ).toBeDefined();
  });

  it('closeWithCustomCorner chamfer', () => {
    expect(
      new BlueprintSketcher().hLine(10).vLine(10).hLine(-10).closeWithCustomCorner(1, 'chamfer')
    ).toBeDefined();
  });

  it('penPosition returns current pointer', () => {
    const sketcher = new BlueprintSketcher();
    sketcher.movePointerTo([5, 3]);
    const pos = sketcher.penPosition;
    expect(pos[0]).toBeCloseTo(5);
    expect(pos[1]).toBeCloseTo(3);
    sketcher.hLine(10).vLine(10).hLine(-10).close();
  });
});

describe('Drawing factory functions', () => {
  it('drawSingleCircle', () => {
    expect(drawSingleCircle(5)).toBeInstanceOf(Drawing);
  });

  it('drawSingleEllipse', () => {
    expect(drawSingleEllipse(10, 5)).toBeDefined();
  });

  it('drawSingleEllipse with swapped radii', () => {
    expect(drawSingleEllipse(5, 10)).toBeDefined();
  });

  it('drawEllipse', () => {
    expect(drawEllipse(10, 5)).toBeDefined();
  });

  it('drawPolysides hexagon', () => {
    expect(drawPolysides(10, 6)).toBeDefined();
  });

  it('drawPolysides with sagitta', () => {
    expect(drawPolysides(10, 6, 1)).toBeDefined();
  });

  it('drawPointsInterpolation', () => {
    const points: [number, number][] = [
      [0, 0],
      [5, 3],
      [10, 0],
      [15, -3],
      [20, 0],
    ];
    expect(drawPointsInterpolation(points)).toBeDefined();
  });

  it('drawPointsInterpolation closed', () => {
    const points: [number, number][] = [
      [0, 0],
      [5, 5],
      [10, 0],
    ];
    expect(drawPointsInterpolation(points, {}, { closeShape: true })).toBeDefined();
  });

  it('drawParametricFunction', () => {
    expect(
      drawParametricFunction(
        (t) => [Math.cos(t * 2 * Math.PI) * 10, Math.sin(t * 2 * Math.PI) * 10],
        { pointsCount: 50, closeShape: true }
      )
    ).toBeDefined();
  });

  it('draw with initial point', () => {
    expect(draw([5, 5]).lineTo([15, 5]).lineTo([15, 15]).lineTo([5, 15]).close()).toBeDefined();
  });
});

describe('Drawing class', () => {
  const makeRect = () => drawRectangle(10, 20);

  it('clone returns an independent copy', () => {
    expect(makeRect().clone()).toBeInstanceOf(Drawing);
  });

  it('boundingBox', () => {
    const bb = makeRect().boundingBox;
    expect(bb.width).toBeCloseTo(10, 0);
    expect(bb.height).toBeCloseTo(20, 0);
  });

  it('repr returns a string', () => {
    expect(makeRect().repr.length).toBeGreaterThan(0);
  });

  it('rotate', () => {
    expect(makeRect().rotate(45)).toBeDefined();
  });

  it('translate with two numbers', () => {
    expect(makeRect().translate(5, 10)).toBeDefined();
  });

  it('translate with point', () => {
    expect(makeRect().translate([5, 10])).toBeDefined();
  });

  it('scale', () => {
    const bb = makeRect().scale(2).boundingBox;
    expect(bb.width).toBeCloseTo(20, 0);
    expect(bb.height).toBeCloseTo(40, 0);
  });

  it('mirror', () => {
    expect(makeRect().mirror([1, 0])).toBeDefined();
  });

  it('stretch', () => {
    expect(makeRect().stretch(2, [1, 0], [0, 0])).toBeDefined();
  });

  it('cut', () => {
    expect(drawRectangle(20, 20).cut(drawRectangle(5, 5))).toBeDefined();
  });

  it('fuse', () => {
    expect(drawRectangle(10, 10).fuse(drawRectangle(10, 10).translate(5, 0))).toBeDefined();
  });

  it('intersect', () => {
    expect(drawRectangle(10, 10).intersect(drawRectangle(10, 10).translate(3, 0))).toBeDefined();
  });

  it('fillet', () => {
    expect(makeRect().fillet(1)).toBeDefined();
  });

  it('chamfer', () => {
    expect(makeRect().chamfer(1)).toBeDefined();
  });

  it('toSVG returns valid SVG string', () => {
    expect(makeRect().toSVG().length).toBeGreaterThan(0);
  });

  it('toSVGViewBox', () => {
    expect(makeRect().toSVGViewBox().length).toBeGreaterThan(0);
  });

  it('toSVGPaths', () => {
    expect(makeRect().toSVGPaths().length).toBeGreaterThan(0);
  });

  it('offset', () => {
    expect(makeRect().offset(1)).toBeDefined();
  });

  it('serialize and deserialize round-trip', () => {
    const restored = deserializeDrawing(makeRect().serialize());
    expect(restored).toBeInstanceOf(Drawing);
    expect(restored.boundingBox.width).toBeCloseTo(10, 0);
  });

  it('blueprint getter', () => {
    expect(makeRect().blueprint).toBeDefined();
  });

  it('sketchOnPlane', () => {
    expect(makeRect().sketchOnPlane()).toBeDefined();
  });

  it('sketchOnPlane with plane name', () => {
    expect(makeRect().sketchOnPlane('XZ')).toBeDefined();
  });
});

describe('Drawing empty edge cases', () => {
  const empty = () => new Drawing();

  it('boundingBox of empty is valid', () => {
    expect(empty().boundingBox).toBeDefined();
  });

  it('repr of empty', () => {
    expect(empty().repr).toBe('=== empty shape');
  });

  it('rotate empty returns drawing', () => {
    expect(empty().rotate(45)).toBeInstanceOf(Drawing);
  });

  it('translate empty returns drawing', () => {
    expect(empty().translate(5, 10)).toBeInstanceOf(Drawing);
  });

  it('scale empty returns drawing', () => {
    expect(empty().scale(2)).toBeInstanceOf(Drawing);
  });

  it('mirror empty returns drawing', () => {
    expect(empty().mirror([1, 0])).toBeInstanceOf(Drawing);
  });

  it('stretch empty returns drawing', () => {
    expect(empty().stretch(2, [1, 0], [0, 0])).toBeInstanceOf(Drawing);
  });

  it('toSVG of empty returns empty string', () => {
    expect(empty().toSVG()).toBe('');
  });

  it('toSVGViewBox of empty returns empty string', () => {
    expect(empty().toSVGViewBox()).toBe('');
  });

  it('toSVGPaths of empty returns empty array', () => {
    expect(empty().toSVGPaths()).toEqual([]);
  });

  it('clone of empty', () => {
    expect(empty().clone()).toBeInstanceOf(Drawing);
  });
});

describe('DrawingPen', () => {
  it('done returns open drawing', () => {
    expect(draw().hLine(10).vLine(10).done()).toBeInstanceOf(Drawing);
  });

  it('closeWithMirror', () => {
    expect(draw().hLine(5).vLine(5).hLine(5).closeWithMirror()).toBeInstanceOf(Drawing);
  });

  it('closeWithCustomCorner fillet', () => {
    expect(draw().hLine(10).vLine(10).hLine(-10).closeWithCustomCorner(1, 'fillet')).toBeInstanceOf(
      Drawing
    );
  });

  it('closeWithCustomCorner chamfer', () => {
    expect(
      draw().hLine(10).vLine(10).hLine(-10).closeWithCustomCorner(1, 'chamfer')
    ).toBeInstanceOf(Drawing);
  });
});

// A pen arc lifts to one edge whatever its span, so the faces swept from it
// are the ones the drawing names.
describe('pen arcs on a plane', () => {
  function sketchOf(d: Drawing): Sketch {
    const s = d.sketchOnPlane('XY');
    if (!(s instanceof Sketch)) throw new Error('expected a single sketch');
    return s;
  }

  it('lifts each half-circle cap of a slot as one edge', () => {
    const slot = draw([0, -8])
      .lineTo([40, -8])
      .threePointsArcTo([40, 8], [48, 0])
      .lineTo([0, 8])
      .threePointsArcTo([0, -8], [-8, 0])
      .close();
    const s = sketchOf(slot);
    expect(getEdges(s.wire)).toHaveLength(4);
    using prism = s.extrude(10);
    expect(getFaces(prism)).toHaveLength(6);
    expect(unwrap(measureVolume(prism))).toBeCloseTo((40 * 16 + Math.PI * 64) * 10, 3);
  });

  it('lifts a bulging and a hollowed half circle as one edge each', () => {
    const bulge = sketchOf(
      draw([0, 0]).lineTo([10, 0]).threePointsArcTo([10, 10], [15, 5]).lineTo([0, 10]).close()
    );
    expect(getEdges(bulge.wire)).toHaveLength(4);
    using bulgeFace = bulge.face();
    expect(unwrap(measureArea(bulgeFace))).toBeCloseTo(100 + (Math.PI * 25) / 2, 6);
    bulge.delete();

    const hollow = sketchOf(
      draw([0, 0]).lineTo([10, 0]).threePointsArcTo([10, 10], [5, 5]).lineTo([0, 10]).close()
    );
    expect(getEdges(hollow.wire)).toHaveLength(4);
    using hollowFace = hollow.face();
    expect(unwrap(measureArea(hollowFace))).toBeCloseTo(100 - (Math.PI * 25) / 2, 6);
    hollow.delete();
  });

  it('lifts the two half circles of a drawn circle as two edges', () => {
    const disc = sketchOf(drawCircle(5));
    expect(getEdges(disc.wire)).toHaveLength(2);
    using cylinder = disc.extrude(4);
    expect(getFaces(cylinder)).toHaveLength(4);
    expect(unwrap(measureVolume(cylinder))).toBeCloseTo(Math.PI * 25 * 4, 3);
  });

  it('lifts a single full circle as one closed edge', () => {
    const disc = sketchOf(drawSingleCircle(5));
    expect(getEdges(disc.wire)).toHaveLength(1);
    using cylinder = disc.extrude(4);
    expect(getFaces(cylinder)).toHaveLength(3);
    expect(unwrap(measureVolume(cylinder))).toBeCloseTo(Math.PI * 25 * 4, 3);
  });
});

describe('Projection and face outline', () => {
  it('drawProjection returns visible and hidden drawings', () => {
    const result = drawProjection(makeBaseBox(10, 10, 10), 'front');
    expect(result.visible).toBeInstanceOf(Drawing);
    expect(result.hidden).toBeInstanceOf(Drawing);
  });

  it('drawFaceOutline returns a drawing from a face', () => {
    expect(drawFaceOutline(sketchRectangle(10, 10).face())).toBeInstanceOf(Drawing);
  });
});

describe('BlueprintSketcher penAngle and movePointerTo', () => {
  it('penAngle returns 0 when no curves have been drawn', () => {
    const sketcher = new BlueprintSketcher();
    expect(sketcher.penAngle).toBe(0);
  });

  it('penAngle returns angle after drawing a line', () => {
    const sketcher = new BlueprintSketcher().lineTo([10, 0]);
    // Horizontal line → angle should be 0
    expect(sketcher.penAngle).toBeCloseTo(0, 5);
  });

  it('penAngle returns correct angle for diagonal line', () => {
    const sketcher = new BlueprintSketcher().lineTo([10, 10]);
    // 45-degree line
    expect(sketcher.penAngle).toBeCloseTo(45, 0);
  });

  it('movePointerTo throws when curves already exist', () => {
    const sketcher = new BlueprintSketcher().lineTo([10, 0]);
    expect(() => sketcher.movePointerTo([5, 5])).toThrow();
  });
});

describe('BlueprintSketcher ellipse methods', () => {
  it('ellipseTo with longAxis flag', () => {
    const bp = new BlueprintSketcher().ellipseTo([10, 0], 3, 8, 0, true).close();
    expect(bp).toBeDefined();
    expect(bp.curves.length).toBeGreaterThan(0);
  });

  it('halfEllipseTo with sweep', () => {
    const bp = new BlueprintSketcher().halfEllipseTo([10, 0], 5, true).close();
    expect(bp).toBeDefined();
  });
});

describe('BlueprintSketcher closeWithCustomCorner', () => {
  it('closeWithCustomCorner with dogbone mode', () => {
    const bp = new BlueprintSketcher()
      .lineTo([10, 0])
      .lineTo([10, 10])
      .lineTo([0, 10])
      .closeWithCustomCorner(1, 'dogbone');
    expect(bp).toBeDefined();
    expect(bp.curves.length).toBeGreaterThan(0);
  });
});

describe('BlueprintSketcher smoothSplineTo', () => {
  it('smoothSplineTo with explicit start tangent', () => {
    const bp = new BlueprintSketcher()
      .smoothSplineTo([10, 5], { startTangent: [1, 0] })
      .lineTo([10, 0])
      .close();
    expect(bp).toBeDefined();
  });
});

describe('FaceSketcher', () => {
  it('draws a closed rectangle on a box face', () => {
    const b = box(20, 20, 20);
    const face = getFaces(b)[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const sketch = new FaceSketcher(face)
      .movePointerTo([0.2, 0.2])
      .lineTo([0.8, 0.2])
      .lineTo([0.8, 0.8])
      .lineTo([0.2, 0.8])
      .close();
    expect(sketch).toBeDefined();
    const area = unwrap(measureArea(sketch.face()));
    expect(area).toBeGreaterThan(0);
  });

  it('done returns an open sketch with default direction', () => {
    const b = box(20, 20, 20);
    const face = getFaces(b)[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const sketch = new FaceSketcher(face)
      .movePointerTo([0.2, 0.2])
      .lineTo([0.8, 0.2])
      .lineTo([0.8, 0.8])
      .done();
    expect(sketch).toBeDefined();
    expect(sketch.defaultOrigin).toBeDefined();
    expect(sketch.defaultDirection).toBeDefined();
    expect(() => sketch.face()).toThrow('WIRE_NOT_CLOSED');
  });

  it('closeWithMirror mirrors curves and closes', () => {
    const b = box(20, 20, 20);
    const face = getFaces(b)[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const sketch = new FaceSketcher(face)
      .movePointerTo([0.2, 0.2])
      .lineTo([0.5, 0.4])
      .lineTo([0.8, 0.2])
      .closeWithMirror();
    expect(sketch).toBeDefined();
  });

  it('closeWithCustomCorner applies fillet at closing corner', () => {
    const b = box(20, 20, 20);
    const face = getFaces(b)[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const sketch = new FaceSketcher(face)
      .movePointerTo([0.2, 0.2])
      .lineTo([0.8, 0.2])
      .lineTo([0.8, 0.8])
      .lineTo([0.2, 0.8])
      .closeWithCustomCorner(0.05, 'fillet');
    expect(sketch).toBeDefined();
  });

  it('accepts custom origin', () => {
    const b = box(20, 20, 20);
    const face = getFaces(b)[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const sketch = new FaceSketcher(face, [0.1, 0.1])
      .lineTo([0.5, 0.1])
      .lineTo([0.5, 0.5])
      .lineTo([0.1, 0.5])
      .close();
    expect(sketch).toBeDefined();
  });

  it.each(['a FaceSketcher', 'a drawing'])(
    '%s gives a face on the side of a cylinder',
    (source) => {
      using rod = cylinder(5, 20);
      const side = getFaces(rod).find((f) => faceGeomType(f) === 'CYLINDRE')!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
      const sketch =
        source === 'a drawing'
          ? (drawCircle(2).sketchOnFace(side, 'original') as Sketch)
          : new FaceSketcher(side, [0.1, 0.1])
              .lineTo([0.3, 0.1])
              .lineTo([0.3, 0.6])
              .lineTo([0.1, 0.6])
              .close();
      const expected = source === 'a drawing' ? 4 * Math.PI : 20 * Math.PI;
      using patch = sketch.face();
      expect(isValid(patch)).toBe(true);
      expectClose(
        unwrap(measureArea(patch)),
        expected,
        getToleranceFor('sketcher2d.faceOnCylinder')?.relativeTol
      );
      sketch.delete();
    }
  );

  it('a face on the side of a cylinder leaves its outline as it was', () => {
    const kernel = getKernel();
    using rod = cylinder(5, 20);
    const side = getFaces(rod).find((f) => faceGeomType(f) === 'CYLINDRE')!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    using scope = new DisposalScope();
    using outline = unwrap(
      wire([
        scope.register(threePointArc([5, 0, 5], [3, 4, 5], [0, 5, 5])),
        scope.register(line([0, 5, 5], [0, 5, 10])),
        scope.register(threePointArc([0, 5, 10], [3, 4, 10], [5, 0, 10])),
        scope.register(line([5, 0, 10], [5, 0, 5])),
      ])
    );
    const boundsAFace = () => {
      const patch = kernel.makeFaceOnSurface(side.wrapped, outline.wrapped);
      try {
        return kernel.isValid(patch);
      } finally {
        kernel.dispose(patch);
      }
    };
    const before = boundsAFace();
    using patch = makeNewFaceWithinFace(side, unwrap(closedWire(outline)));
    expect(isValid(patch)).toBe(true);
    expect(boundsAFace()).toBe(before);
  });
});

it.each([5e-8, 5e-7, 2e-6])('close() joins an outline that ends %d from its start', (gap) => {
  const sketch = draw([0, 0])
    .lineTo([10, 0])
    .lineTo([10, 5])
    .lineTo([0, 5])
    .lineTo([0, gap])
    .close()
    .sketchOnPlane('XY') as Sketch;
  using solid = sketch.extrude(3);
  expect(isValid(solid)).toBe(true);
  expect(unwrap(measureVolume(solid))).toBeCloseTo(150, 5);
});

it.each([5e-8, 5e-7])('a rounded closing corner takes in a gap of %d', (gap) => {
  const sketch = draw([0, 0])
    .lineTo([10, 0])
    .lineTo([10, 5])
    .lineTo([0, 5])
    .lineTo([0, gap])
    .closeWithCustomCorner(1)
    .sketchOnPlane('XY') as Sketch;
  using solid = sketch.extrude(3);
  expect(isValid(solid)).toBe(true);
  expect(unwrap(measureVolume(solid))).toBeCloseTo(3 * (50 - 1 + Math.PI / 4), 5);
});

it('closeWithCustomCorner() keeps the line that a callback puts across a small gap', () => {
  using outline = new BlueprintSketcher([5, 0])
    .lineTo([10, 0])
    .lineTo([10, 5])
    .lineTo([0, 5])
    .lineTo([0, 0])
    .lineTo([5 - 5e-7, 0])
    .closeWithCustomCorner((last, first) => [
      last,
      make2dSegmentCurve(last.lastPoint, first.firstPoint),
      first,
    ]);
  expect(outline.curves).toHaveLength(6);
});

it('closeWithCustomCorner() joins a small gap in the middle of a side', () => {
  const sketch = draw([5, 0])
    .lineTo([10, 0])
    .lineTo([10, 5])
    .lineTo([0, 5])
    .lineTo([0, 0])
    .lineTo([5 - 5e-7, 0])
    .closeWithCustomCorner(1)
    .sketchOnPlane('XY') as Sketch;
  using solid = sketch.extrude(3);
  expect(isValid(solid)).toBe(true);
  expect(unwrap(measureVolume(solid))).toBeCloseTo(150, 5);
});

describe('tangentArcTo edge cases', () => {
  it('quarter-circle tangent arc has correct geometry', () => {
    // Start with horizontal line at (0,0)→(5,0), then tangent arc to (10,5)
    // Should produce a quarter-circle arc
    const bp = new BlueprintSketcher().lineTo([5, 0]).tangentArcTo([10, 5]).lineTo([0, 10]).close();
    expect(bp).toBeDefined();
    expect(bp.curves.length).toBe(4); // line + arc + line + closing line
  });

  it('tangentArc with near-vertical direction', () => {
    // Line going up, then arc curving to the right
    const bp = new BlueprintSketcher().lineTo([0, 5]).tangentArcTo([5, 10]).lineTo([0, 10]).close();
    expect(bp).toBeDefined();
  });

  it('tangentArc with large arc (> 90°)', () => {
    // Line going right, then arc curving ~180° to go left
    const bp = new BlueprintSketcher().lineTo([5, 0]).tangentArcTo([5, 10]).lineTo([0, 10]).close();
    expect(bp).toBeDefined();
  });

  it('tangentArc relative variant moves pointer correctly', () => {
    const sketcher = new BlueprintSketcher().lineTo([5, 0]).tangentArc(5, 5);
    const pos = sketcher.penPosition;
    expect(pos[0]).toBeCloseTo(10, 0);
    expect(pos[1]).toBeCloseTo(5, 0);
    // Clean up by closing
    sketcher.lineTo([0, 10]).close();
  });

  it('consecutive tangent arcs form a smooth S-curve', () => {
    const bp = new BlueprintSketcher()
      .lineTo([5, 0])
      .tangentArcTo([10, 5])
      .tangentArcTo([15, 0])
      .lineTo([15, -5])
      .lineTo([0, -5])
      .close();
    expect(bp).toBeDefined();
    // 3 lines + 2 arcs + closing line
    expect(bp.curves.length).toBeGreaterThanOrEqual(5);
  });
});
