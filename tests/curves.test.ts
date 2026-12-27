/**
 * Tests for src/2d/curves.ts — 2D-to-3D curve projection and transformation.
 *
 * Covers curvesAsEdgesOnFace (bounds/native scale modes), edgeToCurve
 * backward orientation, and 2D transformation factories.
 */
/* eslint-disable @typescript-eslint/no-non-null-assertion -- test array indexing */

import { describe, it, expect, beforeAll } from 'vitest';
import { initKernel, currentKernel } from './setup.js';
import {
  box,
  cylinder,
  cut,
  mirror,
  getFaces,
  getEdges,
  meshEdges,
  isOk,
  isErr,
  unwrap,
  castShape,
  isEdge,
  isFace,
  uvBounds,
  pointOnSurface,
  curveStartPoint,
  curveEndPoint,
  curveIsClosed,
  curveLength,
  curvePointAt,
  getBounds,
  sketchRectangle,
  translate,
  drawCircle,
  createNamedPlane,
  type Edge,
  type Sketch,
  type Solid,
} from '@/index.js';
import {
  curvesAsEdgesOnFace,
  curvesAsEdgesOnPlane,
  edgeToCurve,
  curvesBoundingBox,
  stretchTransform2d,
  translationTransform2d,
  mirrorTransform2d,
  rotateTransform2d,
  scaleTransform2d,
  transformCurves,
} from '@/2d/curves.js';
import { Curve2D } from '@/2d/lib/index.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelType } from '@/kernel/types.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('curvesAsEdgesOnFace', () => {
  it('projects curves onto a planar face with default (original) scale', () => {
    const b = box(10, 10, 10);
    const face = getFaces(b)[0]!;
    // Create a simple 2D line curve
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 5, 5));

    const result = curvesAsEdgesOnFace([curve], face, 'original');
    expect(isOk(result)).toBe(true);
    const edges = unwrap(result);
    expect(edges.length).toBe(1);
  });

  it('projects curves onto a planar face with bounds scale mode', () => {
    const b = box(10, 10, 10);
    const face = getFaces(b)[0]!;
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 0.5, 0.5));

    const result = curvesAsEdgesOnFace([curve], face, 'bounds');
    expect(isOk(result)).toBe(true);
    const edges = unwrap(result);
    expect(edges.length).toBe(1);
  });

  it('projects curves onto a planar face with native scale mode', () => {
    const b = box(10, 10, 10);
    const face = getFaces(b)[0]!;
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 5, 5));

    const result = curvesAsEdgesOnFace([curve], face, 'native');
    expect(isOk(result)).toBe(true);
    const edges = unwrap(result);
    expect(edges.length).toBe(1);
  });

  it('projects curves onto a cylindrical face with original scale', (ctx) => {
    skipIfDiverges(ctx, 'curves.cylinderUnwrapOriginal');
    const kernel = getKernel();
    const cyl = cylinder(5, 10);
    const cylFace = getFaces(cyl).find((f) => kernel.surfaceType(f.wrapped) === 'cylinder');
    expect(cylFace).toBeDefined();
    if (!cylFace) return;

    const surf = kernel.extractSurfaceFromFace(cylFace.wrapped);
    const cylData = kernel.getSurfaceCylinderData(surf);
    expect(cylData).not.toBeNull();
    expect(cylData?.radius).toBeCloseTo(5, 6);
    expect(cylData?.isDirect).toBe(true);

    const curve = new Curve2D(kernel.makeLine2d(0, 0, 1, 1));
    const result = curvesAsEdgesOnFace([curve], cylFace, 'original');
    expect(isOk(result)).toBe(true);
  });

  // Regression for occt-wasm reverseSurfaceU (brepjs#1881): sketching onto an
  // indirect (left-handed) cylindrical face — produced by mirroring a cylinder —
  // previously threw `reverseSurfaceU is not yet implemented`. It must now map
  // the profile onto a small finite patch, not NaN or the full circumference.
  it.skipIf(currentKernel === 'brepkit' || currentKernel === 'manifold')(
    'projects curves onto an indirect (mirrored) cylindrical face',
    () => {
      const kernel = getKernel();
      const mcyl = mirror(cylinder(5, 10), { normal: [1, 0, 0] });
      const cylFace = getFaces(mcyl).find((f) => kernel.surfaceType(f.wrapped) === 'cylinder');
      expect(cylFace).toBeDefined();
      if (!cylFace) return;

      const cylData = kernel.getSurfaceCylinderData(kernel.extractSurfaceFromFace(cylFace.wrapped));
      expect(cylData?.radius).toBeCloseTo(5, 6);
      expect(cylData?.isDirect).toBe(false); // genuinely indirect → reversal path

      const curve = new Curve2D(kernel.makeLine2d(8, 2, 14, 6));
      const result = curvesAsEdgesOnFace([curve], cylFace, 'original');
      expect(isOk(result)).toBe(true);

      const edges = unwrap(result);
      expect(edges.length).toBeGreaterThan(0);
      const first = edges[0];
      if (!first) throw new Error('expected at least one edge');
      const m = meshEdges(first);
      expect(m.lines.length).toBeGreaterThan(0);
      let maxAbsXY = 0;
      for (let i = 0; i < m.lines.length; i += 3) {
        expect(Number.isFinite(m.lines[i])).toBe(true);
        maxAbsXY = Math.max(maxAbsXY, Math.hypot(m.lines[i] ?? NaN, m.lines[i + 1] ?? NaN));
      }
      // Points lie on the radius-5 cylinder, not scattered/NaN.
      expect(maxAbsXY).toBeCloseTo(5, 1);
      for (const e of edges) e[Symbol.dispose]();
    }
  );

  // occt-wasm reads gp_Cylinder::Direct() via the facade's getFaceCylinderData;
  // occt reads it directly and brepkit hardcodes true. This guards that
  // occt-wasm reports the surface's true handedness for a reversed face rather
  // than being thrown off by face orientation.
  it.skipIf(currentKernel !== 'occt-wasm')(
    'reports isDirect independent of face orientation (reversed bore)',
    () => {
      const kernel = getKernel();
      // A tube's inner bore is a REVERSED cylindrical face; its handedness must
      // still match gp_Cylinder::Direct() (true), not the inward-pointing normal.
      const tube = unwrap(cut(cylinder(5, 10), cylinder(2, 10)));
      const bore = getFaces(tube).find(
        (f) =>
          kernel.surfaceType(f.wrapped) === 'cylinder' &&
          kernel.shapeOrientation(f.wrapped) === 'reversed'
      );
      expect(bore).toBeDefined();
      if (!bore) return;

      const cylData = kernel.getSurfaceCylinderData(kernel.extractSurfaceFromFace(bore.wrapped));
      expect(cylData?.radius).toBeCloseTo(2, 6);
      expect(cylData?.isDirect).toBe(true);
    }
  );

  describe('bounds scale mode covers the whole face', () => {
    const unitSquare = () => {
      const kernel = getKernel();
      return [
        new Curve2D(kernel.makeLine2d(0, 0, 1, 0)),
        new Curve2D(kernel.makeLine2d(1, 0, 1, 1)),
        new Curve2D(kernel.makeLine2d(1, 1, 0, 1)),
        new Curve2D(kernel.makeLine2d(0, 1, 0, 0)),
      ];
    };

    const cylinderSide = (shape: Solid) =>
      getFaces(shape).find((f) => getKernel().surfaceType(f.wrapped) === 'cylinder')!;

    const expectExtent = (edges: Edge[], expected: number[]) => {
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      for (const e of edges) {
        const { lines } = meshEdges(e, { tolerance: 1e-3, angularTolerance: 0.05 });
        for (let i = 0; i < lines.length; i++) {
          lo[i % 3] = Math.min(lo[i % 3]!, lines[i]!);
          hi[i % 3] = Math.max(hi[i % 3]!, lines[i]!);
        }
      }
      expected.forEach((v, i) => {
        expect([...lo, ...hi][i]).toBeCloseTo(v, 2);
      });
    };

    it('on a cylinder', () => {
      const edges = unwrap(
        curvesAsEdgesOnFace(unitSquare(), cylinderSide(cylinder(5, 10)), 'bounds')
      );

      expectExtent(edges, [-5, -5, 0, 5, 5, 10]);
    });

    it('on a cylinder whose axial range does not start at zero', () => {
      const cutter = translate(box(20, 20, 20), [-10, -10, -16]);
      const face = cylinderSide(unwrap(cut(cylinder(5, 10), cutter)));
      expect(uvBounds(face).vMin).toBeCloseTo(4, 6);

      const edges = unwrap(curvesAsEdgesOnFace(unitSquare(), face, 'bounds'));

      expectExtent(edges, [-5, -5, 4, 5, 5, 10]);
    });

    it('on a half cylinder whose angular range does not start at zero', (ctx) => {
      skipIfDiverges(ctx, 'curves.trimmedFaceUvBounds');
      const cutter = translate(box(20, 20, 20), [0, -10, -5]);
      const face = cylinderSide(unwrap(cut(cylinder(5, 10), cutter)));
      expect(uvBounds(face).uMin).toBeCloseTo(Math.PI / 2, 6);

      const edges = unwrap(curvesAsEdgesOnFace(unitSquare(), face, 'bounds'));

      expectExtent(edges, [-5, -5, 0, 0, 5, 10]);
    });

    it('keeps the proportions of the sketch on a cylinder', () => {
      const face = cylinderSide(cylinder(5, 10));

      const line = new Curve2D(getKernel().makeLine2d(0.2, 0.1, 0.2, 0.7));
      const edge = unwrap(curvesAsEdgesOnFace([line], face, 'bounds'))[0]!;

      const [start, end] = [pointOnSurface(face, 0.2, 0.1), pointOnSurface(face, 0.2, 0.7)];
      curveStartPoint(edge).forEach((v, i) => {
        expect(v).toBeCloseTo(start[i]!, 6);
      });
      curveEndPoint(edge).forEach((v, i) => {
        expect(v).toBeCloseTo(end[i]!, 6);
      });
    });

    it('wraps a circle as an ellipse of half the turn and half the height', () => {
      const face = cylinderSide(cylinder(5, 10));

      const circle = drawCircle(0.25).translate([0.5, 0.5]);
      const { wire } = circle.sketchOnFace(face, 'bounds') as Sketch;

      const a = 0.25 * 2 * Math.PI * 5;
      const b = 0.25 * 10;
      const h = ((a - b) / (a + b)) ** 2;
      const ellipsePerimeter = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
      expect(curveIsClosed(wire)).toBe(true);
      expect(curveLength(wire)).toBeCloseTo(ellipsePerimeter, 2);
      expect(getBounds(wire).zMin).toBeCloseTo(2.5, 2);
      expect(getBounds(wire).zMax).toBeCloseTo(7.5, 2);
    });

    it('on a planar face whose UV range does not start at zero', (ctx) => {
      skipIfDiverges(ctx, 'curves.trimmedFaceUvBounds');
      const face = sketchRectangle(10, 6).face();
      expect(uvBounds(face).uMin).toBeCloseTo(-5, 6);
      expect(uvBounds(face).vMin).toBeCloseTo(-3, 6);

      const edges = unwrap(curvesAsEdgesOnFace(unitSquare(), face, 'bounds'));

      expectExtent(edges, [-5, -3, 0, 5, 3, 0]);
    });
  });

  it('returns error for unsupported face type with original scale', () => {
    // A torus face is neither planar nor cylindrical — should fail with original scale
    const kernel = getKernel();
    const torus = kernel.makeTorus(10, 3);
    const torusFaces = kernel.iterShapes(torus, 'face');
    expect(torusFaces.length).toBeGreaterThan(0);
    const face = castShape(torusFaces[0]);
    if (!isFace(face)) throw new Error('expected a face');

    const curve = new Curve2D(kernel.makeLine2d(0, 0, 1, 1));
    const result = curvesAsEdgesOnFace([curve], face, 'original');
    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.code).toBe('UNSUPPORTED_FACE_TYPE');
    }
  });
});

describe('edgeToCurve', () => {
  it('extracts 2D parametric curve from an edge on a face', () => {
    const b = box(10, 10, 10);
    const face = getFaces(b)[0]!;
    const edges = getEdges(face);
    expect(edges.length).toBeGreaterThan(0);

    const curve = edgeToCurve(edges[0]!, face);
    expect(curve).toBeInstanceOf(Curve2D);
  });

  it('handles edges with different orientations', () => {
    const b = box(10, 10, 10);
    const faces = getFaces(b);
    // Test multiple edges to increase chance of hitting backward orientation
    for (const face of faces.slice(0, 2)) {
      const edges = getEdges(face);
      for (const edge of edges) {
        const curve = edgeToCurve(edge, face);
        expect(curve).toBeInstanceOf(Curve2D);
      }
    }
  });

  it.skipIf(currentKernel !== 'occt-wasm')(
    'reconstructs a real pcurve on occt-wasm, not a placeholder line',
    () => {
      // Regression: occt-wasm previously returned a fixed unit line (0,0)->(1,0)
      // for every edge (extent 1, identical for all). The real pcurve of a
      // 10-unit box edge spans ~10 units in the planar face's UV parameterization,
      // and adjacent edges map to distinct pcurves.
      const b = box(10, 10, 10);
      const face = getFaces(b)[0]!;
      const edges = getEdges(face);
      const bb0 = curvesBoundingBox([edgeToCurve(edges[0]!, face)]);
      const bb1 = curvesBoundingBox([edgeToCurve(edges[1]!, face)]);
      expect(bb0.width + bb0.height).toBeGreaterThan(5);
      const [c0x, c0y] = bb0.center;
      const [c1x, c1y] = bb1.center;
      expect(Math.abs(c0x - c1x) + Math.abs(c0y - c1y)).toBeGreaterThan(0.5);
    }
  );
});

describe('curvesBoundingBox', () => {
  it('computes bounding box for a set of curves', () => {
    const kernel = getKernel();
    const c1 = new Curve2D(kernel.makeLine2d(0, 0, 10, 10));
    const c2 = new Curve2D(kernel.makeLine2d(-5, -5, 5, 5));

    const bbox = curvesBoundingBox([c1, c2]);
    expect(bbox).toBeDefined();
  });
});

describe('curvesAsEdgesOnPlane', () => {
  it('projects 2D curves to 3D edges on a plane', () => {
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 5, 5));
    const plane = {
      origin: [0, 0, 0] as [number, number, number],
      xDir: [1, 0, 0] as [number, number, number],
      yDir: [0, 1, 0] as [number, number, number],
      zDir: [0, 0, 1] as [number, number, number],
    };

    const edges = curvesAsEdgesOnPlane([curve], plane);
    expect(edges.length).toBe(1);
  });
});

describe('2D transformation factories', () => {
  it('stretchTransform2d creates an affinity transformation', () => {
    const t = stretchTransform2d(2, [1, 0]);
    expect(t).toBeDefined();
  });

  it('stretchTransform2d with custom origin', () => {
    const t = stretchTransform2d(0.5, [0, 1], [5, 5]);
    expect(t).toBeDefined();
  });

  it('translationTransform2d creates a translation', () => {
    const t = translationTransform2d([10, 20]);
    expect(t).toBeDefined();
  });

  it('mirrorTransform2d with center mode', () => {
    const t = mirrorTransform2d([5, 5]);
    expect(t).toBeDefined();
  });

  it('mirrorTransform2d with axis mode', () => {
    const t = mirrorTransform2d([1, 0], [0, 0], 'axis');
    expect(t).toBeDefined();
  });

  it('rotateTransform2d creates a rotation', () => {
    const t = rotateTransform2d(Math.PI / 4);
    expect(t).toBeDefined();
  });

  it('rotateTransform2d with custom center', () => {
    const t = rotateTransform2d(Math.PI / 2, [5, 5]);
    expect(t).toBeDefined();
  });

  it('scaleTransform2d creates a uniform scale', () => {
    const t = scaleTransform2d(2);
    expect(t).toBeDefined();
  });

  it('scaleTransform2d with custom center', () => {
    const t = scaleTransform2d(0.5, [10, 10]);
    expect(t).toBeDefined();
  });
});

describe('transformCurves', () => {
  it('applies a transformation to curves', () => {
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 10, 10));
    const t = translationTransform2d([5, 5]);
    const transformed = transformCurves([curve], t);
    expect(transformed.length).toBe(1);
    expect(transformed[0]).toBeInstanceOf(Curve2D);
  });

  it('stretches a circle into an ellipse', () => {
    const kernel = getKernel();
    const circle = new Curve2D(kernel.makeCircle2d(0, 0, 10));

    const [ellipse] = transformCurves([circle], stretchTransform2d(2, [1, 0]));

    const { width, height } = curvesBoundingBox([ellipse!]);
    expect(width).toBeCloseTo(40, 6);
    expect(height).toBeCloseTo(20, 6);
  });

  it.each([1e-7, 0.5, Math.PI, 5])('puts a full circle turned by %d on a plane', (angle) => {
    const kernel = getKernel();
    const circle = new Curve2D(kernel.makeCircle2d(3, 0, 10));
    const turned = transformCurves([circle], rotateTransform2d(angle));

    const [edge] = curvesAsEdgesOnPlane(turned, unwrap(createNamedPlane('XY')));
    expect(curveLength(edge!)).toBeCloseTo(20 * Math.PI, 6);
  });

  it.for([true, false])(
    'keeps the start of a turned full circle (counterclockwise: %s)',
    (sense, ctx) => {
      skipIfDiverges(ctx, 'curves.fullCircleStart');
      const kernel = getKernel();
      const circle = new Curve2D(kernel.makeCircle2d(0, 0, 10, sense));
      const turned = transformCurves([circle], rotateTransform2d(Math.PI / 2));

      const [edge] = curvesAsEdgesOnPlane(turned, unwrap(createNamedPlane('XY')));
      const [x, y] = curveStartPoint(edge!);
      expect(x).toBeCloseTo(0, 6);
      expect(y).toBeCloseTo(10, 6);
      expect(curvePointAt(edge!, 0.25)[0]).toBeCloseTo(sense ? -10 : 10, 6);
    }
  );

  it('applies a product of transformations from right to left', () => {
    const kernel = getKernel();
    const point = (t: KernelType) => {
      const line = new Curve2D(kernel.makeLine2d(1, 2, 3, 2));
      return transformCurves([line], t)[0]!.firstPoint;
    };
    const factors = () => [
      translationTransform2d([10, 20]),
      stretchTransform2d(4, [1, 0]),
      rotateTransform2d(Math.PI / 2),
      scaleTransform2d(3, [1, 1]),
      mirrorTransform2d([1, 0], [0, 5], 'axis'),
    ];

    const product = kernel.createIdentityGTrsf2d();
    for (const f of factors()) kernel.multiplyGTrsf2d(product, f);

    // mirror (1, 8), scale (1, 22), rotate (-22, 1), stretch (-88, 1), translate (-78, 21)
    expect(point(product)[0]).toBeCloseTo(-78, 6);
    expect(point(product)[1]).toBeCloseTo(21, 6);
  });

  it('clones curves when transformation is null', () => {
    const kernel = getKernel();
    const curve = new Curve2D(kernel.makeLine2d(0, 0, 10, 10));
    const result = transformCurves([curve], null);
    expect(result.length).toBe(1);
    expect(result[0]).toBeInstanceOf(Curve2D);
  });
});

describe('curvesAsEdgesOnPlane', () => {
  const liftToXY = (curve: Curve2D) =>
    curvesAsEdgesOnPlane([curve], unwrap(createNamedPlane('XY')))[0]!;

  it('keeps a spline on the points that it was made for', () => {
    const spline = new Curve2D(
      getKernel().makeBSpline2d([
        [0, 0],
        [1, 1],
        [2, 0],
      ])
    );
    const [x, y] = curvePointAt(liftToXY(spline), 0.5);
    expect(x).toBeCloseTo(1, 6);
    expect(y).toBeCloseTo(1, 6);
  });

  it('keeps the control points of a Bezier curve off the edge', () => {
    const bezier = new Curve2D(
      getKernel().makeBezier2d([
        [0, 0],
        [1, 2],
        [2, 0],
      ])
    );
    const [x, y] = curvePointAt(liftToXY(bezier), 0.5);
    expect(x).toBeCloseTo(1, 6);
    expect(y).toBeCloseTo(1, 6);
  });

  it.each([
    [1, true],
    [2.5, true],
    [4, true],
    [6, true],
    [4, false],
    [2 * Math.PI, true],
    [2 * Math.PI, false],
  ])('makes one edge of an ellipse arc of %d radians (counterclockwise: %s)', (angle, sense) => {
    const arc = new Curve2D(getKernel().makeEllipseArc2d(3, 1, 10, 5, 0, angle, 1, 0, sense));
    const swept = sense || angle === 2 * Math.PI ? angle : 2 * Math.PI - angle;
    let length = 0;
    const steps = 20_000;
    for (let i = 0; i < steps; i++) {
      const t = ((i + 0.5) * swept) / steps;
      length += (Math.hypot(10 * Math.sin(t), 5 * Math.cos(t)) * swept) / steps;
    }

    const edge = liftToXY(arc);
    expect(isEdge(edge)).toBe(true);
    expect(getEdges(edge)).toHaveLength(1);
    expect(curveLength(edge) / length).toBeCloseTo(1, 2);
    const [x, y] = curveEndPoint(edge);
    expect(x).toBeCloseTo(3 + 10 * Math.cos(angle), 6);
    expect(y).toBeCloseTo(1 + 5 * Math.sin(angle), 6);
  });
});
