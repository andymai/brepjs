// @vitest-environment node
/**
 * Curve types on the manifold kernel.
 *
 * The native 2D curves keep circles, arcs and ellipses in one conic form, so the
 * type and the conic data must come from the shape of the conic. The names must
 * be the names of `CurveType`, because the 2D code and the callers match them.
 */
import { describe, it, beforeAll, expect } from 'vitest';
import { initKernel } from './setup.js';
import { getKernel, getKernel2D } from '@/kernel/index.js';
import {
  blueprintToContour,
  draw,
  drawCircle,
  drawEllipse,
  drawRectangle,
  drawSingleEllipse,
  getCurveType,
  measureVolume,
  unwrap,
  withKernel,
} from '@/index.js';
import Blueprint from '@/2d/blueprints/blueprint.js';
import { Curve2D } from '@/2d/lib/curve2D.js';
import type { Edge } from '@/core/shapeTypes.js';

beforeAll(async () => {
  await initKernel('manifold');
}, 60_000);

/** Radii of each `A` command in the paths, larger one first. */
function arcRadii(paths: string[] | string[][]): number[][] {
  return [
    ...paths
      .flat()
      .join(' ')
      .matchAll(/A ([\d.]+) ([\d.]+)/g),
  ].map((m) => [Number(m[1]), Number(m[2])].sort((a, b) => b - a));
}

describe('manifold 2D curve types', () => {
  it('names each native curve as the other kernels do', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const circle = k.makeCircle2d(0, 0, 5);
      expect(k.getCurve2dType(k.makeLine2d(0, 0, 1, 0))).toBe('LINE');
      expect(k.getCurve2dType(circle)).toBe('CIRCLE');
      expect(k.getCurve2dType(k.scaleCurve2d(circle, 3, 1, 1))).toBe('CIRCLE');
      expect(k.getCurve2dType(k.makeEllipse2d(0, 0, 10, 5))).toBe('ELLIPSE');
      expect(k.getCurve2dType(k.makeEllipse2d(0, 0, 5, 5))).toBe('CIRCLE');
      expect(
        k.getCurve2dType(
          k.makeBezier2d([
            [0, 0],
            [1, 2],
            [2, 0],
          ])
        )
      ).toBe('BEZIER_CURVE');
    });
  });

  it('reads a circle that a diagonal affinity stretched as an ellipse', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const stretched = k.affinityTransform2d(k.makeCircle2d(1, 2, 10), 0, 0, 1, 1, 2);
      expect(k.getCurve2dType(stretched)).toBe('ELLIPSE');
      expect(k.getCurve2dCircleData(stretched)).toBeNull();
      const data = k.getCurve2dEllipseData(stretched);
      expect(data?.majorRadius).toBeCloseTo(20, 9);
      expect(data?.minorRadius).toBeCloseTo(10, 9);
      // The affinity keeps the [1, 1] axis, so the major axis is at right angles to it.
      expect(Math.abs(Math.tan(data?.xAxisAngle ?? NaN) + 1)).toBeLessThan(1e-9);
      expect(data?.isDirect).toBe(true);
    });
  });

  it.each([true, false])('gives the direction of a full circle and ellipse (sense %s)', (sense) => {
    const directions = (kernel: string): boolean[] =>
      withKernel(kernel, () => {
        const k = getKernel2D();
        const circle = k.makeCircle2d(1, 2, 10, sense);
        const ellipse = k.makeEllipse2d(1, 2, 10, 5, 1, 1, sense);
        const read = () => [
          k.getCurve2dCircleData(circle)?.isDirect ?? sense,
          k.getCurve2dEllipseData(ellipse)?.isDirect ?? sense,
        ];
        const forward = read();
        k.reverseCurve2d(circle);
        k.reverseCurve2d(ellipse);
        return [...forward, ...read()];
      });
    expect(directions('manifold')).toEqual([sense, sense, !sense, !sense]);
    expect(directions('occt-wasm')).toEqual([sense, sense, !sense, !sense]);
  });

  describe.each([
    ['counter-clockwise', 0.2, 1.2, true],
    ['clockwise', 0.2, 1.2, false],
    ['past the X axis', 5, 1, true],
    ['between equal angles', 1, 1, true],
    ['over a full turn', 0, 2 * Math.PI, false],
    ['over a full turn, less a rounding error', 0, 1e-13 - 2 * Math.PI, true],
  ])('an ellipse arc that runs %s', (_name, from, to, sense) => {
    const arcPoints = (kernel: string, reversed: boolean, offset: number): number[] =>
      withKernel(kernel, () => {
        const k = getKernel2D();
        const arc = k.makeEllipseArc2d(1, 2, 5, 3, from, to, 1, 1, sense);
        if (reversed) k.reverseCurve2d(arc);
        const shown = offset === 0 ? arc : k.offsetCurve2d(arc, offset);
        // The manifold kernel gives an offset curve as an OCCT curve.
        const reader = offset === 0 ? k : getKernel('occt-wasm');
        const { first, last } = reader.getCurve2dBounds(shown);
        return [0, 0.5, 1].flatMap((t) =>
          reader.evaluateCurve2d(shown, first + (last - first) * t)
        );
      });

    it.each([
      [false, 0],
      [true, 0],
      [false, 1],
      [true, 1],
    ])('has the points of the OCCT arc (reversed %s, offset %s)', (reversed, offset) => {
      const expected = arcPoints('occt-wasm', reversed, offset);
      const actual = arcPoints('manifold', reversed, offset);
      expect(actual).toHaveLength(6);
      actual.forEach((value, i) => {
        expect(value).toBeCloseTo(expected[i] ?? NaN, 6);
      });
    });
  });

  it.each([true, false])('offsets a reversed ellipse to its left (sense %s)', (sense) => {
    const width = (kernel: string): number =>
      withKernel(kernel, () => {
        const k = getKernel2D();
        const ellipse = k.makeEllipse2d(0, 0, 5, 3, 1, 0, sense);
        k.reverseCurve2d(ellipse);
        const box = k.createBoundingBox2d();
        k.addCurveToBBox2d(box, k.offsetCurve2d(ellipse, 1), 1e-6);
        const { xMin, xMax } = k.getBBox2dBounds(box);
        return xMax - xMin;
      });
    expect(width('manifold')).toBeCloseTo(width('occt-wasm'), 2);
  });

  it.each([
    ['circle', 5],
    ['ellipse', 3],
  ])('splits, follows and crosses a clockwise %s arc', (_name, minor) => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const arc = new Curve2D(k.makeEllipseArc2d(0, 0, 5, minor, 2, 0.5, 1, 0, false));
      const { firstParameter: first, lastParameter: last } = arc;
      expect(last - first).toBeCloseTo(1.5, 9);

      const at = (f: number) => arc.value(first + f * (last - first));
      const pieces = arc.splitAt([first + 0.5, first + 1]);
      expect(pieces).toHaveLength(3);
      pieces.forEach((piece, i) => {
        const [px, py] = k.evaluateCurve2d(piece.wrapped, piece.firstParameter);
        expect(px).toBeCloseTo(at(i / 3)[0], 12);
        expect(py).toBeCloseTo(at(i / 3)[1], 12);
      });

      const [x, y] = at(0.5);
      const [tx, ty] = arc.tangentAt(0.5);
      const [nx, ny] = at(0.51);
      expect(tx * (nx - x) + ty * (ny - y)).toBeGreaterThan(0);

      const crossing = k.intersectCurves2d(arc.wrapped, k.makeLine2d(0, 0, 2 * x, 2 * y), 1e-6);
      expect(crossing.points).toHaveLength(1);
      expect(crossing.points[0]?.[0]).toBeCloseTo(x, 6);
      expect(crossing.points[0]?.[1]).toBeCloseTo(y, 6);
    });
  });

  it('offsets a circle arc over one turn on its whole length', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const arc = k.makeEllipseArc2d(0, 0, 5, 5, 0, 2 * Math.PI + 0.1);
      const box = k.createBoundingBox2d();
      k.addCurveToBBox2d(box, k.offsetCurve2d(arc, 1), 1e-6);
      const { xMin, xMax, yMin, yMax } = k.getBBox2dBounds(box);
      expect(xMax - xMin).toBeCloseTo(12, 1);
      expect(yMax - yMin).toBeCloseTo(12, 1);
    });
  });

  it('measures from an arc of its own to a curve of the other kernel', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const arc = k.trimCurve2d(k.makeCircle2d(0, 0, 5, false), -1, 0);
      const spoke = (from: number) => {
        const [x, y] = [Math.cos(0.5), Math.sin(0.5)];
        // An offset is a curve of the other kernel.
        return k.offsetCurve2d(k.makeLine2d(from * x, from * y, 9 * x, 9 * y), 0);
      };
      expect(new Curve2D(arc).distanceFrom(new Curve2D(spoke(4)))).toBeCloseTo(0, 6);
      expect(new Curve2D(spoke(7)).distanceFrom(new Curve2D(arc))).toBeCloseTo(2, 6);
    });
  });

  it('keeps the start of a whole ellipse that does not start on its major axis', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const arc = k.makeEllipseArc2d(0, 0, 5, 3, Math.PI / 2, (5 * Math.PI) / 2);
      const offset = k.offsetCurve2d(arc, 1);
      const [x, y] = k.evaluateCurve2d(offset, k.getCurve2dBounds(offset).first);
      expect(x).toBeCloseTo(0, 6);
      expect(y).toBeCloseTo(4, 6);
    });
  });

  it('loads an arc that an older version saved with a decreasing range', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const saved = { k: 'conic', c: [0, 0], u: [5, 0], v: [0, 5], a0: 2, a1: 0.5 };
      const arc = new Curve2D(k.deserializeCurve2d(JSON.stringify({ __nativeC2d: 1, c: saved })));
      expect(arc.firstPoint[0]).toBeCloseTo(5 * Math.cos(2), 9);
      expect(arc.lastPoint[0]).toBeCloseTo(5 * Math.cos(0.5), 9);
      expect(arc.boundingBox.bounds[1][1]).toBeCloseTo(5, 6);
    });
  });

  it('knows the direction of an outline of one closed curve', () => {
    withKernel('manifold', () => {
      const ellipse = drawSingleEllipse(5, 3);
      const mirrored = ellipse.mirror([1, 0], [0, 0], 'plane');
      expect(ellipse.blueprint.orientation).toBe('counterClockwise');
      expect(mirrored.blueprint.orientation).toBe('clockwise');
    });
  });

  it('puts a Bezier curve of degree 5 in a contour', () => {
    withKernel('manifold', () => {
      const outline = draw([0, 0])
        .bezierCurveTo(
          [10, 0],
          [
            [2, 4],
            [4, 6],
            [6, 6],
            [8, 4],
          ]
        )
        .close();
      const contour = unwrap(blueprintToContour(outline.blueprint));
      expect(contour.segments.length).toBeGreaterThan(1);
    });
  });

  it('gives the exact bounds of a circle, a turned ellipse and an arc', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const bounds = (curve: ReturnType<typeof k.makeCircle2d>): number[] => {
        const box = k.createBoundingBox2d();
        k.addCurveToBBox2d(box, curve, 0);
        const { xMin, yMin, xMax, yMax } = k.getBBox2dBounds(box);
        return [xMin, yMin, xMax, yMax];
      };
      const half = Math.sqrt((5 ** 2 + 3 ** 2) / 2);
      for (const [curve, expected] of [
        [k.makeCircle2d(1, 2, 5), [-4, -3, 6, 7]],
        [k.makeEllipse2d(0, 0, 5, 3, 1, 1), [-half, -half, half, half]],
        [k.makeEllipseArc2d(0, 0, 5, 3, 0, Math.PI), [-5, 0, 5, 3]],
        [k.makeEllipseArc2d(0, 0, 5, 3, 0, Math.PI, 1, 0, false), [-5, -3, 5, 0]],
        [k.makeEllipseArc2d(0, 0, 5, 3, 1, 9), [-5, -3, 5, 3]],
      ] as const) {
        bounds(curve).forEach((value, i) => {
          expect(value).toBeCloseTo(expected[i] ?? NaN, 9);
        });
      }
    });
  });

  it.each<{ name: string; poles: [number, number][] }>([
    {
      name: 'two turns in 1/24 of its range',
      poles: [
        [0, 0],
        [9.5802075, 0.3],
        [9.370415, 0.7],
        [9.3706225, 1],
      ],
    },
    {
      name: 'degree 5 and four turns',
      poles: [
        [0, 0],
        [6, 9],
        [-9, -12],
        [14, 12],
        [-6, -9],
        [3, 1],
      ],
    },
  ])('gives the exact bounds of a Bezier curve with $name', ({ poles }) => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const curve = k.makeBezier2d(poles);
      const box = k.createBoundingBox2d();
      k.addCurveToBBox2d(box, curve, 0);
      const points = Array.from({ length: 20_001 }, (_, i) => k.evaluateCurve2d(curve, i / 20_000));
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
      const { xMin, yMin, xMax, yMax } = k.getBBox2dBounds(box);
      const largest = [-Math.min(...xs), -Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      [-xMin, -yMin, xMax, yMax].forEach((value, i) => {
        expect(value).toBeGreaterThanOrEqual((largest[i] ?? NaN) - 1e-12);
        expect(value).toBeCloseTo(largest[i] ?? NaN, 6);
      });
    });
  });

  it('writes ellipses to SVG with both radii', () => {
    withKernel('manifold', () => {
      const plain = arcRadii(drawEllipse(10, 5).toSVGPaths());
      expect(plain.length).toBeGreaterThan(0);
      for (const [major, minor] of plain) {
        expect(major).toBeCloseTo(10, 6);
        expect(minor).toBeCloseTo(5, 6);
      }

      const skewed = arcRadii(drawCircle(10).stretch(2, [1, 1], [0, 0]).toSVGPaths());
      expect(skewed.length).toBeGreaterThan(0);
      for (const [major, minor] of skewed) {
        expect(major).toBeCloseTo(20, 6);
        expect(minor).toBeCloseTo(10, 6);
      }
    });
  });

  it('offsets an ellipse outward', () => {
    withKernel('manifold', () => {
      const { width, height } = drawEllipse(10, 6).offset(0.5).boundingBox;
      expect(width).toBeCloseTo(21, 3);
      expect(height).toBeCloseTo(13, 3);
    });
  });

  it('knows the direction of an outline made of two arcs', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const outline = (sense: boolean) => {
        const [from, to] = sense ? [Math.PI, 2 * Math.PI] : [Math.PI, 0];
        return new Blueprint([
          new Curve2D(k.makeEllipseArc2d(0, 0, 10, 6, from, to, 1, 0, sense)),
          new Curve2D(k.makeEllipseArc2d(0, 0, 10, 6, to, from, 1, 0, sense)),
        ]);
      };
      expect(outline(true).orientation).toBe('counterClockwise');
      expect(outline(false).orientation).toBe('clockwise');
    });
  });

  it('bridges a half ellipse to an ellipse segment', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const outline = new Blueprint([
        new Curve2D(k.makeEllipseArc2d(0, 0, 10, 5, 0, Math.PI)),
        new Curve2D(k.makeLine2d(-10, 0, 10, 0)),
      ]);
      try {
        const contour = unwrap(blueprintToContour(outline));
        expect(contour.segments[0]).toMatchObject({
          kind: 'EllipseArc',
          radii: { value: [expect.closeTo(10, 6), expect.closeTo(5, 6)] },
        });
      } finally {
        outline.delete();
      }
    });
  });
});

describe('manifold 3D curve types', () => {
  it('names the bezier and helix edges as CurveType does', () => {
    withKernel('manifold', () => {
      const k = getKernel();
      const bezier = k.makeBezierEdge([
        [0, 0, 0],
        [1, 2, 0],
        [2, 0, 0],
      ]);
      const helix = k.makeHelixWire(2, 10, 5);
      expect(getCurveType({ wrapped: bezier } as unknown as Edge)).toBe('BEZIER_CURVE');
      expect(k.curveType(helix)).toBe('BSPLINE_CURVE');
    });
  });

  it('keeps the straight edges of a B-rep wire as one segment each', () => {
    const occt = getKernel('occt-wasm');
    const corners: [number, number, number][] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 5, 0],
      [0, 5, 0],
    ];
    const edges = corners.map((p, i) =>
      occt.makeLineEdge(p, corners[(i + 1) % corners.length] ?? p)
    );
    const wire = occt.makeWire(edges);
    withKernel('manifold', () => {
      const k = getKernel();
      const face = k.makeFace(wire);
      if (!face) throw new Error('makeFace gave no face');
      const prism = k.extrude(face, [0, 0, 1], 3);
      expect(k.volume(prism)).toBeCloseTo(150, 9);
      expect(k.iterShapes(prism, 'vertex')).toHaveLength(8);
      expect(k.mesh(prism, { tolerance: 0.1, angularTolerance: 0.5 }).triangles).toHaveLength(36);
      k.dispose(prism);
    });
    for (const shape of [wire, ...edges]) occt.dispose(shape);
  });
});

describe('manifold 2D crossings', () => {
  const curves = {
    circle: () => getKernel2D().makeCircle2d(5, 0, 5),
    Bezier: () =>
      getKernel2D().makeBezier2d([
        [0, 0],
        [2, 8],
        [8, 8],
        [10, 0],
      ]),
  };

  // Each place is its own test, because the search on a Bezier curve is slow.
  const places = Object.entries(curves).flatMap(([name, make]) =>
    [0.1, 0.2, 0.3, 0.4].map((part) => ({ name, make, part }))
  );

  it.each(places)(
    'finds a line that crosses a $name at $part of its range at each angle from 5 to 175 degrees',
    ({ make, part }) => {
      withKernel('manifold', () => {
        const k = getKernel2D();
        const curve = make();
        const { first, last } = k.getCurve2dBounds(curve);
        const { point, tangent } = k.evaluateCurve2dD1(curve, first + part * (last - first));
        const [x, y] = point;
        for (let degrees = 5; degrees < 180; degrees += 5) {
          const direction = Math.atan2(tangent[1], tangent[0]) + (degrees * Math.PI) / 180;
          const dx = Math.cos(direction);
          const dy = Math.sin(direction);
          const line = k.makeLine2d(x - 17 * dx, y - 17 * dy, x + 24 * dx, y + 24 * dy);
          const { points } = k.intersectCurves2d(line, curve, 1e-9);
          const nearest = Math.min(...points.map((p) => Math.hypot(p[0] - x, p[1] - y)));
          expect(nearest, `${degrees} degrees at ${part}`).toBeLessThan(1e-9);
        }
      });
    }
  );

  it('finds both crossings of a line just below the top of a curve', () => {
    withKernel('manifold', () => {
      const k = getKernel2D();
      const line = k.makeLine2d(0, 5.9999, 10, 5.9999);
      const { points } = k.intersectCurves2d(line, curves.Bezier(), 1e-9);
      expect(points).toHaveLength(2);
    });
  });

  it('cuts a disk from the middle of a turned rectangle', () => {
    withKernel('manifold', () => {
      const sketch = drawRectangle(20, 10).rotate(30).cut(drawCircle(6)).sketchOnPlane();
      // The disk without its two parts above and below the rectangle.
      const outside = 36 * Math.acos(5 / 6) - 5 * Math.sqrt(11);
      const removed = 36 * Math.PI - 2 * outside;
      using solid = sketch.extrude(1);
      expect(unwrap(measureVolume(solid))).toBeCloseTo(200 - removed, 0);
    });
  });
});
