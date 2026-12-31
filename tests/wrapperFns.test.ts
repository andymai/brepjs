/**
 * shape() wrapper — tests for fluent chaining API.
 *
 * Tests all wrapper methods including:
 * - Transforms, booleans, modifiers
 * - Meshing and rendering (mesh, meshEdges)
 * - Validation and utilities (isValid, isEmpty, heal, simplify, toBREP)
 * - Boolean variants (section, split, slice, cutAll)
 * - Method chaining and composition
 */

import { describe, expect, it, beforeAll, vi } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  shape,
  box,
  colorFaces,
  compound,
  cylinder,
  findFacesByTag,
  getFaceColor,
  getFaceOrigins,
  setShapeOrigin,
  isSolid,
  isValid,
  sphere,
  tagFaces,
  vertex,
  cone,
  polygon,
  line,
  wire,
  translate,
  rotate,
  fuse,
  cut,
  measureVolume,
  mesh,
  unwrap,
  edgeFinder,
  faceFinder,
  isOk,
  sketchCircle,
  getFaces,
  getEdges,
  getVertices,
  getSurfaceType,
  toBREP,
  getKernel,
  type Face,
  type Compound,
  type Shape3D,
  type Solid,
  type Wrapped3D,
} from '@/index.js';
import { BrepWrapperError } from '@/topology/wrapperFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

function first<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) throw new Error('expected at least one item');
  return item;
}

// ---------------------------------------------------------------------------
// shape() factory
// ---------------------------------------------------------------------------

describe('shape() factory', () => {
  it('wraps a Solid into Wrapped3D', () => {
    const s = shape(box(10, 10, 10));
    expect(s.val).toBeDefined();
    expect(s.__wrapped).toBe(true);
  });

  it('.done() extracts the unwrapped shape', () => {
    const s = shape(box(10, 10, 10));
    const unwrapped = s.done();
    expect(unwrapped).toBe(s.val);
    expect(unwrap(measureVolume(unwrapped))).toBeCloseTo(1000, 0);
  });

  it('.done() works after chaining operations', () => {
    const result = shape(box(10, 10, 10))
      .fillet(1)
      .done();
    expect(unwrap(measureVolume(result))).toBeLessThan(1000);
    expect(unwrap(measureVolume(result))).toBeGreaterThan(0);
  });

  it('wraps a Face into WrappedFace', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const s = shape(f);
    expect(s.val).toBeDefined();
    expect(typeof s.area).toBe('function');
    expect(typeof s.extrude).toBe('function');
  });

  it('wraps an Edge into WrappedCurve', () => {
    const e = line([0, 0, 0], [10, 0, 0]);
    const s = shape(e);
    expect(typeof s.length).toBe('function');
    expect(typeof s.startPoint).toBe('function');
  });

  it('wraps a Wire into WrappedCurve', () => {
    const w = unwrap(wire([line([0, 0, 0], [10, 0, 0]), line([10, 0, 0], [10, 10, 0])]));
    const s = shape(w);
    expect(typeof s.length).toBe('function');
  });

  it('wraps a Sketch into WrappedFace', () => {
    const sketch = sketchCircle(5);
    const s = shape(sketch);
    expect(typeof s.extrude).toBe('function');
    expect(typeof s.area).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// Wrapped<T> — base transforms
// ---------------------------------------------------------------------------

describe('Wrapped transforms', () => {
  it('translate() returns a new wrapper', () => {
    const s = shape(box(10, 10, 10)).translate([5, 0, 0]);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('rotate() with default axis', () => {
    const s = shape(box(10, 10, 10)).rotate(45);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('mirror() with default plane', () => {
    const s = shape(box(10, 10, 10)).mirror();
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('scale() by factor', () => {
    const s = shape(box(10, 10, 10)).scale(2);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(8000, 0);
  });

  it('moveX/Y/Z shortcuts', () => {
    const s = shape(box(10, 10, 10))
      .moveX(5)
      .moveY(3)
      .moveZ(1);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('rotateX/Y/Z shortcuts', () => {
    const s = shape(box(10, 10, 10))
      .rotateX(45)
      .rotateY(30)
      .rotateZ(15);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('clone() deep copies', () => {
    const s = shape(box(10, 10, 10)).clone();
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('bounds() returns bounding box', () => {
    const b = shape(box(10, 10, 10)).bounds();
    expect(b.xMax - b.xMin).toBeCloseTo(10, 0);
    expect(b.yMax - b.yMin).toBeCloseTo(10, 0);
    expect(b.zMax - b.zMin).toBeCloseTo(10, 0);
  });

  it('describe() returns shape info', () => {
    const desc = shape(box(10, 10, 10)).describe();
    expect(desc).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D<T> — booleans
// ---------------------------------------------------------------------------

describe('Wrapped3D booleans', () => {
  it('fuse() unions two shapes', () => {
    const s = shape(box(10, 10, 10)).fuse(translate(box(10, 10, 10), [5, 0, 0]));
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1500, 0);
  });

  it('cut() subtracts a shape', () => {
    const s = shape(box(10, 10, 10)).cut(translate(box(5, 10, 10), [5, 0, 0]));
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(500, 0);
  });

  it('intersect() computes overlap', () => {
    const s = shape(box(10, 10, 10)).intersect(translate(box(10, 10, 10), [5, 0, 0]));
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(500, 0);
  });

  const block = () => shape(box(10, 10, 10));
  const bar = (x: number, length = 20) => translate(box(2, length, 20), [x, 0, -5]);
  it.for<[string, () => Wrapped3D<Solid>, number]>([
    ['cut()', () => block().cut(bar(0, 5)), 900],
    ['fuse()', () => block().fuse(bar(8)), 1600],
    ['intersect()', () => block().intersect(bar(0, 5)), 100],
    ['cutAll()', () => block().cutAll([bar(0, 5), bar(4, 5)]), 800],
    ['fuseAll()', () => block().fuseAll([bar(0), bar(8)]), 2200],
    ['drill()', () => block().drill({ at: [5, 5], radius: 2 }), 1000 - 40 * Math.PI],
    ['linearPattern()', () => block().linearPattern([1, 0, 0], 2, 5), 1500],
  ])('%s gives a solid when the result has only one', ([name, make, volume], ctx) => {
    if (/All|Pattern/.test(name) && name !== 'cutAll()') skipIfDiverges(ctx, 'wrapperFns.fuseAll');
    const { val } = make();
    expect(isSolid(val)).toBe(true);
    expect(isValid(val)).toBe(true);
    // Manifold has a polygon in place of each curve.
    expect(unwrap(measureVolume(val))).toBeCloseTo(volume, currentKernel === 'manifold' ? 0 : 3);
  });

  it('cut() keeps each solid when it cuts a box in two', () => {
    const { val } = block().cut(bar(4));
    expect(unwrap(measureVolume(val))).toBeCloseTo(800, 3);
    const solid = block().cut(bar(4)).cut(bar(0, 10)).cut(bar(2, 10));
    expect(isSolid(solid.val)).toBe(true);
    expect(solid.volume()).toBeCloseTo(400, 3);
  });

  it('cutAll() without a tool does not release the compound of the caller', () => {
    const input = compound([box(10, 10, 10)]);
    const wrapped = shape(input) as Wrapped3D<Compound>;
    expect(wrapped.cutAll([]).volume()).toBeCloseTo(1000, 3);
    expect(unwrap(measureVolume(input))).toBeCloseTo(1000, 3);
  });

  it('linearPattern() with one copy gives the only solid of a compound', () => {
    const input = compound([box(10, 10, 10)]);
    const { val } = (shape(input) as Wrapped3D<Compound>).linearPattern([1, 0, 0], 1, 5);
    expect(isSolid(val)).toBe(true);
    expect(unwrap(measureVolume(input))).toBeCloseTo(1000, 3);
  });

  it('fuseAll() keeps a loose vertex next to the only solid', () => {
    const input = compound([box(10, 10, 10), vertex([20, 0, 0])]);
    const { val } = (shape(input) as Wrapped3D<Compound>).fuseAll([]);
    expect(getVertices(val)).toHaveLength(9);
  });

  it('a boolean with an empty compound keeps the face origins of the other shape', () => {
    const nothing = unwrap(cut(box(1, 1, 1), box(10, 10, 10)));
    const input = compound([box(10, 10, 10)]);
    setShapeOrigin(input, 7);
    (shape(input) as Wrapped3D<Compound>).cut(nothing);
    expect(getFaceOrigins(input)?.size).toBe(6);
    (shape(nothing) as Wrapped3D<Shape3D>).fuse(input);
    expect(getFaceOrigins(input)?.size).toBe(6);
  });

  it('cut() keeps the color and the tag of a face', () => {
    const base = box(10, 10, 10);
    const [face] = faceFinder().parallelTo('Z').atDistance(10, [0, 0, 0]).findAll(base);
    if (!face) throw new Error('expected a face');
    tagFaces(base, [face], 'lid');
    colorFaces(base, [face], '#ff0000');
    const { val } = shape(base).cut(bar(0, 5));
    const [lid] = findFacesByTag(val, 'lid');
    expect(lid && getFaceColor(val, lid)).toEqual([1, 0, 0, 1]);
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D<T> — modifiers
// ---------------------------------------------------------------------------

describe('Wrapped3D modifiers', () => {
  it('fillet() all edges', () => {
    const s = shape(box(10, 10, 10)).fillet(1);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(1000);
    expect(unwrap(measureVolume(s.val))).toBeGreaterThan(0);
  });

  it('fillet() selected edges with FinderFn', () => {
    const s = shape(box(10, 10, 10)).fillet((e) => e.inDirection('Z'), 1);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(1000);
  });

  it('fillet() accepts ShapeFinder directly', () => {
    const finder = edgeFinder().inDirection('Z');
    const s = shape(box(10, 10, 10)).fillet(finder, 1);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(1000);
  });

  it('chamfer() all edges', () => {
    const s = shape(box(10, 10, 10)).chamfer(1);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(1000);
  });

  it('chamfer() accepts ShapeFinder directly', () => {
    const finder = edgeFinder().inDirection('Z');
    const s = shape(box(10, 10, 10)).chamfer(finder, 1);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(1000);
  });

  it('shell() with FinderFn', () => {
    const s = shape(box(20, 20, 20)).shell((f) => f.inDirection('Z'), 2);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(8000);
  });

  it('shell() accepts ShapeFinder directly', () => {
    const finder = faceFinder().inDirection('Z');
    const s = shape(box(20, 20, 20)).shell(finder, 2);
    expect(unwrap(measureVolume(s.val))).toBeLessThan(8000);
  });

  it('offset() expands a shape', () => {
    const s = shape(box(10, 10, 10)).offset(1);
    expect(unwrap(measureVolume(s.val))).toBeGreaterThan(1000);
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D<T> — measurement and queries
// ---------------------------------------------------------------------------

describe('Wrapped3D measurement', () => {
  it('volume() returns solid volume', () => {
    expect(shape(box(10, 10, 10)).volume()).toBeCloseTo(1000, 0);
  });

  it('area() returns surface area', () => {
    expect(shape(box(10, 10, 10)).area()).toBeCloseTo(600, 0);
  });

  it('volumeProps() returns full volume properties', () => {
    const props = shape(box(10, 10, 10)).volumeProps();
    expect(props.volume).toBeCloseTo(1000, 0);
    expect(props.mass).toBeCloseTo(1000, 0);
    expect(props.centerOfMass).toHaveLength(3);
    expect(props.centerOfMass[0]).toBeCloseTo(5, 1);
    expect(props.centerOfMass[1]).toBeCloseTo(5, 1);
    expect(props.centerOfMass[2]).toBeCloseTo(5, 1);
  });

  it('surfaceProps() returns full surface properties', () => {
    const props = shape(box(10, 10, 10)).surfaceProps();
    expect(props.area).toBeCloseTo(600, 0);
    expect(props.mass).toBeCloseTo(600, 0);
    expect(props.centerOfMass).toHaveLength(3);
    expect(props.centerOfMass[0]).toBeCloseTo(5, 1);
    expect(props.centerOfMass[1]).toBeCloseTo(5, 1);
    expect(props.centerOfMass[2]).toBeCloseTo(5, 1);
  });
});

describe('Wrapped3D queries', () => {
  it('edges() returns edge array', () => {
    expect(shape(box(10, 10, 10)).edges().length).toBe(12);
  });

  it('faces() returns face array', () => {
    expect(shape(box(10, 10, 10)).faces().length).toBe(6);
  });

  it('wires() returns wire array', () => {
    expect(shape(box(10, 10, 10)).wires().length).toBeGreaterThan(0);
  });

  it('vertices() returns vertex array', () => {
    expect(shape(box(10, 10, 10)).vertices().length).toBe(8);
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D<T> — chaining
// ---------------------------------------------------------------------------

describe('Wrapped3D chaining', () => {
  it('chains multiple operations', () => {
    const bracket = shape(box(30, 20, 10))
      .fillet(1)
      .moveZ(5);

    const vol = unwrap(measureVolume(bracket.val));
    expect(vol).toBeGreaterThan(0);
    expect(vol).toBeLessThan(6000);
  });

  it('cut + fillet chain', () => {
    const s = shape(box(20, 20, 10))
      .cut(translate(cylinder(3, 15), [10, 10, -1]))
      .fillet((e) => e.inDirection('Z'), 1);
    expect(unwrap(measureVolume(s.val))).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D<T> — escape hatches
// ---------------------------------------------------------------------------

describe('escape hatches', () => {
  it('apply() transforms with a function', () => {
    const s = shape(box(10, 10, 10)).apply((s) => translate(s, [10, 0, 0]));
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  it('applyResult() handles Result-returning functions', () => {
    const s = shape(box(10, 10, 10)).applyResult((s) =>
      fuse(s, translate(box(10, 10, 10), [5, 0, 0]))
    );
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1500, 0);
  });
});

// ---------------------------------------------------------------------------
// WrappedFace — face-specific
// ---------------------------------------------------------------------------

describe('WrappedFace', () => {
  it('extrude() creates a Wrapped3D<Solid>', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const s = shape(f).extrude(5);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(500, 0);
  });

  it('extrude() with number shorthand for Z', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const s = shape(f).extrude(10);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });

  describe('curved faces', () => {
    const NO_VOLUME = /sweeps over itself, so the solid would have no volume/;
    const curved = (s: Shape3D, type = 'CYLINDRE') =>
      first(getFaces(s).filter((f) => unwrap(getSurfaceType(f)) === type));
    const kernelExtrude = (f: Face) => getKernel().extrude(f.wrapped, [0, 0, 1], 5);
    /** A cylinder with an oblique top, so its two boundary curves are different. */
    const obliqueCylinder = () => {
      const cutter = rotate(translate(box(60, 60, 60), [-30, -30, 0]), 30, { axis: [1, 0, 0] });
      return unwrap(cut(cylinder(5, 20), translate(cutter, [0, 0, 10])));
    };

    it('extrude() throws when the face sweeps over itself', () => {
      const side = curved(cylinder(5, 10));
      expect(() => shape(side).extrude(5)).toThrow(NO_VOLUME);
      expect(() => shape(side).extrude([5, 0, 0])).toThrow(NO_VOLUME);
      expect(() => shape(curved(obliqueCylinder())).extrude(5)).toThrow(NO_VOLUME);
    });

    it('revolve() throws when the face sweeps over itself', () => {
      expect(() => shape(curved(cylinder(5, 10))).revolve()).toThrow(NO_VOLUME);
      expect(() => shape(curved(sphere(5), 'SPHERE')).revolve()).toThrow(NO_VOLUME);
    });

    it('extrude() keeps a sweep that encloses a volume', () => {
      const cutter = translate(box(20, 20, 20), [0, -10, -5]);
      const half = curved(unwrap(cut(cylinder(5, 10), cutter)));
      expect(shape(half).extrude([5, 0, 0]).volume()).toBeGreaterThan(0);
    });

    it('extrude() keeps a sweep of a cylinder side with a narrow slit', () => {
      const slit = translate(box(10, 0.2, 20), [0, -0.1, -5]);
      const side = curved(unwrap(cut(cylinder(5, 10), slit)));
      expect(shape(side).extrude([1, 0, 0]).val).toBeDefined();
      expect(() => shape(side).extrude(5)).toThrow(NO_VOLUME);
    });

    it('extrude() gives the same answer for a face that has a coarse mesh', () => {
      const side = curved(obliqueCylinder());
      mesh(side, { tolerance: 5, angularTolerance: 1 });
      expect(() => shape(side).extrude([5, 0, 0])).toThrow(NO_VOLUME);
    });

    it('extrude() keeps a thin sweep along a face with a small slope', () => {
      const side = curved(cone(5, 5.01, 10), 'CONE');
      expect(shape(side).extrude(5).val).toBeDefined();
    });

    it('extrude() keeps a sweep along a face that is almost a cylinder', () => {
      const side = curved(cone(5, 5.00005, 100), 'CONE');
      expect(shape(side).extrude(100).val).toBeDefined();
    });

    it('extrude() gives the same answer far from the origin', () => {
      const cutter = translate(box(20, 20, 20), [0, -10, -5]);
      const half = curved(unwrap(cut(cylinder(5, 10), cutter)));
      const far = translate(half, [1e6, 1e6, 0]);
      expect(shape(far).extrude([5, 0, 0]).val).toBeDefined();
      expect(() => shape(far).extrude(5)).toThrow(NO_VOLUME);
    });

    // A single brepkit shape cannot be freed.
    it.skipIf(currentKernel === 'brepkit')(
      'extrude() frees the solid when the volume check fails',
      () => {
        const side = curved(cylinder(5, 10));
        const kernel = getKernel();
        const extrude = vi.spyOn(kernel, 'extrude');
        const translated = vi.spyOn(kernel, 'translate').mockImplementation(() => {
          throw new Error('no memory');
        });
        try {
          expect(() => shape(side).extrude(5)).toThrow('no memory');
          const [swept] = extrude.mock.results;
          expect(swept?.type).toBe('return');
          expect(() => kernel.volume(swept?.value)).toThrow();
        } finally {
          extrude.mockRestore();
          translated.mockRestore();
        }
      }
    );

    it.skipIf(currentKernel === 'occt')('extrude() adds no triangulation to the solid', () => {
      const [swept, reference] = [cylinder(5, 10), cylinder(5, 10)];
      expect(() => shape(curved(swept)).extrude(5)).toThrow(NO_VOLUME);
      kernelExtrude(curved(reference));
      expect(unwrap(toBREP(swept))).toHaveLength(unwrap(toBREP(reference)).length);
    });
  });

  it('area() returns face area', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    expect(shape(f).area()).toBeCloseTo(100, 0);
  });

  it('center() returns face center', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const center = shape(f).center();
    expect(center[0]).toBeCloseTo(5, 0);
    expect(center[1]).toBeCloseTo(5, 0);
    expect(center[2]).toBeCloseTo(0, 0);
  });

  it('outerWire() returns the outer wire', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    expect(shape(f).outerWire()).toBeDefined();
  });

  it('Sketch → WrappedFace → extrude', () => {
    const sketch = sketchCircle(5);
    const solid = shape(sketch).extrude(10);
    expect(unwrap(measureVolume(solid.val))).toBeCloseTo(Math.PI * 25 * 10, 0);
  });
});

// ---------------------------------------------------------------------------
// WrappedCurve — method invocations
// ---------------------------------------------------------------------------

describe('WrappedCurve methods', () => {
  it('length() returns edge length', () => {
    const s = shape(line([0, 0, 0], [10, 0, 0]));
    expect(s.length()).toBeCloseTo(10, 1);
  });

  it('startPoint() and endPoint() on an edge', () => {
    const s = shape(line([0, 0, 0], [10, 0, 0]));
    const start = s.startPoint();
    const end = s.endPoint();
    expect(start[0]).toBeCloseTo(0, 1);
    expect(end[0]).toBeCloseTo(10, 1);
  });

  it('pointAt() returns a point on the curve', () => {
    const pt = shape(line([0, 0, 0], [10, 0, 0])).pointAt(0.5);
    expect(pt[0]).toBeCloseTo(5, 1);
  });

  it('tangentAt() returns a tangent vector', () => {
    const t = shape(line([0, 0, 0], [10, 0, 0])).tangentAt(0);
    expect(t).toHaveLength(3);
  });

  it('isClosed() returns false for an open edge', () => {
    expect(shape(line([0, 0, 0], [10, 0, 0])).isClosed()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// WrappedFace — normalAt
// ---------------------------------------------------------------------------

describe('WrappedFace normalAt', () => {
  it('normalAt() returns normal vector for a planar face', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const normal = shape(f).normalAt([5, 5, 0]);
    // XY plane face normal should point in Z
    expect(Math.abs(normal[2])).toBeCloseTo(1, 1);
  });
});

// ---------------------------------------------------------------------------
// Base wrapper — applyMatrix
// ---------------------------------------------------------------------------

describe('Wrapped applyMatrix', () => {
  it('applyMatrix() applies a 4x4 identity matrix', () => {
    const identity: [
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
      [number, number, number, number],
    ] = [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ];
    const s = shape(box(10, 10, 10)).applyMatrix(identity);
    expect(unwrap(measureVolume(s.val))).toBeCloseTo(1000, 0);
  });
});

// ---------------------------------------------------------------------------
// wrapAny dispatch — Face, Edge/Wire, Vertex branches
// ---------------------------------------------------------------------------

describe('wrapAny dispatch branches', () => {
  it('apply() returning a Face dispatches to WrappedFace', () => {
    const wrapped = shape(box(10, 10, 10)).apply((s) => first(getFaces(s)));
    expect(typeof wrapped.area).toBe('function');
  });

  it('apply() returning an Edge dispatches to WrappedCurve', () => {
    const wrapped = shape(box(10, 10, 10)).apply((s) => first(getEdges(s)));
    expect(typeof wrapped.length).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// shape() factory — vertex and error paths
// ---------------------------------------------------------------------------

describe('shape() factory edge cases', () => {
  it('wraps a Vertex into base Wrapped', () => {
    const verts = getVertices(box(10, 10, 10));
    const wrapped = shape(first(verts));
    expect(wrapped.val).toBeDefined();
    expect(wrapped.__wrapped).toBe(true);
  });

  it('throws on invalid input', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- testing error path
    expect(() => shape({} as any)).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Shapeable interop
// ---------------------------------------------------------------------------

describe('Shapeable interop', () => {
  it('functional API accepts wrapped shapes', () => {
    const wrapped = shape(box(10, 10, 10));
    // fuse() accepts Shapeable<T> which includes Wrapped<T>
    const result = fuse(wrapped, translate(box(10, 10, 10), [5, 0, 0]));
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(1500, 0);
  });

  it('wrapper methods accept both raw and wrapped shapes', () => {
    const base = shape(box(10, 10, 10));
    const tool = shape(translate(cylinder(3, 15), [5, 5, -1]));
    // Pass wrapper to .cut()
    const result = base.cut(tool);
    expect(unwrap(measureVolume(result.val))).toBeLessThan(1000);
  });
});

// ---------------------------------------------------------------------------
// Meshing and rendering
// ---------------------------------------------------------------------------

describe('Wrapper: meshing and rendering', () => {
  it('mesh() should return triangle mesh data', () => {
    const b = box(10, 10, 10);
    const mesh = shape(b).mesh();

    expect(mesh.vertices).toBeInstanceOf(Float32Array);
    expect(mesh.normals).toBeInstanceOf(Float32Array);
    expect(mesh.triangles).toBeInstanceOf(Uint32Array);
    expect(mesh.vertices.length).toBeGreaterThan(0);
    expect(mesh.triangles.length).toBeGreaterThan(0);
    expect(mesh.faceGroups.length).toBe(6); // Box has 6 faces
  });

  it('meshEdges() should return edge line data', () => {
    const b = box(10, 10, 10);
    const edges = shape(b).meshEdges();

    expect(edges.lines).toBeInstanceOf(Float32Array);
    expect(edges.edgeGroups).toBeInstanceOf(Array);
    expect(edges.lines.length).toBeGreaterThan(0);
    expect(edges.edgeGroups.length).toBe(12); // Box has 12 edges
  });

  it('mesh() should accept options', () => {
    const b = box(10, 10, 10);
    const mesh = shape(b).mesh({ tolerance: 0.01, cache: false });

    expect(mesh.vertices.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Validation and utilities
// ---------------------------------------------------------------------------

describe('Wrapper: validation and utilities', () => {
  it('isValid() should return true for valid shapes', () => {
    const b = box(10, 10, 10);
    expect(shape(b).isValid()).toBe(true);
  });

  it('isEmpty() should return false for non-empty shapes', () => {
    const b = box(10, 10, 10);
    expect(shape(b).isEmpty()).toBe(false);
  });

  it('heal() should return wrapped shape', () => {
    const b = box(10, 10, 10);
    const healed = shape(b).heal();

    expect(healed).toHaveProperty('val');
    expect(healed.isValid()).toBe(true);
  });

  it('simplify() should return wrapped shape', () => {
    const b = box(10, 10, 10);
    const simplified = shape(b).simplify();

    expect(simplified).toHaveProperty('val');
    expect(simplified.isValid()).toBe(true);
  });

  it('toBREP() should return BREP string', () => {
    const b = box(10, 10, 10);
    const brep = shape(b).toBREP();

    expect(typeof brep).toBe('string');
    expect(brep.length).toBeGreaterThan(0);
    // BREP/STEP format header — OCCT uses "CASCADE", brepkit uses "ISO-10303"
    expect(brep.substring(0, 100)).toMatch(/CASCADE|Version|ISO-10303/i);
  });
});

// ---------------------------------------------------------------------------
// Boolean variants
// ---------------------------------------------------------------------------

describe('Wrapper: boolean variants', () => {
  it('section() should slice shape with plane', () => {
    const b = box(10, 10, 10);
    const sectioned = shape(b).section('XY');

    expect(sectioned).toHaveProperty('val');
    expect(sectioned.isEmpty()).toBe(false);
  });

  it('section() should accept custom plane options', () => {
    const b = box(10, 10, 10);
    const sectioned = shape(b).section('XY', { approximation: false });

    expect(sectioned).toHaveProperty('val');
  });

  it.skip('split() should split shape with tools (WASM limitation)', () => {
    // BRepAlgoAPI_Splitter not available in current WASM build
    const b = box(20, 20, 20);
    const tool = sphere(15, { at: [0, 0, 0] });
    const split = shape(b).split([tool]);

    expect(split).toHaveProperty('val');
    expect(split.isEmpty()).toBe(false);
  });

  it('slice() should slice shape with multiple planes', () => {
    const b = box(10, 10, 10);
    const slices = shape(b).slice(['XY', 'XZ', 'YZ']);

    expect(Array.isArray(slices)).toBe(true);
    expect(slices.length).toBe(3);
    expect(slices[0]).toHaveProperty('wrapped');
  });

  it('cutAll() should cut multiple tools from base', () => {
    const b = box(20, 20, 20);
    const s1 = sphere(3, { at: [5, 5, 5] });
    const s2 = sphere(3, { at: [-5, -5, -5] });
    const result = shape(b).cutAll([s1, s2]);

    expect(result).toHaveProperty('val');
    expect(result.isValid()).toBe(true);
  });

  it('cutAll() should accept boolean options', () => {
    const b = box(20, 20, 20);
    const c = cylinder(3, 30, { at: [0, 0, -5] });
    const result = shape(b).cutAll([c], { simplify: true });

    expect(result.isValid()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Method chaining with extended methods
// ---------------------------------------------------------------------------

describe('Wrapper: method chaining with extended methods', () => {
  it('should chain extended methods with transforms', () => {
    const result = shape(box(10, 10, 10))
      .moveZ(5)
      .simplify()
      .moveX(10);

    expect(result.isValid()).toBe(true);

    const bounds = result.bounds();
    expect(bounds.xMin).toBeCloseTo(10, 1);
    expect(bounds.zMin).toBeCloseTo(5, 1); // Z offset
  });

  it('should chain section with other operations', () => {
    const result = shape(box(20, 20, 20))
      .cut(sphere(12, { at: [0, 0, 0] }))
      .section('XY');

    expect(result).toHaveProperty('val');
    expect(result.isEmpty()).toBe(false);
  });

  it('should use mesh after boolean operations', () => {
    const result = shape(box(10, 10, 10))
      .cut(sphere(8, { at: [5, 5, 5] }))
      .mesh();

    expect(result.vertices.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// WrappedFace — additional methods
// ---------------------------------------------------------------------------

describe('WrappedFace: additional methods', () => {
  it('surfaceType() returns "plane" for a flat face', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    expect(shape(f).surfaceType()).toBe('PLANE');
  });

  it('surfaceType() returns non-plane for a sphere face', () => {
    const s = sphere(5);
    const faces = shape(s).faces();
    // Sphere face has a spherical surface
    const f = shape(first(faces));
    const st = f.surfaceType();
    expect(typeof st).toBe('string');
    expect(st.length).toBeGreaterThan(0);
  });

  it('innerWires() returns empty array for simple face', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    expect(shape(f).innerWires()).toEqual([]);
  });

  it('outerWire() returns a wire', () => {
    // Already tested above, but let's verify it works with sphere face too
    const s = sphere(5);
    const faces = shape(s).faces();
    const f = shape(first(faces));
    // sphere faces have outer wires
    expect(f.outerWire()).toBeDefined();
  });

  it('revolve() creates a solid from a face', () => {
    // Create a small rectangle offset from Z axis, revolve around Z
    const f = unwrap(
      polygon([
        [5, 0, 0],
        [10, 0, 0],
        [10, 0, 5],
        [5, 0, 5],
      ])
    );
    const solid = shape(f).revolve({ axis: [0, 0, 1] });
    expect(solid.volume()).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Wrapped3D — fuseAll
// ---------------------------------------------------------------------------

describe('Wrapped3D: fuseAll', () => {
  it('fuses with multiple tools', () => {
    const b = box(10, 10, 10);
    const s1 = translate(box(10, 10, 10), [5, 0, 0]);
    const s2 = translate(box(10, 10, 10), [0, 5, 0]);
    const result = shape(b).fuseAll([s1, s2]);
    // Volume should be larger than any single box
    expect(result.volume()).toBeGreaterThan(1000);
  });
});

// ---------------------------------------------------------------------------
// BrepWrapperError
// ---------------------------------------------------------------------------

describe('BrepWrapperError', () => {
  it('creates error with all fields', () => {
    const err = new BrepWrapperError({
      kind: 'validation',
      code: 'TEST_ERROR',
      message: 'test message',
      suggestion: 'try this instead',
      metadata: { key: 'value' },
    });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('BrepError');
    expect(err.code).toBe('TEST_ERROR');
    expect(err.kind).toBe('validation');
    expect(err.suggestion).toBe('try this instead');
    expect(err.metadata).toEqual({ key: 'value' });
    expect(err.message).toContain('test message');
    expect(err.message).toContain('try this instead');
  });

  it('creates error without suggestion', () => {
    const err = new BrepWrapperError({
      kind: 'occt',
      code: 'SOME_CODE',
      message: 'plain error',
    });
    expect(err.suggestion).toBeUndefined();
    expect(err.metadata).toBeUndefined();
    expect(err.message).toBe('plain error');
  });
});
