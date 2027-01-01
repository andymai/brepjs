import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  expectClose,
  isBrepkit,
  shouldSkipSuite,
  skipIfDiverges,
} from './helpers/kernelDivergences.js';
import FaceSketcher from '@/sketching/faceSketcher.js';
import { BlueprintSketcher } from '@/2d/blueprints/blueprintSketcher.js';
import type { Point2D } from '@/2d/lib/index.js';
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
  cone,
  curveLength,
  cut,
  cylinder,
  drawCircle,
  extrude,
  faceCenter,
  faceGeomType,
  fuse,
  isValid,
  getEdges,
  getFaces,
  getBounds,
  getWires,
  measureArea,
  measureVolume,
  normalAt,
  closedWire,
  line,
  sphere,
  type Shape3D,
  Sketch,
  threePointArc,
  torus,
  translate,
  unwrap,
  uvCoordinates,
  vecDot,
  vecScale,
  type Vec3,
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

describe.skipIf(shouldSkipSuite('blueprint.punchHole'))('Drawing.punchHole()', () => {
  const block = () => box(20, 20, 20);
  const faceAt = (solid: Shape3D, normal: Vec3) => {
    const found = getFaces(solid).find((f) => vecDot(normalAt(f), normal) > 0.99);
    if (!found) throw new Error('no such face');
    return found;
  };
  const punched = (
    drawing: Drawing,
    normal: Vec3,
    options?: Parameters<Drawing['punchHole']>[2]
  ) => {
    const solid = block();
    const result = drawing.punchHole(solid, faceAt(solid, normal), options) as Shape3D;
    expect(isValid(result)).toBe(true);
    return result;
  };
  const removed = (...args: Parameters<typeof punched>) =>
    8000 - unwrap(measureVolume(punched(...args)));

  it.each<[string, Vec3]>([
    ['top', [0, 0, 1]],
    ['bottom', [0, 0, -1]],
    ['side', [1, 0, 0]],
  ])('makes a hole of the given depth in the %s', (_name, normal) => {
    expect(removed(drawCircle(3), normal, { height: 5 }) / (45 * Math.PI)).toBeCloseTo(1, 2);
    expect(removed(drawRectangle(4, 2), normal, { height: 5 })).toBeCloseTo(40, 6);
  });

  it('goes through the whole solid without a height', () => {
    expect(removed(drawRectangle(4, 2), [0, 0, 1])).toBeCloseTo(160, 6);
  });

  it('puts the hole at the origin of the options', () => {
    const [x, y] = [4, 7];
    const result = punched(drawRectangle(2, 2), [0, 0, 1], { height: 5, origin: [x, y, 20] });
    const probe = translate(box(2, 2, 5), [x - 1, y - 1, 15]);
    expect(unwrap(measureVolume(unwrap(cut(probe, result))))).toBeCloseTo(20, 6);
  });

  it('makes one hole for each outline of the drawing', () => {
    const two = drawRectangle(2, 2).translate(-5, 0).fuse(drawRectangle(2, 2).translate(5, 0));
    expect(removed(two, [0, 0, 1], { height: 5 })).toBeCloseTo(40, 6);
  });

  it.each([-5, 0, NaN])('refuses a height of %f', (height) => {
    expect(() => punched(drawRectangle(4, 2), [0, 0, 1], { height })).toThrow(/height must be/);
  });

  it('refuses a draft angle that leaves no valid hole', () => {
    expect(() => punched(drawRectangle(4, 4), [0, 0, 1], { height: 15, draftAngle: 10 })).toThrow();
  });

  // On brepkit, sketchOnFace() does not start at uvCoordinates().
  it.skipIf(isBrepkit)('puts the hole where sketchOnFace() puts the profile', () => {
    const outline = draw([0, 0])
      .lineTo([5, 0])
      .lineTo([5, 1])
      .lineTo([1, 3])
      .lineTo([0, 3])
      .close();
    const solid = block();
    for (const face of getFaces(solid)) {
      const result = outline.punchHole(solid, face, { height: 2 }) as Shape3D;
      const hole = unwrap(cut(solid, result));
      const [u, v] = uvCoordinates(face, faceCenter(face));
      const profile = (outline.translate(u, v).sketchOnFace(face, 'original') as Sketch).face();
      const prism = unwrap(extrude(profile, vecScale(normalAt(face), -2)));
      expect(unwrap(measureVolume(hole))).toBeCloseTo(22, 6);
      expect(unwrap(measureVolume(unwrap(fuse(prism, hole))))).toBeCloseTo(22, 4);
    }
  });

  it.each([10, -10])('changes the width with the depth for a draft angle of %s', (draftAngle) => {
    const end = 4 - 2 * 5 * Math.tan((draftAngle * Math.PI) / 180);
    const frustum = (5 / 3) * (16 + 4 * end + end * end);
    expect(removed(drawRectangle(4, 4), [0, 0, 1], { height: 5, draftAngle })).toBeCloseTo(
      frustum,
      5
    );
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
  it.each([
    ['front', 40, 30],
    ['top', 40, 10],
    ['right', 10, 30],
  ] as const)(
    'drawProjection gives the %s view its width and its height',
    (view, width, height) => {
      using block = box(40, 10, 30);
      const { boundingBox } = drawProjection(block, view).visible;
      expect(boundingBox.width).toBeCloseTo(width, 5);
      expect(boundingBox.height).toBeCloseTo(height, 5);
    }
  );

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

const patchPoints = (u0: number, u1: number, v0: number, v1: number): Point2D[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
];

describe('FaceSketcher', () => {
  it('draws a closed rectangle in the middle of each box face', () => {
    using b = box(20, 20, 20);
    for (const face of getFaces(b)) {
      const sketch = new FaceSketcher(face)
        .movePointerTo([0.2, 0.2])
        .lineTo([0.8, 0.2])
        .lineTo([0.8, 0.8])
        .lineTo([0.2, 0.8])
        .close();
      using sketched = sketch.face();
      sketch.delete();
      expect(unwrap(measureArea(sketched))).toBeCloseTo(144, 6);
      const { xMin, xMax, yMin, yMax, zMin, zMax } = getBounds(sketched);
      const middle = [(xMin + xMax) / 2, (yMin + yMax) / 2, (zMin + zMax) / 2];
      faceCenter(face).forEach((value, k) => {
        expect(middle[k]).toBeCloseTo(value, 6);
      });
    }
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

  const sideOf = (solid: Shape3D) => {
    const side = getFaces(solid).find((f) => faceGeomType(f) !== 'PLANE');
    if (!side) throw new Error('the solid must have a curved face');
    return side;
  };

  it('a drawing gives a face on the side of a cylinder', (ctx) => {
    skipIfDiverges(ctx, 'sketcher2d.faceOnCylinder');
    using rod = cylinder(5, 20);
    using circle = drawCircle(2);
    const sketch = circle.sketchOnFace(sideOf(rod), 'original') as Sketch;
    using patch = sketch.face();
    expect(isValid(patch)).toBe(true);
    expectClose(unwrap(measureArea(patch)), 4 * Math.PI);
    sketch.delete();
  });

  it.each<[string, () => Drawing, number, number]>([
    ['one hole', () => drawCircle(2).cut(drawCircle(1)), 3 * Math.PI, 2],
    [
      'two holes',
      () =>
        drawRectangle(8, 4).cut(drawCircle(1).translate(-2, 0)).cut(drawCircle(1).translate(2, 0)),
      32 - 2 * Math.PI,
      3,
    ],
  ])('a drawing with %s gives a face on the side of a cylinder', (_name, drawing, area, wires) => {
    using rod = cylinder(5, 20);
    const sketch = drawing().sketchOnFace(sideOf(rod), 'original') as Sketch;
    if (!getKernel().capabilities.trimsCurvedSurfaces) return;
    using patch = sketch.face();
    expect(isValid(patch)).toBe(true);
    expect(getWires(patch)).toHaveLength(wires);
    expectClose(unwrap(measureArea(patch)), area);
  });

  it('refuses holes that leave no valid face on a cylinder', () => {
    if (!getKernel().capabilities.trimsCurvedSurfaces) return;
    using rod = cylinder(5, 20);
    const tooWide = drawRectangle(8, 4)
      .cut(drawCircle(1).translate(-2, 0))
      .cut(drawCircle(1).translate(2, 0))
      .sketchOnFace(sideOf(rod), 'bounds') as Sketch;
    expect(() => tooWide.face()).toThrow('valid face');
  });

  it.each<[string, () => Shape3D, Point2D[], number]>([
    ['a cylinder', () => cylinder(5, 20), patchPoints(0.1, 0.3, 0.1, 0.6), 20 * Math.PI],
    ['a cylinder, clockwise', () => cylinder(5, 20), patchPoints(0.3, 0.1, 0.2, 0.6), 16 * Math.PI],
    ['a cylinder, a full turn', () => cylinder(5, 20), patchPoints(0, 1, 0.2, 0.6), 80 * Math.PI],
    [
      'a sphere, 0.6 of a turn',
      () => sphere(5),
      patchPoints(0.1, 0.7, 0.3, 0.6),
      30 * Math.PI * (Math.sin(0.1 * Math.PI) + Math.sin(0.2 * Math.PI)),
    ],
  ])('a FaceSketcher gives the exact face or an error on %s', (_name, solidOf, points, area) => {
    using solid = solidOf();
    const [start, ...rest] = points;
    const pen = rest.reduce((p, point) => p.lineTo(point), new FaceSketcher(sideOf(solid), start));
    if (!getKernel().capabilities.trimsCurvedSurfaces) {
      expect(() => pen.close()).toThrow('FACE_BUILD_FAILED');
      return;
    }
    const sketch = pen.close();
    using patch = sketch.face();
    expect(isValid(patch)).toBe(true);
    expectClose(unwrap(measureArea(patch)), area);
    sketch.delete();
  });

  it.for<[string, () => Shape3D, Point2D, Point2D, number]>([
    ['a cylinder', () => cylinder(5, 20), [0, 0.4], [1, 0.4], 5],
    ['a cone', () => cone(5, 2, 10), [0, 0.4], [1, 0.4], 3.8],
    ['a sphere', () => sphere(5), [0, 0.4], [1, 0.4], 5 * Math.cos(0.1 * Math.PI)],
    ['a torus', () => torus(10, 3), [0, 0.4], [1, 0.4], 10 - 3 * Math.cos(0.2 * Math.PI)],
    ['the tube of a torus', () => torus(10, 3), [0.3, 0], [0.3, 1], 3],
  ])('a line around %s gives a ring that extrudes', ([name, solidOf, start, end, radius], ctx) => {
    if (name === 'a cone') skipIfDiverges(ctx, 'sketcher2d.ringOnCone');
    using solid = solidOf();
    const sketch = new FaceSketcher(sideOf(solid), start).lineTo(end).done();
    expectClose(curveLength(sketch.wire), 2 * Math.PI * radius);
    using disc = sketch.extrude(2);
    expect(isValid(disc)).toBe(true);
    expectClose(Math.abs(unwrap(measureVolume(disc))), 2 * Math.PI * radius ** 2);
  });

  it('takes an outline that touches itself at a corner on a planar face', () => {
    using cube = box(20, 20, 20);
    const top = getFaces(cube).find((f) => normalAt(f)[2] > 0.9);
    if (!top) throw new Error('the box must have a top');
    using steps = draw([0, 0])
      .hLine(1)
      .vLine(1)
      .hLine(1)
      .vLine(1)
      .hLine(-1)
      .vLine(-1)
      .hLine(-1)
      .close();
    const sketch = steps.sketchOnFace(top, 'original') as Sketch;
    using outline = sketch.face();
    expect(unwrap(measureArea(outline))).toBeCloseTo(2, 6);
    sketch.delete();
  });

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

describe('an outline that ends a small gap from its start', () => {
  const loop = (gap: number, ...points: [Point2D, Point2D, Point2D]) =>
    draw([0, 0]).bezierCurveTo([0, gap], points).close();
  const plate = (gap: number) =>
    draw([0, 0]).hLineTo(10).vLineTo(5).hLineTo(0).lineTo([0, gap]).close();
  const slot = (gap: number) =>
    draw([0, 0])
      .hLineTo(10)
      .threePointsArcTo([10, 4], [12, 2])
      .hLineTo(0)
      .threePointsArcTo([0, gap], [-2, 2])
      .close();
  const volumeOf = (outline: Drawing, change: (outline: Drawing) => Drawing) => {
    using source = outline;
    using changed = change(source);
    using scope = new DisposalScope();
    const sketch = scope.register(changed.sketchOnPlane('XY') as Sketch);
    using solid = sketch.extrude(3);
    expect(isValid(solid)).toBe(true);
    return unwrap(measureVolume(solid));
  };

  it.each<[string, (gap: number) => Drawing, number, (outline: Drawing) => Drawing]>([
    [
      'offset() of a single curve',
      (gap) => loop(gap, [10, -5], [10, 12], [-3, 8]),
      5e-7,
      (outline) => outline.offset(0.5),
    ],
    ['fillet() of a slot', slot, 7e-8, (outline) => outline.fillet(0.5)],
    ['fillet() of a plate', plate, 5e-7, (outline) => outline.fillet(1)],
    ['chamfer() of a plate', plate, 5e-7, (outline) => outline.chamfer(1)],
  ])('%s gives the same solid as without the gap', (_name, outline, gap, change) => {
    expect(volumeOf(outline(gap), change)).toBeCloseTo(volumeOf(outline(0), change), 4);
  });

  it.each<[string, (gap: number) => Drawing, (outline: Drawing) => Drawing]>([
    ['a plate', plate, (outline) => outline.clone()],
    [
      'a rounded loop',
      (gap) => loop(gap, [8, -4], [8, 10], [-2, 7]),
      (outline) => outline.fillet(0.5),
    ],
  ])('%s gives the exact solid or an error', (_name, outline, change) => {
    const exact = volumeOf(outline(0), change);
    try {
      expect(volumeOf(outline(5e-7), change)).toBeCloseTo(exact, 4);
    } catch (error) {
      expect(String(error)).toContain('WIRE_NOT_CLOSED');
    }
  });

  it.runIf(isBrepkit)('takes a Bezier curve that ends 1e-7 from the start', () => {
    const rounded = (gap: number) =>
      draw([0, 0])
        .hLineTo(10)
        .vLineTo(5)
        .hLineTo(0)
        .quadraticBezierCurveTo([0, gap], [-2, 2])
        .close();
    const extruded = (gap: number) => volumeOf(rounded(gap), (outline) => outline.clone());
    expect(extruded(1e-7)).toBeCloseTo(extruded(0), 4);
  });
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
