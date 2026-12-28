import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';
import Sketcher from '@/sketching/sketcher.js';
import type Sketch from '@/sketching/sketch.js';
import CompoundSketch from '@/sketching/compoundSketch.js';
import {
  Sketches,
  sketchCircle,
  sketchRectangle,
  makeBaseBox,
  measureVolume,
  measureArea,
  draw,
  isShell,
  isValid,
  face,
  type AnyShape,
  type Drawing,
  type DrawingPen,
  type Point2D,
  type PointInput,
  type Shape3D,
  unwrap,
  unwrapErr,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('Sketcher 3D', () => {
  it('lineTo draws to an absolute point', () => {
    const sketch = new Sketcher().lineTo([10, 0]).lineTo([10, 10]).lineTo([0, 10]).close();
    expect(sketch).toBeDefined();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    expect(vol).toBeCloseTo(100, 0);
  });

  it('line draws a relative segment', () => {
    const sketch = new Sketcher().line(10, 0).line(0, 10).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('vLine and hLine', () => {
    const sketch = new Sketcher().hLine(10).vLine(10).hLine(-10).close();
    const vol = unwrap(measureVolume(sketch.extrude(5)));
    expect(vol).toBeCloseTo(500, 0);
  });

  it('vLineTo and hLineTo', () => {
    const sketch = new Sketcher().movePointerTo([0, 0]).hLineTo(10).vLineTo(10).hLineTo(0).close();
    expect(sketch).toBeDefined();
  });

  it('polarLine', () => {
    const sketch = new Sketcher().polarLine(10, 0).polarLine(10, 90).polarLine(10, 180).close();
    expect(sketch).toBeDefined();
  });

  it('polarLineTo', () => {
    const sketch = new Sketcher()
      .polarLineTo([10, 0])
      .polarLineTo([10, 10])
      .polarLineTo([0, 0])
      .done();
    expect(sketch).toBeDefined();
  });

  it('tangentLine', () => {
    const sketch = new Sketcher().hLine(10).tangentLine(5).lineTo([0, 15]).close();
    expect(sketch).toBeDefined();
  });

  it('threePointsArcTo', () => {
    const sketch = new Sketcher()
      .threePointsArcTo([10, 0], [5, 5])
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('threePointsArc', () => {
    const sketch = new Sketcher().threePointsArc(10, 0, 5, 5).line(0, -5).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('sagittaArcTo', () => {
    const sketch = new Sketcher().sagittaArcTo([10, 0], 3).lineTo([10, -5]).lineTo([0, -5]).close();
    expect(sketch).toBeDefined();
  });

  it('sagittaArc', () => {
    const sketch = new Sketcher().sagittaArc(10, 0, 3).line(0, -5).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('vSagittaArc', () => {
    const sketch = new Sketcher().hLine(5).vSagittaArc(10, 2).hLine(-5).close();
    expect(sketch).toBeDefined();
  });

  it('hSagittaArc', () => {
    const sketch = new Sketcher().vLine(5).hSagittaArc(10, 2).vLine(-5).close();
    expect(sketch).toBeDefined();
  });

  it('bulgeArcTo', () => {
    const sketch = new Sketcher().bulgeArcTo([10, 0], 0.5).lineTo([10, -5]).lineTo([0, -5]).close();
    expect(sketch).toBeDefined();
  });

  it('tangentArcTo', () => {
    const sketch = new Sketcher().hLine(5).tangentArcTo([10, 5]).lineTo([0, 10]).close();
    expect(sketch).toBeDefined();
  });

  it('tangentArc', () => {
    const sketch = new Sketcher().hLine(5).tangentArc(5, 5).lineTo([0, 10]).close();
    expect(sketch).toBeDefined();
  });

  it('ellipseTo', () => {
    const sketch = new Sketcher().ellipseTo([10, 0], 3, 5).lineTo([10, -5]).lineTo([0, -5]).close();
    expect(sketch).toBeDefined();
  });

  it('ellipse', () => {
    const sketch = new Sketcher().ellipse(10, 0, 3, 5).line(0, -5).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('halfEllipseTo', () => {
    const sketch = new Sketcher()
      .halfEllipseTo([10, 0], 5)
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('halfEllipse', () => {
    const sketch = new Sketcher().halfEllipse(10, 0, 5).line(0, -5).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('bezierCurveTo', () => {
    const sketch = new Sketcher()
      .bezierCurveTo(
        [10, 0],
        [
          [3, 5],
          [7, 5],
        ]
      )
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('quadraticBezierCurveTo', () => {
    const sketch = new Sketcher()
      .quadraticBezierCurveTo([10, 0], [5, 5])
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('cubicBezierCurveTo', () => {
    const sketch = new Sketcher()
      .cubicBezierCurveTo([10, 0], [3, 5], [7, 5])
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('smoothSplineTo', () => {
    const sketch = new Sketcher()
      .smoothSplineTo([10, 0], {})
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    expect(sketch).toBeDefined();
  });

  it('smoothSpline', () => {
    const sketch = new Sketcher().smoothSpline(10, 0).line(0, -5).line(-10, 0).close();
    expect(sketch).toBeDefined();
  });

  it('closeWithMirror', () => {
    const sketch = new Sketcher().hLine(5).vLine(5).hLine(5).closeWithMirror();
    expect(sketch).toBeDefined();
  });

  it('works on XZ plane', () => {
    const sketch = new Sketcher('XZ').hLine(10).vLine(10).hLine(-10).close();
    expect(sketch).toBeDefined();
  });

  it('works on YZ plane', () => {
    const sketch = new Sketcher('YZ').hLine(10).vLine(10).hLine(-10).close();
    expect(sketch).toBeDefined();
  });

  it('works with origin offset', () => {
    const sketch = new Sketcher('XY', 5).hLine(10).vLine(10).hLine(-10).close();
    expect(sketch).toBeDefined();
  });

  it('done returns an open sketch', () => {
    const sketch = new Sketcher().hLine(10).vLine(10).done();
    expect(sketch).toBeDefined();
  });

  it.each<[string, (sketch: Sketch) => unknown]>([
    ['face()', (sketch) => sketch.face()],
    ['extrude()', (sketch) => sketch.extrude(5)],
    ['revolve()', (sketch) => sketch.revolve()],
  ])('%s refuses an open sketch', (_name, run) => {
    const sketch = new Sketcher('XZ').movePointerTo([5, 0]).hLine(10).vLine(10).done();
    expect(() => run(sketch)).toThrow('WIRE_NOT_CLOSED');
    sketch.delete();
  });

  it.for<[string, Parameters<Sketch['extrude']>[1], number]>([
    ['a twist', { twistAngle: 30 }, 116.0559],
    ['a taper', { extrusionProfile: { profile: 'linear', endFactor: 0.5 } }, 90.533],
  ])('%s of an open sketch gives a sheet', ([, config, area], ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.openOutlineSheet');
    const open = () => new Sketcher().hLine(10).vLine(10).done();
    using sheet = open().extrude(5, config);
    using batch = new Sketches([open(), open()]).extrude(5, config);
    for (const [shape, count] of [
      [sheet, 1],
      [batch, 2],
    ] as const) {
      expect(isValid(shape)).toBe(true);
      expect(unwrap(measureArea(shape))).toBeCloseTo(count * area, 3);
    }
  });

  describe('revolve() of an open half section', () => {
    type Pen = Sketcher | DrawingPen;
    const halfSections: [string, (pen: Pen) => Pen, number][] = [
      ['a cylinder', (pen) => pen.hLine(10).vLine(10).hLine(-10), 1000 * Math.PI],
      ['a cone', (pen) => pen.hLine(10).lineTo([0, 10]), (1000 * Math.PI) / 3],
      ['a sphere', (pen) => pen.threePointsArcTo([0, 10], [5, 5]), (500 * Math.PI) / 3],
    ];
    const expectSolid = (solid: AnyShape, volume: number) => {
      expect(isValid(solid)).toBe(true);
      expect(unwrap(measureVolume(solid as Shape3D)) / volume).toBeCloseTo(1, 2);
      solid[Symbol.dispose]();
    };

    it.each(halfSections)(
      'gives %s from a sketch, a drawing and a batch',
      (_name, path, volume) => {
        const sketch = (x = 0) => path(new Sketcher('XZ', [x, 0, 0])).done() as Sketch;
        expectSolid(sketch().revolve(), volume);
        using drawing = path(draw()).done() as Drawing;
        expectSolid(drawing.sketchOnPlane('XZ').revolve(), volume);
        expectSolid(new Sketches([sketch(), sketch(50)]).revolve(), 2 * volume);
      }
    );

    it('takes an axis and an origin', () => {
      const sketch = new Sketcher('XY').movePointerTo([3, 7]).vLine(4).hLine(9).vLine(-4).done();
      expectSolid(sketch.revolve([1, 0, 0], { origin: [-20, 7, 0] }), 144 * Math.PI);
    });

    it('takes an open outline of a compound sketch', () => {
      const rod = new Sketcher('XZ').hLine(10).vLine(10).hLine(-10).done();
      const groove = new Sketcher('XZ').movePointerTo([4, 2]).hLine(2).vLine(2).hLine(-2).close();
      const holed = new CompoundSketch([rod, groove]);
      expectSolid(holed.revolve(), 960 * Math.PI);
      holed.delete();
    });

    it.for<[string, Point2D[], number]>([
      ['once', [3, -4, 3].map((x, i) => [x, 2.5 * (i + 1)]), (16 / 7) * Math.PI],
      [
        'twice',
        [15, -40, 59, -40, 15].map((x, i) => [x, (5 / 3) * (i + 1)]),
        (24300 / 1001) * Math.PI,
      ],
      [
        'three times',
        [315, -780, 1235, -1424, 1235, -780, 315].map((x, i) => [x, 1.25 * (i + 1)]),
        (35896000 / 7293) * Math.PI,
      ],
    ])(
      'takes a curve that touches the axis %s between its ends',
      ([count, points, volume], ctx) => {
        if (count !== 'twice') skipIfDiverges(ctx, 'sketcher3d.touchesAxisInTheMiddle');
        const sketch = () => new Sketcher('XZ').bezierCurveTo([0, 10], points).done();
        expectSolid(sketch().revolve(), volume);
        expectSolid(new Sketches([sketch()]).revolve(), volume);
      }
    );

    it('takes an outline with a line on the axis', () => {
      const sketch = new Sketcher('XZ').vLine(4).hLine(3).vLine(6).hLine(-3).done();
      expectSolid(sketch.revolve(), 54 * Math.PI);
    });

    it.each<[string, PointInput, { origin?: PointInput }]>([
      ['axis', [NaN, 0, 1], {}],
      ['origin', [0, 0, 1], { origin: [NaN, 0, 0] }],
    ])('reports an %s that is not a number', (_name, axis, config) => {
      const sketch = new Sketcher('XZ').hLine(10).vLine(10).hLine(-10).done();
      expect(() => sketch.revolve(axis, config)).toThrow('REVOLVE_INVALID_AXIS');
      expect(() => new Sketches([sketch]).revolve(axis, config)).toThrow('REVOLVE_INVALID_AXIS');
      sketch.delete();
    });

    it.each<[string, (pen: Sketcher) => Sketcher]>([
      ['only one end on the axis', (pen) => pen.hLine(10).vLine(10)],
      ['only a line on the axis', (pen) => pen.vLine(10)],
      [
        'only a line and a curve on the axis',
        (pen) => pen.vLine(4).cubicBezierCurveTo([0, 10], [0, 6], [0, 8]),
      ],
    ])('refuses an outline with %s', (_name, path) => {
      const sketch = path(new Sketcher('XZ')).done();
      expect(() => sketch.revolve()).toThrow('WIRE_NOT_CLOSED');
      expect(() => new Sketches([sketch]).revolve()).toThrow('WIRE_NOT_CLOSED');
      sketch.delete();
    });
  });

  it('loftWith() refuses an open sketch and leaves every profile as it was', () => {
    const open = new Sketcher().hLine(10).vLine(10).done();
    const pieces = [
      sketchRectangle(10, 10, { origin: 5 }),
      sketchCircle(2, { origin: [20, 0, 5] }),
    ];
    expect(() => open.loftWith(new Sketches(pieces))).toThrow('WIRE_NOT_CLOSED');
    for (const [piece, area] of [
      [pieces[0], 100],
      [pieces[1], 4 * Math.PI],
    ] as const) {
      using outline = piece?.face();
      expect(outline && unwrap(measureArea(outline))).toBeCloseTo(area, 0);
    }
    for (const sketch of [open, ...pieces]) sketch.delete();
  });

  it('loftWith() refuses an open later section', () => {
    const base = sketchRectangle(10, 10);
    const open = new Sketcher('XY', 5).hLine(10).vLine(10).done();
    expect(() => base.loftWith(open)).toThrow('WIRE_NOT_CLOSED');
    for (const sketch of [base, open]) sketch.delete();
  });

  it('loftWith() takes only the first sketch of a batch as a section', () => {
    const open = new Sketcher('XY', 5).hLine(10).vLine(10).done();
    const batch = new Sketches([sketchRectangle(10, 10, { origin: 5 }), open]);
    using solid = sketchRectangle(10, 10).loftWith(batch);
    expect(unwrap(measureVolume(solid))).toBeCloseTo(500, 6);
  });

  it('loftWith() makes a shell from open sketches', () => {
    const base = new Sketcher().hLine(10).vLine(10).done();
    using shell = base.loftWith(new Sketcher('XY', 5).hLine(10).vLine(10).done(), {}, true);
    expect(isShell(shell)).toBe(true);
    expect(unwrap(measureArea(shell))).toBeCloseTo(100, 6);
  });

  it('a compound sketch refuses an open inner outline', () => {
    const compoundAt = (origin: number, innerIsClosed: boolean) => {
      const inner = new Sketcher('XY', origin).hLine(4).vLine(4);
      return new CompoundSketch([
        sketchRectangle(20, 20, { origin }),
        innerIsClosed ? inner.close() : inner.done(),
      ]);
    };
    const compound = compoundAt(0, false);
    const closed = compoundAt(5, true);
    expect(() => compound.face()).toThrow('WIRE_NOT_CLOSED');
    expect(() => compound.extrude(5)).toThrow('WIRE_NOT_CLOSED');
    expect(() => compound.revolve([0, 1, 0])).toThrow('WIRE_NOT_CLOSED');
    expect(() => closed.loftWith(compound)).toThrow('WIRE_NOT_CLOSED');
    const single = sketchRectangle(20, 20, { origin: 5 });
    expect(() => single.loftWith(compound)).toThrow('WIRE_NOT_CLOSED');
    for (const sketch of [compound, closed, single]) sketch.delete();
  });

  it.each<[string, (batch: Sketches) => unknown]>([
    ['faces()', (batch) => batch.faces()],
    ['extrude()', (batch) => batch.extrude(5)],
    ['revolve()', (batch) => batch.revolve([0, 1, 0])],
  ])('%s of a batch with an open sketch consumes no sketch', (_name, run) => {
    const closed = sketchRectangle(10, 10);
    const batch = new Sketches([closed, new Sketcher().hLine(4).vLine(4).done()]);
    expect(() => run(batch)).toThrow('WIRE_NOT_CLOSED');
    using outline = closed.face();
    expect(unwrap(measureArea(outline))).toBeCloseTo(100, 6);
    batch.delete();
  });

  it('takes a closed outline that touches itself at a corner', () => {
    const sketch = new Sketcher()
      .hLine(1)
      .vLine(1)
      .hLine(1)
      .vLine(1)
      .hLine(-1)
      .vLine(-1)
      .hLine(-1)
      .close();
    using outline = sketch.face();
    expect(unwrap(measureArea(outline))).toBeCloseTo(2, 6);
    sketch.delete();
  });

  it('refuses an open wire as a hole of a face', () => {
    const outer = new Sketcher().hLine(10).vLine(10).hLine(-10).close();
    const open = new Sketcher().movePointerTo([2, 2]).hLine(4).vLine(4).done();
    expect(unwrapErr(face(outer.wire, [open.wire])).code).toBe('WIRE_NOT_CLOSED');
    outer.delete();
    open.delete();
  });
});

describe('Sketch class', () => {
  it('clone creates an independent copy', () => {
    const sketch = sketchRectangle(10, 20);
    const cloned = sketch.clone();
    expect(cloned).toBeDefined();
  });

  it('wires returns a wire clone', () => {
    const sketch = sketchRectangle(10, 20);
    expect(sketch.wires()).toBeDefined();
  });

  it('faces returns a face', () => {
    const sketch = sketchRectangle(10, 20);
    expect(sketch.faces()).toBeDefined();
  });

  it('face returns a measurable face', () => {
    const sketch = sketchRectangle(10, 20);
    const f = sketch.face();
    expect(unwrap(measureArea(f))).toBeCloseTo(200, 0);
  });

  it('extrude with custom direction', () => {
    const solid = sketchRectangle(10, 10).extrude(5, { extrusionDirection: [1, 0, 1] });
    expect(solid).toBeDefined();
  });

  it('extrude with twist', () => {
    const solid = sketchRectangle(10, 10).extrude(10, { twistAngle: 45 });
    expect(solid).toBeDefined();
  });

  it('extrude with profile', (ctx) => {
    skipIfDiverges(ctx, 'extrudeFns.complexExtrudeLaw');
    const solid = sketchRectangle(10, 10).extrude(10, {
      extrusionProfile: { profile: 'linear', endFactor: 0.5 },
    });
    expect(solid).toBeDefined();
  });

  it('revolve creates a solid of revolution', () => {
    const sketch = new Sketcher('XZ').movePointerTo([5, 0]).hLine(5).vLine(5).hLine(-5).close();
    const solid = sketch.revolve([0, 0, 1]);
    expect(solid).toBeDefined();
  });

  it('loftWith creates a lofted solid', () => {
    const s1 = sketchRectangle(10, 10);
    const s2 = sketchCircle(5, { plane: 'XY', origin: 10 });
    const solid = s1.loftWith(s2);
    expect(unwrap(measureVolume(solid))).toBeGreaterThan(0);
  });
});

describe('Sketches collection', () => {
  it('wires returns compound wires', () => {
    const collection = new Sketches([sketchRectangle(10, 10), sketchCircle(5, { origin: 20 })]);
    expect(collection.wires()).toBeDefined();
  });

  it('faces returns compound faces', () => {
    const collection = new Sketches([sketchRectangle(10, 10), sketchCircle(5, { origin: 20 })]);
    expect(collection.faces()).toBeDefined();
  });

  it('extrude extrudes all sketches', () => {
    const collection = new Sketches([sketchRectangle(10, 10), sketchCircle(5, { origin: 20 })]);
    expect(collection.extrude(5)).toBeDefined();
  });

  it('revolve revolves all sketches', () => {
    // About the Y axis, which lies in the sketches' plane: each square sweeps
    // a ring of rectangular section, π·(R² - r²)·h.
    const s1 = new Sketcher().movePointerTo([5, 0]).hLine(5).vLine(5).hLine(-5).close();
    const s2 = new Sketcher().movePointerTo([15, 0]).hLine(3).vLine(3).hLine(-3).close();
    using rings = new Sketches([s1, s2]).revolve([0, 1, 0]);
    const expected = Math.PI * ((10 ** 2 - 5 ** 2) * 5 + (18 ** 2 - 15 ** 2) * 3);
    expect(unwrap(measureVolume(rings))).toBeCloseTo(expected, 2);
  });
});

describe('makeBaseBox', () => {
  it('creates a box with correct volume', () => {
    expect(unwrap(measureVolume(makeBaseBox(10, 20, 30)))).toBeCloseTo(6000, 0);
  });
});

describe('Sketcher 3D tangentArcTo edge cases', () => {
  it('quarter-circle tangent arc produces extrudable solid', () => {
    const sketch = new Sketcher().lineTo([5, 0]).tangentArcTo([10, 5]).lineTo([0, 10]).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    expect(vol).toBeGreaterThan(0);
  });

  it('tangent arc with near-vertical previous edge', () => {
    const sketch = new Sketcher().lineTo([0, 5]).tangentArcTo([5, 10]).lineTo([0, 10]).close();
    expect(sketch).toBeDefined();
  });

  it('tangent arc relative variant on XZ plane', () => {
    const sketch = new Sketcher('XZ').hLine(5).tangentArc(5, 5).lineTo([0, 10]).close();
    expect(sketch).toBeDefined();
  });

  it('consecutive tangent arcs form a smooth path', () => {
    const sketch = new Sketcher()
      .lineTo([5, 0])
      .tangentArcTo([10, 5])
      .tangentArcTo([15, 0])
      .lineTo([15, -5])
      .lineTo([0, -5])
      .close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    expect(vol).toBeGreaterThan(0);
  });
});

describe('Sketcher 3D closeWithMirror', () => {
  it('closeWithMirror on XZ plane', () => {
    const sketch = new Sketcher('XZ').hLine(5).vLine(5).hLine(5).closeWithMirror();
    expect(sketch).toBeDefined();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    expect(vol).toBeGreaterThan(0);
  });

  it('closes a line and arc profile on one side of its chord into its exact outline', () => {
    // A 5 x 10 rectangle with a half disc of radius 2.5 on either short side.
    const sketch = new Sketcher('XZ')
      .vLine(5)
      .threePointsArcTo([5, 5], [2.5, 7.5])
      .vLine(-5)
      .closeWithMirror();
    expect(unwrap(measureVolume(sketch.extrude(1)))).toBeCloseTo(50 + Math.PI * 2.5 ** 2, 6);
  });
});

describe('Sketcher 3D volume parity', () => {
  it('hLine/vLine rectangle matches expected volume exactly', () => {
    const sketch = new Sketcher().hLine(10).vLine(10).hLine(-10).close();
    expect(unwrap(measureVolume(sketch.extrude(5)))).toBeCloseTo(500, 2);
  });

  it('sagittaArcTo preserves original sagitta direction', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.sagittaArcTo');
    const sketch = new Sketcher().sagittaArcTo([10, 0], 3).lineTo([10, -5]).lineTo([0, -5]).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // Verified against original Sketcher output (old code: 28.63)
    expect(vol).toBeCloseTo(28.63, 0);
  });

  it('bulgeArcTo preserves original bulge direction', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.bulgeArcTo');
    const sketch = new Sketcher().bulgeArcTo([10, 0], 0.5).lineTo([10, -5]).lineTo([0, -5]).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // Verified against original Sketcher output (old code: 67.47)
    expect(vol).toBeCloseTo(67.47, 0);
  });

  it('halfEllipseTo matches original geometry', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.halfEllipseTo');
    const sketch = new Sketcher()
      .halfEllipseTo([10, 0], 5)
      .lineTo([10, -5])
      .lineTo([0, -5])
      .close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // Verified against original Sketcher output (old code: 89.27)
    expect(vol).toBeCloseTo(89.27, 0);
  });

  it('ellipseTo matches original geometry', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.ellipseTo');
    const sketch = new Sketcher().ellipseTo([10, 0], 3, 5).lineTo([10, -5]).lineTo([0, -5]).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // Verified against original Sketcher output (old code: 115.45)
    expect(vol).toBeCloseTo(115.45, 0);
  });

  it('smoothSplineTo matches original geometry', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.smoothSplineTo');
    const sketch = new Sketcher().hLine(5).smoothSplineTo([10, 5]).lineTo([0, 10]).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // Verified against original Sketcher output (old code: 62.5)
    expect(vol).toBeCloseTo(62.5, 0);
  });
});

describe('Sketcher 3D inherited capabilities', () => {
  it('customCorner applies fillet between segments', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.customCornerFillet');
    const sketch = new Sketcher().hLine(10).customCorner(1).vLine(10).hLine(-10).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // 10×10 square minus one radius-1 quarter-circle corner: 100 - (1 - π/4) ≈ 99.785
    expect(vol).toBeCloseTo(99.785, 1);
  });

  it('customCorner applies chamfer between segments', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.customCornerChamfer');
    const sketch = new Sketcher().hLine(10).customCorner(1, 'chamfer').vLine(10).hLine(-10).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // 10×10 square minus one radius-1 chamfer triangle: 100 - 0.5 = 99.5
    expect(vol).toBeCloseTo(99.5, 1);
  });

  it('closeWithCustomCorner fillets the closing corner', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.closeWithCustomCorner');
    const sketch = new Sketcher().hLine(10).vLine(10).hLine(-10).closeWithCustomCorner(1);
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // 10×10 square minus one radius-1 quarter-circle corner: 100 - (1 - π/4) ≈ 99.785
    expect(vol).toBeCloseTo(99.785, 1);
  });

  it('penPosition returns current 2D coordinates', () => {
    const sketcher = new Sketcher().hLine(10).vLine(5);
    const [x, y] = sketcher.penPosition;
    expect(x).toBeCloseTo(10, 5);
    expect(y).toBeCloseTo(5, 5);
  });

  it('penAngle returns tangent direction in degrees', () => {
    const sketcher = new Sketcher().hLine(10);
    expect(sketcher.penAngle).toBeCloseTo(0, 5);

    const sketcher2 = new Sketcher().vLine(10);
    expect(sketcher2.penAngle).toBeCloseTo(90, 5);
  });

  it('penAngle returns 0 before any drawing', () => {
    const sketcher = new Sketcher();
    expect(sketcher.penAngle).toBe(0);
  });

  it('customCorner works on non-XY planes', (ctx) => {
    skipIfDiverges(ctx, 'sketcher3d.customCornerNonXY');
    const sketch = new Sketcher('XZ').hLine(10).customCorner(2).vLine(10).hLine(-10).close();
    const vol = unwrap(measureVolume(sketch.extrude(1)));
    // 10×10 square minus one radius-2 quarter-circle corner: 100 - (4 - π) ≈ 99.142
    expect(vol).toBeCloseTo(99.142, 1);
  });
});
