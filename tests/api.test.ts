/**
 * API tests — tests for core brepjs functions.
 *
 * Exercises the public API (box, translate, fuse, fillet, extrude, etc.)
 * to ensure functions delegate correctly to underlying implementations.
 */

import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  // Primitives
  box,
  cylinder,
  sphere,
  cone,
  torus,
  ellipsoid,
  line,
  circle,
  ellipse,
  helix,
  threePointArc,
  ellipseArc,
  bezier,
  tangentArc,
  wire,
  wireLoop,
  getBounds,
  isPlanarWire,
  face,
  polygon,
  vertex,
  compound,
  // Transforms
  translate,
  rotate,
  mirror,
  scale,
  clone,
  // Booleans
  fuse,
  cut,
  intersect,
  // Modifiers
  fillet,
  chamfer,
  shell,
  offset,
  thicken,
  // 3D operations
  extrude,
  revolve,
  loft,
  // Utilities
  heal,
  simplify,
  mesh,
  meshEdges,
  describe as describeShape,
  toBREP,
  fromBREP,
  isValid,
  isEmpty,
  // Support
  unwrap,
  isOk,
  isErr,
  measureVolume,
  measureArea,
  faceFinder,
  edgeFinder,
  sketchCircle,
  getFaces,
  getKernel,
  getSolids,
} from '@/index.js';
import type { Shape3D } from '@/index.js';
import { faceGeomType } from '@/topology/faceFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

describe('box()', () => {
  it('creates a box with given dimensions', () => {
    const b = box(10, 20, 30);
    expect(unwrap(measureVolume(b))).toBeCloseTo(6000, 0);
  });

  it('centers a box at origin', () => {
    const b = box(10, 10, 10, { centered: true });
    expect(getBounds(b).xMin).toBeCloseTo(-5, 6);
    expect(getBounds(b).zMax).toBeCloseTo(5, 6);
  });

  it('centers a box at a specific point', () => {
    const b = box(10, 10, 10, { centered: true, at: [5, 5, 5] });
    expect(getBounds(b).xMin).toBeCloseTo(0, 6);
    expect(getBounds(b).zMax).toBeCloseTo(10, 6);
  });

  it('positions a box via at (center semantics)', () => {
    const b = box(10, 10, 10, { at: [5, 5, 5] });
    expect(unwrap(measureVolume(b))).toBeCloseTo(1000, 0);
  });

  it('supports centered option (matches cylinder/cone)', () => {
    const b = box(10, 10, 10, { centered: true });
    expect(unwrap(measureVolume(b))).toBeCloseTo(1000, 0);
  });
});

describe('cylinder()', () => {
  it('creates a cylinder with radius and height', () => {
    const c = cylinder(5, 10);
    const vol = unwrap(measureVolume(c));
    expect(vol).toBeCloseTo(Math.PI * 25 * 10, 0);
  });

  it('supports centered option', () => {
    const c = cylinder(5, 10, { centered: true });
    expect(unwrap(measureVolume(c))).toBeCloseTo(Math.PI * 25 * 10, 0);
  });

  it('centres on a non-unit axis by half the height', () => {
    using c = cylinder(5, 20, { axis: [0, 0, 2], centered: true });
    const b = getBounds(c);
    expect(b.zMin).toBeCloseTo(-10, 6);
    expect(b.zMax).toBeCloseTo(10, 6);
  });
});

describe('sphere()', () => {
  it('creates a sphere with given radius', () => {
    const s = sphere(10);
    const vol = unwrap(measureVolume(s));
    expect(vol).toBeCloseTo((4 / 3) * Math.PI * 1000, 0);
  });

  it('supports at option', () => {
    const s = sphere(5, { at: [10, 0, 0] });
    expect(unwrap(measureVolume(s))).toBeCloseTo((4 / 3) * Math.PI * 125, 0);
  });
});

describe('cone()', () => {
  it('creates a full cone', () => {
    const c = cone(5, 0, 10);
    const vol = unwrap(measureVolume(c));
    // Volume of cone = (1/3) * pi * r^2 * h
    expect(vol).toBeCloseTo((1 / 3) * Math.PI * 25 * 10, 0);
  });

  it('creates a frustum', () => {
    const c = cone(5, 3, 10);
    expect(unwrap(measureVolume(c))).toBeGreaterThan(0);
  });

  it('creates a centered cone', () => {
    const c = cone(5, 0, 10, { centered: true });
    expect(unwrap(measureVolume(c))).toBeCloseTo((1 / 3) * Math.PI * 25 * 10, 0);
  });

  it('centres on a non-unit axis by half the height', () => {
    using c = cone(5, 2, 20, { axis: [0, 3, 0], centered: true });
    const b = getBounds(c);
    expect(b.yMin).toBeCloseTo(-10, 6);
    expect(b.yMax).toBeCloseTo(10, 6);
  });
});

describe('torus()', () => {
  it('creates a torus', () => {
    const t = torus(10, 3);
    expect(unwrap(measureVolume(t))).toBeGreaterThan(0);
  });
});

describe('ellipsoid()', () => {
  it('creates an ellipsoid', () => {
    const e = ellipsoid(10, 5, 3);
    expect(unwrap(measureVolume(e))).toBeGreaterThan(0);
  });

  it('creates an ellipsoid at a position', () => {
    const e = ellipsoid(10, 5, 3, { at: [20, 30, 40] });
    expect(unwrap(measureVolume(e))).toBeGreaterThan(0);
  });
});

describe('a primitive with a size that gives no volume', () => {
  it.each<[string, (size: number) => unknown]>([
    ['box: the depth', (n) => box(1, n, 1)],
    ['cylinder: the radius', (n) => cylinder(n, 1)],
    ['cylinder: the height', (n) => cylinder(1, n)],
    ['sphere: the radius', (n) => sphere(n)],
    ['cone: the larger radius', (n) => cone(n, n, 1)],
    ['cone: the height', (n) => cone(2, 1, n)],
    ['torus: the major radius', (n) => torus(n, 1)],
    ['torus: the minor radius', (n) => torus(2, n)],
    ['ellipsoid: the ry', (n) => ellipsoid(1, n, 1)],
  ])('names the size: %s', (label, make) => {
    for (const size of [0, NaN, Infinity]) expect(() => make(size)).toThrow(label);
  });

  it('refuses a cylinder with a negative height', () => {
    expect(() => cylinder(1, -4)).toThrow('cylinder: the height must be positive');
  });
});

describe('curve primitives', () => {
  it('line() creates an edge between two points', () => {
    const l = line([0, 0, 0], [10, 0, 0]);
    expect(l).toBeDefined();
  });

  it('circle() creates a circular edge', () => {
    const c = circle(5);
    expect(c).toBeDefined();
  });

  it('ellipse() creates an elliptical edge', () => {
    const result = ellipse(10, 5);
    expect(isOk(result)).toBe(true);
  });

  it('helix() creates a helical wire', () => {
    const h = helix(5, 20, 3);
    expect(h).toBeDefined();
  });

  it('threePointArc() creates an arc through 3 points', () => {
    const arc = threePointArc([0, 0, 0], [5, 5, 0], [10, 0, 0]);
    expect(arc).toBeDefined();
  });

  it('ellipseArc() uses degrees', () => {
    const result = ellipseArc(10, 5, 0, 90);
    expect(isOk(result)).toBe(true);
  });

  it('bezier() creates a Bezier curve', () => {
    const result = bezier([
      [0, 0, 0],
      [5, 10, 0],
      [10, 0, 0],
    ]);
    expect(isOk(result)).toBe(true);
  });

  it('tangentArc() creates a tangent arc', () => {
    const arc = tangentArc([0, 0, 0], [1, 0, 0], [5, 5, 0]);
    expect(arc).toBeDefined();
  });
});

describe('topology constructors', () => {
  it('wire() assembles edges into a wire', () => {
    const e1 = line([0, 0, 0], [10, 0, 0]);
    const e2 = line([10, 0, 0], [10, 10, 0]);
    const w = unwrap(wire([e1, e2]));
    expect(w).toBeDefined();
  });

  it('face() creates a planar face from a closed wire', () => {
    const e1 = line([0, 0, 0], [10, 0, 0]);
    const e2 = line([10, 0, 0], [10, 10, 0]);
    const e3 = line([10, 10, 0], [0, 10, 0]);
    const e4 = line([0, 10, 0], [0, 0, 0]);
    const w = unwrap(wireLoop([e1, e2, e3, e4]));
    if (!isPlanarWire(w)) throw new Error('profile is not planar');
    const f = unwrap(face(w));
    expect(unwrap(measureArea(f))).toBeCloseTo(100, 0);
  });

  it('polygon() creates a polygonal face', () => {
    const result = polygon([
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
    ]);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureArea(unwrap(result)))).toBeCloseTo(100, 0);
  });

  it('vertex() creates a vertex at a point', () => {
    const v = vertex([5, 5, 5]);
    expect(v).toBeDefined();
  });

  it('compound() builds a compound from shapes', () => {
    const b1 = box(5, 5, 5);
    const b2 = box(3, 3, 3);
    const c = compound([b1, b2]);
    expect(c).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Transforms
// ---------------------------------------------------------------------------

describe('translate()', () => {
  it('moves a shape by a vector', () => {
    const b = box(10, 10, 10);
    const moved = translate(b, [10, 0, 0]);
    expect(unwrap(measureVolume(moved))).toBeCloseTo(1000, 0);
  });
});

describe('rotate()', () => {
  it('rotates a shape by an angle', () => {
    const b = box(10, 10, 10);
    const rotated = rotate(b, 45);
    expect(unwrap(measureVolume(rotated))).toBeCloseTo(1000, 0);
  });

  it('supports axis and around options', () => {
    const b = box(10, 10, 10);
    const rotated = rotate(b, 90, { axis: [1, 0, 0], at: [5, 5, 5] });
    expect(unwrap(measureVolume(rotated))).toBeCloseTo(1000, 0);
  });
});

describe('mirror()', () => {
  it('mirrors a shape through a plane', () => {
    const b = box(10, 10, 10);
    const mirrored = mirror(b);
    expect(unwrap(measureVolume(mirrored))).toBeCloseTo(1000, 0);
  });

  it('supports normal and at options', () => {
    const b = box(10, 10, 10);
    const mirrored = mirror(b, { normal: [0, 1, 0], at: [0, 5, 0] });
    expect(unwrap(measureVolume(mirrored))).toBeCloseTo(1000, 0);
  });

  // Regression for #1881: a correctly-mirrored cylinder is a valid (indirect)
  // solid — non-degenerate volume, a finite analytic radius, and a finite
  // surface evaluation. The issue's "radius: NaN" symptom came from a malformed
  // call (an array passed where the options object goes), not from the geometry.
  it('produces a valid indirect cylinder that keeps a finite radius', () => {
    const mirrored = mirror(cylinder(5, 10), { normal: [1, 0, 0] });
    expect(unwrap(measureVolume(mirrored))).toBeCloseTo(Math.PI * 25 * 10, 0);

    const cylFace = getFaces(mirrored).find((f) => faceGeomType(f) === 'CYLINDRE');
    expect(cylFace).toBeDefined();
    if (!cylFace) return;
    const kernel = getKernel();
    const cylData = kernel.getSurfaceCylinderData(kernel.extractSurfaceFromFace(cylFace.wrapped));
    expect(cylData?.radius).toBeCloseTo(5, 6);
    const p = kernel.pointOnSurface(cylFace.wrapped, 1, 5);
    expect(p.every((c: number) => Number.isFinite(c))).toBe(true);
  });

  // Regression for #1881: passing positional coordinates where the options
  // object is expected must fail loudly. An array's `at` key resolves to
  // `Array.prototype.at`, which previously corrupted the origin into NaN and
  // silently built a degenerate zero-volume shape.
  it('rejects an array passed in place of the options object', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- deliberate misuse
    expect(() => mirror(box(10, 10, 10), [0, 0, 0] as any)).toThrow(/options object/);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- deliberate misuse
    expect(() => rotate(box(10, 10, 10), 90, [0, 0, 1] as any)).toThrow(/options object/);
  });
});

describe('scale()', () => {
  it('scales a shape uniformly', () => {
    const b = box(10, 10, 10);
    const scaled = scale(b, 2);
    expect(unwrap(measureVolume(scaled))).toBeCloseTo(8000, 0);
  });
});

describe('clone()', () => {
  it('deep copies a shape', () => {
    const b = box(10, 10, 10);
    const cloned = unwrap(clone(b));
    expect(unwrap(measureVolume(cloned))).toBeCloseTo(1000, 0);
  });
});

// ---------------------------------------------------------------------------
// Booleans
// ---------------------------------------------------------------------------

describe('fuse()', () => {
  it('fuses two overlapping shapes', () => {
    const b1 = box(10, 10, 10);
    const b2 = translate(box(10, 10, 10), [5, 0, 0]);
    const result = fuse(b1, b2);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(1500, 0);
  });
});

describe('cut()', () => {
  it('subtracts one shape from another', () => {
    const b1 = box(10, 10, 10);
    const b2 = translate(box(5, 10, 10), [5, 0, 0]);
    const result = cut(b1, b2);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(500, 0);
  });
});

describe('intersect()', () => {
  it('computes intersection of two shapes', () => {
    const b1 = box(10, 10, 10);
    const b2 = translate(box(10, 10, 10), [5, 0, 0]);
    const result = intersect(b1, b2);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(500, 0);
  });
});

// ---------------------------------------------------------------------------
// Modifiers
// ---------------------------------------------------------------------------

describe('fillet()', () => {
  it('fillets all edges of a shape (2-arg)', () => {
    const b = box(10, 10, 10);
    const result = fillet(b, 1);
    expect(isOk(result)).toBe(true);
    expect(isValid(unwrap(result))).toBe(true);
  });

  it('fillets selected edges (3-arg with FinderFn)', () => {
    const b = box(10, 10, 10);
    const result = fillet(b, (e) => e.inDirection('Z'), 1);
    expect(isOk(result)).toBe(true);
    expect(isValid(unwrap(result))).toBe(true);
  });

  it('returns INVALID_EDGE_SELECTION when radius and edges are swapped', () => {
    using b = box(10, 10, 10);
    // @ts-expect-error -- deliberately swapped arguments, as an author might write them
    const result = fillet(b, 1, edgeFinder().inDirection('Z'));
    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.code).toBe('INVALID_EDGE_SELECTION');
      expect(result.error.message).toContain('fillet(shape, edges, radius)');
    }
  });

  it('returns INVALID_EDGE_SELECTION for a swapped variable-radius tuple', () => {
    using b = box(10, 10, 10);
    // @ts-expect-error -- deliberately swapped arguments, as an author might write them
    const result = fillet(b, [1, 2], edgeFinder().inDirection('Z'));
    expect(isErr(result)).toBe(true);
    if (isErr(result)) expect(result.error.code).toBe('INVALID_EDGE_SELECTION');
  });
});

describe('chamfer()', () => {
  it('chamfers all edges', () => {
    const b = box(10, 10, 10);
    const result = chamfer(b, 1);
    expect(isOk(result)).toBe(true);
    expect(isValid(unwrap(result))).toBe(true);
  });

  it('chamfers with distance-angle mode', () => {
    const b = box(20, 20, 20);
    const result = chamfer(b, (e) => e.inDirection('Z'), { distance: 2, angle: 45 });
    expect(isOk(result)).toBe(true);
  });

  it('returns INVALID_EDGE_SELECTION when distance and edges are swapped', () => {
    using b = box(20, 20, 20);
    // @ts-expect-error -- deliberately swapped arguments, as an author might write them
    const result = chamfer(b, { distance: 2, angle: 45 }, edgeFinder().inDirection('Z'));
    expect(isErr(result)).toBe(true);
    if (isErr(result)) expect(result.error.code).toBe('INVALID_EDGE_SELECTION');
  });

  it('returns INVALID_EDGE_SELECTION for a swapped asymmetric-distance tuple', () => {
    using b = box(20, 20, 20);
    // @ts-expect-error -- deliberately swapped arguments, as an author might write them
    const result = chamfer(b, [1, 2], edgeFinder().inDirection('Z'));
    expect(isErr(result)).toBe(true);
    if (isErr(result)) expect(result.error.code).toBe('INVALID_EDGE_SELECTION');
  });
});

describe('shell()', () => {
  it('hollows a shape by removing a face', () => {
    const b = box(20, 20, 20);
    const topFaces = faceFinder().inDirection('Z').findAll(b);
    const result = shell(b, topFaces, 2);
    expect(isOk(result)).toBe(true);
    const vol = unwrap(measureVolume(unwrap(result)));
    expect(vol).toBeLessThan(8000);
    expect(vol).toBeGreaterThan(0);
  });

  it('accepts FinderFn for faces', () => {
    const b = box(20, 20, 20);
    const result = shell(b, (f) => f.inDirection('Z'), 2);
    expect(isOk(result)).toBe(true);
  });
});

describe('offset()', () => {
  it('offsets a shape outward', () => {
    const b = box(10, 10, 10);
    const result = offset(b, 1);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeGreaterThan(1000);
  });
});

describe('thicken()', () => {
  it('thickens a face into a solid', () => {
    const sketch = sketchCircle(10);
    const f = sketch.face();
    const result = thicken(f, 5);
    expect(isOk(result)).toBe(true);
    // Volume may be negative depending on face orientation; check absolute value
    const vol = Math.abs(unwrap(measureVolume(unwrap(result))));
    expect(vol).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// 3D Operations
// ---------------------------------------------------------------------------

describe('extrude()', () => {
  it('extrudes a face with a number (Z direction)', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const result = extrude(f, 5);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(500, 0);
  });

  it('extrudes with a Vec3 direction', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const result = extrude(f, [0, 0, 10]);
    expect(isOk(result)).toBe(true);
    expect(unwrap(measureVolume(unwrap(result)))).toBeCloseTo(1000, 0);
  });

  it('returns error on zero-length vector', () => {
    const f = unwrap(
      polygon([
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [0, 10, 0],
      ])
    );
    const result = extrude(f, 0);
    expect(isErr(result)).toBe(true);
  });
});

describe('revolve()', () => {
  it('revolves a face into a solid of revolution', () => {
    const f = unwrap(
      polygon([
        [5, 0, 0],
        [10, 0, 0],
        [10, 0, 5],
        [5, 0, 5],
      ])
    );
    const result = revolve(f, { axis: [0, 0, 1] });
    expect(isOk(result)).toBe(true);
  });
});

describe('loft()', () => {
  it('lofts through wire profiles', () => {
    const w1 = unwrap(wire([circle(5, { at: [0, 0, 0] })]));
    const w2 = unwrap(wire([circle(3, { at: [0, 0, 10] })]));
    const result = loft([w1, w2]);
    expect(isOk(result)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

describe('heal()', () => {
  it('heals a shape', () => {
    const b = box(10, 10, 10);
    const result = heal(b);
    expect(isOk(result)).toBe(true);
  });
});

describe('simplify()', () => {
  it('simplifies a shape', () => {
    const b = box(10, 10, 10);
    const simplified = unwrap(simplify(b));
    expect(simplified).toBeDefined();
  });
});

describe('mesh()', () => {
  it('meshes a shape for rendering', () => {
    const b = box(10, 10, 10);
    const m = mesh(b);
    expect(m.vertices.length).toBeGreaterThan(0);
    expect(m.triangles.length).toBeGreaterThan(0);
  });
});

describe('meshEdges()', () => {
  it('meshes edges for wireframe', () => {
    const b = box(10, 10, 10);
    const m = meshEdges(b);
    expect(m.lines.length).toBeGreaterThan(0);
  });
});

describe('describe()', () => {
  it('returns shape description', () => {
    const b = box(10, 10, 10);
    const desc = describeShape(b);
    expect(desc).toBeDefined();
  });
});

describe('toBREP() / fromBREP()', () => {
  it('round-trips through BREP serialization', () => {
    const b = box(10, 10, 10);
    const brep = unwrap(toBREP(b));
    expect(brep).toBeTruthy();
    const result = fromBREP(brep);
    expect(isOk(result)).toBe(true);
  });

  it('round-trips every solid of a compound', () => {
    using first = box(10, 10, 10);
    using unplaced = box(5, 5, 5);
    using second = translate(unplaced, [30, 0, 0]);
    using both = compound([first, second]);
    using restored = unwrap(fromBREP(unwrap(toBREP(both))));
    expect(getSolids(restored)).toHaveLength(2);
    expect(unwrap(measureVolume(restored as Shape3D))).toBeCloseTo(1125, 3);
  });
});

describe('isValid()', () => {
  it('returns true for valid shapes', () => {
    expect(isValid(box(10, 10, 10))).toBe(true);
  });
});

describe('isEmpty()', () => {
  it('returns false for non-empty shapes', () => {
    expect(isEmpty(box(10, 10, 10))).toBe(false);
  });
});
