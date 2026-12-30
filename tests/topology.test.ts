import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  cylinder,
  sphere,
  torus,
  isValidSolid,
  vertex,
  line,
  circle,
  ellipse,
  helix,
  threePointArc,
  ellipseArc,
  bsplineApprox,
  bezier,
  tangentArc,
  wire,
  face,
  filledFace,
  subFace,
  ellipsoid,
  offsetFace,
  polygon,
  solid,
  sewShells,
  addHoles,
  fuseAll,
  cutAll,
  isNumber,
  isChamferRadius,
  isFilletRadius,
  isClosedWire,
  isShape3D,
  sketchCircle,
  sketchRectangle,
  measureVolume,
  measureArea,
  unwrap,
  unwrapErr,
  isOk,
  isErr,
  toBREP,
  getHashCode,
  isEmpty,
  isSameShape,
  isEqualShape,
  vertexPosition,
  getFaces,
  getWires,
  isEdge,
  isWire,
  isFace,
  getCurveType,
  curveStartPoint,
  curveEndPoint,
  curveLength,
  curvePointAt,
  curveTangentAt,
  curveIsClosed,
  curveIsPeriodic,
  curvePeriod,
  getOrientation,
  flipOrientation,
  offsetWire2D,
  faceGeomType,
  faceOrientation,
  flipFaceOrientation,
  uvBounds,
  pointOnSurface,
  normalAt,
  faceCenter,
  outerWire,
  innerWires,
  uvCoordinates,
  getSurfaceType,
  shell,
  fillet,
  chamfer,
  clone,
  simplify,
  translate,
  rotate,
  mirror,
  scale,
  fuse,
  cut,
  intersect,
  faceFinder,
  edgeFinder,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('Shape base methods', () => {
  it('clone solid', () => {
    expect(unwrap(measureVolume(unwrap(clone(box(10, 10, 10)))))).toBeCloseTo(1000, 0);
  });
  it('clone edge', () => {
    expect(unwrap(clone(line([0, 0, 0], [10, 0, 0])))).toBeDefined();
  });
  it('serialize', () => {
    const s = unwrap(toBREP(box(5, 5, 5)));
    expect(s.length).toBeGreaterThan(0);
  });
  it('hashCode', () => {
    expect(getHashCode(box(10, 10, 10))).toBeGreaterThan(0);
  });
  it('isNull', () => {
    expect(isEmpty(box(10, 10, 10))).toBe(false);
  });
  it('isSame', () => {
    const b = box(10, 10, 10);
    expect(isSameShape(b, b)).toBe(true);
  });
  it('isEqual', () => {
    const b = box(10, 10, 10);
    expect(isEqualShape(b, b)).toBe(true);
  });
  it('simplify', () => {
    const f = unwrap(
      fuse(box(10, 10, 10), translate(box(10, 10, 10), [10, 0, 0]), {
        simplify: false,
      })
    );
    expect(unwrap(measureVolume(unwrap(simplify(f))))).toBeCloseTo(2000, 0);
  });
});

describe('Shape transforms', () => {
  it('translateX', () => {
    expect(unwrap(measureVolume(translate(box(10, 10, 10), [5, 0, 0])))).toBeCloseTo(1000, 0);
  });
  it('translateY', () => {
    expect(unwrap(measureVolume(translate(box(10, 10, 10), [0, 5, 0])))).toBeCloseTo(1000, 0);
  });
  it('translateZ', () => {
    expect(unwrap(measureVolume(translate(box(10, 10, 10), [0, 0, 5])))).toBeCloseTo(1000, 0);
  });
  it('translate(x,y,z)', () => {
    expect(unwrap(measureVolume(translate(box(10, 10, 10), [1, 2, 3])))).toBeCloseTo(1000, 0);
  });
  it('rotate', () => {
    expect(
      unwrap(measureVolume(rotate(box(10, 10, 10), 90, { at: [0, 0, 0], axis: [1, 0, 0] })))
    ).toBeCloseTo(1000, 0);
  });
  it('mirror', () => {
    expect(
      unwrap(measureVolume(mirror(box(10, 10, 10), { normal: [0, 1, 0], at: [0, 0, 0] })))
    ).toBeCloseTo(1000, 0);
  });
  it('scale', () => {
    expect(unwrap(measureVolume(scale(box(10, 10, 10), 0.5, { center: [5, 5, 5] })))).toBeCloseTo(
      125,
      0
    );
  });
});

describe('Vertex', () => {
  it('asTuple', () => {
    const [x, y, z] = vertexPosition(vertex([1, 2, 3]));
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(2);
    expect(z).toBeCloseTo(3);
  });
});

describe('Edge', () => {
  it('start/end', () => {
    const e = line([0, 0, 0], [10, 0, 0]);
    expect(curveStartPoint(e)[0]).toBeCloseTo(0);
    expect(curveEndPoint(e)[0]).toBeCloseTo(10);
  });
  it('length', () => {
    expect(curveLength(line([0, 0, 0], [10, 0, 0]))).toBeCloseTo(10);
  });
  it('pointAt', () => {
    expect(curvePointAt(line([0, 0, 0], [10, 0, 0]), 0.5)[0]).toBeCloseTo(5);
  });
  it('tangentAt', () => {
    expect(curveTangentAt(line([0, 0, 0], [10, 0, 0]), 0.5)).toBeDefined();
  });
  it('geomType', () => {
    expect(getCurveType(line([0, 0, 0], [10, 0, 0]))).toBe('LINE');
  });
  it('isClosed', () => {
    expect(curveIsClosed(line([0, 0, 0], [10, 0, 0]))).toBe(false);
    expect(curveIsClosed(circle(5))).toBe(true);
  });
  it('isPeriodic', () => {
    expect(curveIsPeriodic(circle(5))).toBe(true);
  });
  it('period', () => {
    expect(curvePeriod(circle(5))).toBeGreaterThan(0);
  });
  it('orientation', () => {
    expect(['forward', 'backward']).toContain(getOrientation(line([0, 0, 0], [10, 0, 0])));
  });
  it('flipOrientation', () => {
    expect(flipOrientation(line([0, 0, 0], [10, 0, 0]))).toBeDefined();
  });
});

describe('Wire', () => {
  it('props', () => {
    const w = unwrap(wire([line([0, 0, 0], [10, 0, 0]), line([10, 0, 0], [10, 10, 0])]));
    expect(curveStartPoint(w)[0]).toBeCloseTo(0);
    expect(curveEndPoint(w)[1]).toBeCloseTo(10);
    expect(curveLength(w)).toBeCloseTo(20);
  });
  it('geomType', () => {
    expect(getCurveType(unwrap(wire([line([0, 0, 0], [10, 0, 0])])))).toBeDefined();
  });
  it('offset2D', () => {
    expect(isOk(offsetWire2D(sketchRectangle(10, 10).wire, 1))).toBe(true);
  });
});

describe('Face', () => {
  it('geomType', () => {
    expect(faceGeomType(sketchRectangle(10, 10).face())).toBe('PLANE');
  });
  it('surface', () => {
    expect(unwrap(getSurfaceType(sketchRectangle(10, 10).face()))).toBe('PLANE');
  });
  it('orientation', () => {
    expect(['forward', 'backward']).toContain(faceOrientation(sketchRectangle(10, 10).face()));
  });
  it('flip', () => {
    expect(flipFaceOrientation(sketchRectangle(10, 10).face())).toBeDefined();
  });
  it('UVBounds', () => {
    const b = uvBounds(sketchRectangle(10, 10).face());
    expect(b.uMax).toBeGreaterThan(b.uMin);
  });
  it('pointOnSurface', () => {
    const p = pointOnSurface(sketchRectangle(10, 10).face(), 0.5, 0.5);
    expect(p).toBeDefined();
  });
  it('normalAt', () => {
    const n = normalAt(sketchRectangle(10, 10).face());
    expect(Math.abs(n[2])).toBeCloseTo(1, 1);
  });
  it('normalAt loc', () => {
    const n = normalAt(sketchRectangle(10, 10).face(), [0, 0, 0]);
    expect(n).toBeDefined();
  });
  it('center', () => {
    const c = faceCenter(sketchRectangle(10, 10).face());
    expect(c[0]).toBeCloseTo(0, 0);
  });
  it('outerWire', () => {
    expect(outerWire(sketchRectangle(10, 10).face())).toBeDefined();
  });
  it('innerWires', () => {
    expect(innerWires(sketchRectangle(10, 10).face())).toHaveLength(0);
  });
  it('uvCoordinates', () => {
    const [u] = uvCoordinates(sketchRectangle(10, 10).face(), [0, 0, 0]);
    expect(typeof u).toBe('number');
  });
  it('CYLINDRE', () => {
    expect(getFaces(cylinder(5, 10)).map((f) => faceGeomType(f))).toContain('CYLINDRE');
  });
  it('wires', () => {
    expect(getWires(box(10, 10, 10)).length).toBeGreaterThan(0);
  });
});

describe('Boolean opts', () => {
  it('commonFace', () => {
    expect(
      unwrap(
        measureVolume(
          unwrap(
            fuse(box(10, 10, 10), translate(box(10, 10, 10), [10, 0, 0]), {
              optimisation: 'commonFace',
            })
          )
        )
      )
    ).toBeCloseTo(2000, 0);
  });
  it('sameFace', () => {
    expect(
      unwrap(
        measureVolume(
          unwrap(
            fuse(box(10, 10, 10), translate(box(10, 10, 10), [10, 0, 0]), {
              optimisation: 'sameFace',
            })
          )
        )
      )
    ).toBeCloseTo(2000, 0);
  });
  it('no simplify', () => {
    expect(
      unwrap(
        measureVolume(
          unwrap(
            fuse(box(10, 10, 10), translate(box(10, 10, 10), [5, 0, 0]), {
              simplify: false,
            })
          )
        )
      )
    ).toBeCloseTo(1500, 0);
  });
  it('cut opt', () => {
    expect(
      unwrap(
        measureVolume(
          unwrap(
            cut(box(10, 10, 10), translate(box(10, 10, 10), [5, 0, 0]), {
              optimisation: 'commonFace',
            })
          )
        )
      )
    ).toBeCloseTo(500, 0);
  });
  it('intersect', () => {
    expect(
      unwrap(
        measureVolume(
          unwrap(
            intersect(box(10, 10, 10), translate(box(10, 10, 10), [5, 0, 0]), {
              simplify: false,
            })
          )
        )
      )
    ).toBeCloseTo(500, 0);
  });
});

describe('shell', () => {
  it('fn', () => {
    const b = box(10, 10, 10);
    // Find the top face (parallel to XY, at z=10)
    const topFaces = faceFinder()
      .parallelTo('Z')
      .when((f) => faceCenter(f)[2] > 9)
      .findAll(b);
    expect(unwrap(measureVolume(unwrap(shell(b, topFaces, 1))))).toBeLessThan(1000);
  });
  it('obj', () => {
    const b = box(10, 10, 10);
    // Find the top face (parallel to XY, at z=10)
    const topFaces = faceFinder()
      .parallelTo('Z')
      .when((f) => faceCenter(f)[2] > 9)
      .findAll(b);
    expect(unwrap(measureVolume(unwrap(shell(b, topFaces, 1))))).toBeLessThan(1000);
  });
});

describe('fillet', () => {
  it('all', () => {
    const b = box(10, 10, 10);
    expect(unwrap(measureVolume(unwrap(fillet(b, 1))))).toBeLessThan(1000);
  });
  it('filter', () => {
    const b = box(10, 10, 10);
    const zEdges = edgeFinder().inDirection('Z').findAll(b);
    expect(unwrap(fillet(b, zEdges, 1))).toBeDefined();
  });
  it('config', () => {
    const b = box(10, 10, 10);
    const zEdges = edgeFinder().inDirection('Z').findAll(b);
    expect(unwrap(fillet(b, zEdges, 1))).toBeDefined();
  });
  it('[r1,r2]', () => {
    const b = box(10, 10, 10);
    const zEdges = edgeFinder().inDirection('Z').findAll(b);
    expect(unwrap(fillet(b, zEdges, [1, 2]))).toBeDefined();
  });
  it('no match', () => {
    const b = box(10, 10, 10);
    expect(isErr(fillet(b, [], 1))).toBe(true);
  });
});

describe('chamfer', () => {
  it('all', () => {
    const b = box(10, 10, 10);
    expect(unwrap(measureVolume(unwrap(chamfer(b, 1))))).toBeLessThan(1000);
  });
  it('filter', () => {
    const b = box(10, 10, 10);
    const zEdges = edgeFinder().inDirection('Z').findAll(b);
    expect(unwrap(chamfer(b, zEdges, 1))).toBeDefined();
  });
  it('no match', () => {
    const b = box(10, 10, 10);
    expect(isErr(chamfer(b, [], 1))).toBe(true);
  });
});

describe('fuseAll/cutAll', () => {
  it('fuseAll', () => {
    expect(
      unwrap(
        measureVolume(unwrap(fuseAll([box(10, 10, 10), translate(box(10, 10, 10), [10, 0, 0])])))
      )
    ).toBeCloseTo(2000, 0);
  });
  it('fuseAll single', () => {
    expect(unwrap(measureVolume(unwrap(fuseAll([box(10, 10, 10)]))))).toBeCloseTo(1000, 0);
  });
  it('fuseAll empty', () => {
    expect(isErr(fuseAll([]))).toBe(true);
  });
  it('fuseAll disjoint boxes returns valid Shape3D', () => {
    // Verifies that isShape3D check works by kernel shape type (not class names).
    // When fusing disjoint boxes, kernel returns a COMPOUND which must be
    // correctly identified as a 3D shape even when class names are minified.
    const result = fuseAll([box(10, 10, 10), translate(box(10, 10, 10), [100, 0, 0])]);
    expect(isOk(result)).toBe(true);
    const shape = unwrap(result);
    expect(isShape3D(shape)).toBe(true);
    expect(unwrap(measureVolume(shape))).toBeCloseTo(2000, 0);
  });
  it('cutAll', () => {
    expect(unwrap(measureVolume(unwrap(cutAll(box(20, 10, 10), [box(5, 10, 10)]))))).toBeCloseTo(
      1500,
      0
    );
  });
  it('cutAll empty', () => {
    expect(unwrap(measureVolume(unwrap(cutAll(box(10, 10, 10), []))))).toBeCloseTo(1000, 0);
  });
});

describe('type guards', () => {
  it('isNumber', () => {
    expect(isNumber(42)).toBe(true);
    expect(isNumber('x')).toBe(false);
  });
  it('isChamferRadius', () => {
    expect(isChamferRadius(5)).toBe(true);
    expect(isChamferRadius({ distances: [1, 2], selectedFace: () => {} })).toBe(true);
    expect(isChamferRadius('bad')).toBe(false);
  });
  it('isFilletRadius', () => {
    expect(isFilletRadius(5)).toBe(true);
    expect(isFilletRadius([1, 2])).toBe(true);
    expect(isFilletRadius([1, 'a'])).toBe(false);
  });
  it('isShape3D', () => {
    expect(isShape3D(box(10, 10, 10))).toBe(true);
  });
});

describe('shapeHelpers', () => {
  it('makeCircle', () => {
    expect(curveIsClosed(circle(10))).toBe(true);
  });
  it('makeCircle custom', () => {
    expect(isEdge(circle(5, { at: [1, 2, 3], axis: [0, 1, 0] }))).toBe(true);
  });
  it('makeEllipse', () => {
    expect(isEdge(unwrap(ellipse(10, 5)))).toBe(true);
  });
  it('makeEllipse err', () => {
    expect(isErr(ellipse(5, 10))).toBe(true);
  });
  it('makeHelix', () => {
    expect(isWire(helix(2, 10, 5))).toBe(true);
  });
  it('makeHelix left', () => {
    expect(isWire(helix(2, 10, 5, { at: [0, 0, 0], axis: [0, 0, 1], lefthand: true }))).toBe(true);
  });
  it('makeHelix rejects a pitch of 0', () => {
    expect(() => helix(0, 10, 5)).toThrow('pitch');
  });
  it('makeHelix lefthand winds the other way round the axis', () => {
    // Both start at (10, 0, 0); a quarter turn up, the right-hand helix is at +Y
    // and the left-hand one at -Y.
    using right = helix(10, 10, 10);
    using left = helix(10, 10, 10, { lefthand: true });
    const r = curvePointAt(right, 0.25);
    const l = curvePointAt(left, 0.25);
    expect(r[0]).toBeCloseTo(0, 5);
    expect(r[1]).toBeCloseTo(10, 5);
    expect(r[2]).toBeCloseTo(2.5, 5);
    expect(l[0]).toBeCloseTo(0, 5);
    expect(l[1]).toBeCloseTo(-10, 5);
    expect(l[2]).toBeCloseTo(2.5, 5);
  });
  it('makeThreePointArc', () => {
    expect(isEdge(threePointArc([0, 0, 0], [5, 5, 0], [10, 0, 0]))).toBe(true);
  });
  it('makeEllipseArc', () => {
    expect(isEdge(unwrap(ellipseArc(10, 5, 0, Math.PI)))).toBe(true);
  });
  it('makeEllipseArc err', () => {
    expect(isErr(ellipseArc(5, 10, 0, Math.PI))).toBe(true);
  });
  it('makeBSpline', () => {
    expect(
      isEdge(
        unwrap(
          bsplineApprox([
            [0, 0, 0],
            [2, 3, 0],
            [5, 1, 0],
            [8, 4, 0],
            [10, 0, 0],
          ])
        )
      )
    ).toBe(true);
  });
  it('makeBSpline smooth', () => {
    expect(
      isOk(
        bsplineApprox(
          [
            [0, 0, 0],
            [3, 5, 0],
            [6, 2, 0],
            [10, 0, 0],
          ],
          { smoothing: [1, 1, 1] }
        )
      )
    ).toBe(true);
  });
  it('makeBezier', () => {
    const result = bezier([
      [0, 0, 0],
      [3, 5, 0],
      [7, 5, 0],
      [10, 0, 0],
    ]);
    expect(isOk(result)).toBe(true);
    expect(isEdge(unwrap(result))).toBe(true);
  });
  it('makeBezierCurve returns Err for fewer than 2 points', () => {
    expect(isErr(bezier([]))).toBe(true);
    expect(isErr(bezier([[1, 2, 3]]))).toBe(true);
  });
  it('makeTangentArc', () => {
    expect(isEdge(tangentArc([0, 0, 0], [1, 0, 0], [5, 5, 0]))).toBe(true);
  });
  it('makeFace', () => {
    expect(unwrap(measureArea(unwrap(face(sketchRectangle(10, 10).wire))))).toBeCloseTo(100, 0);
  });
  it('makeFace holes', () => {
    const f = unwrap(face(sketchRectangle(20, 20).wire, [sketchCircle(3).wire]));
    expect(isFace(f)).toBe(true);
  });
  it('makeNewFace', () => {
    expect(
      unwrap(measureArea(subFace(sketchRectangle(20, 20).face(), sketchRectangle(5, 5).wire)))
    ).toBeCloseTo(25, 0);
  });
  it('makeNonPlanarFace', () => {
    const w = unwrap(
      wire([
        line([0, 0, 0], [10, 0, 0]),
        line([10, 0, 0], [10, 10, 3]),
        line([10, 10, 3], [0, 10, 0]),
        line([0, 10, 0], [0, 0, 0]),
      ])
    );
    if (!isClosedWire(w)) throw new Error('wire is not closed');
    expect(isFace(unwrap(filledFace(w)))).toBe(true);
  });
  it('makeEllipsoid', () => {
    expect(unwrap(measureVolume(ellipsoid(10, 8, 5)))).toBeCloseTo(
      (4 / 3) * Math.PI * 10 * 8 * 5,
      -1
    );
  });
  it('makeOffset', () => {
    expect(isOk(offsetFace(sketchRectangle(10, 10).face(), 2))).toBe(true);
  });
  it('makePolygon', () => {
    expect(
      unwrap(
        measureArea(
          unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [5, 10, 0],
            ])
          )
        )
      )
    ).toBeCloseTo(50, 0);
  });
  it('makePolygon err', () => {
    expect(
      isErr(
        polygon([
          [0, 0, 0],
          [10, 0, 0],
        ])
      )
    ).toBe(true);
  });
  it('weldShellsAndFaces', () => {
    expect(isOk(sewShells(getFaces(box(10, 10, 10))))).toBe(true);
  });
  it('makeSolid', () => {
    expect(unwrap(measureVolume(unwrap(solid(getFaces(box(10, 10, 10))))))).toBeCloseTo(1000, 0);
  });
  const refusal = () =>
    getKernel().kernelId === 'manifold' ? 'UNSUPPORTED_CAPABILITY' : 'SOLID_BUILD_FAILED';
  it('makeSolid refuses faces that do not close', () => {
    using b = box(10, 10, 10);
    const faces = getFaces(b);
    for (const missing of faces) {
      const open = faces.filter((f) => f !== missing);
      expect(unwrapErr(solid(open)).code).toBe(refusal());
    }
  });
  it('makeSolid tells when the kernel cannot make a solid from faces', () => {
    using b = box(10, 10, 10);
    const kernel = getKernel();
    const spy = vi.spyOn(kernel, 'solidFromShell').mockImplementation(() => {
      throw new UnsupportedKernelOperationError('not here');
    });
    try {
      const error = unwrapErr(solid(getFaces(b)));
      expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
      expect(error.message).toContain(kernel.kernelId);
      expect(error.message).toContain('not here');
    } finally {
      spy.mockRestore();
    }
  });
  // The kernels can refuse these faces, but a solid must have the volume of all of them.
  it.each([
    ['two boxes', () => [box(1, 1, 1), box(2, 2, 2, { at: [20, 0, 0] })]],
    ['a ball', () => [sphere(5)]],
    ['a ring', () => [torus(8, 2)]],
  ])('makeSolid loses no faces of %s', (_, make) => {
    const parts = make();
    const volume = parts.reduce((sum, part) => sum + unwrap(measureVolume(part)), 0);
    const result = solid(parts.flatMap((part) => getFaces(part)));
    if (isOk(result)) {
      expect(isValidSolid(result.value)).toBe(true);
      expect(unwrap(measureVolume(result.value))).toBeCloseTo(volume, 6);
    } else {
      expect(result.error.code).toBe(refusal());
    }
  });
  it('addHolesInFace', () => {
    const f = addHoles(sketchRectangle(20, 20).face(), [sketchCircle(3).wire]);
    expect(isFace(f)).toBe(true);
  });
});

describe('Curve functional API', () => {
  it('line', () => {
    const edge = line([0, 0, 0], [10, 0, 0]);
    expect(getCurveType(edge)).toBe('LINE');
    expect(curveStartPoint(edge)[0]).toBeCloseTo(0);
    expect(curveEndPoint(edge)[0]).toBeCloseTo(10);
    expect(curvePointAt(edge, 0.5)[0]).toBeCloseTo(5);
  });
  it('circle', () => {
    const edge = circle(5);
    expect(curveIsClosed(edge)).toBe(true);
    expect(curveIsPeriodic(edge)).toBe(true);
    expect(curvePeriod(edge)).toBeGreaterThan(0);
  });
});
