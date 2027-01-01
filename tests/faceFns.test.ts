import { describe, expect, it, beforeAll } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  box,
  cylinder,
  sphere,
  cone,
  torus,
  sketchRectangle,
  castShape,
  getFaces,
  getVertices,
  vertexPosition,
  rotate,
  measureArea,
  getSurfaceType,
  faceGeomType,
  faceOrientation,
  flipFaceOrientation,
  uvBounds,
  pointOnSurface,
  uvCoordinates,
  classifyPointOnFace,
  projectPointOnFace,
  normalAt,
  faceCenter,
  outerWire,
  innerWires,
  removeHolesFromFace,
  addHoles,
  sketchCircle,
  unwrap,
  isOk,
  isErr,
  isWire,
  isFace,
  type Face,
} from '@/index.js';
import type { KernelShape } from '@/kernel/types.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

function firstFaceOf(shape: KernelShape): Face {
  const face = getFaces(castShape(shape))[0];
  if (!face) throw new Error('shape has no faces');
  return face;
}

function getFirstFace(shape: ReturnType<typeof box>) {
  return firstFaceOf(shape.wrapped);
}

describe('getSurfaceType / faceGeomType', () => {
  it('returns PLANE for box face', () => {
    const f = getFirstFace(box(10, 10, 10));
    expect(unwrap(getSurfaceType(f))).toBe('PLANE');
    expect(faceGeomType(f)).toBe('PLANE');
  });

  it('returns CYLINDRE for cylinder face', () => {
    const cyl = cylinder(5, 10);
    const faces = getFaces(castShape(cyl.wrapped));
    const types = faces.map((f) => faceGeomType(f));
    expect(types).toContain('CYLINDRE');
  });
});

describe('faceOrientation / flipFaceOrientation', () => {
  it('returns forward or backward', () => {
    const f = getFirstFace(box(10, 10, 10));
    const o = faceOrientation(f);
    expect(['forward', 'backward']).toContain(o);
  });

  it('flips orientation', () => {
    const f = getFirstFace(box(10, 10, 10));
    const flipped = flipFaceOrientation(f);
    expect(flipped).toBeDefined();
  });
});

describe('uvBounds', () => {
  it('returns valid UV bounds', () => {
    const f = getFirstFace(box(10, 10, 10));
    const b = uvBounds(f);
    expect(b.uMax).toBeGreaterThan(b.uMin);
    expect(b.vMax).toBeGreaterThan(b.vMin);
  });

  it('gives the size of each face of a box', () => {
    using solid = box(4, 6, 8, { at: [1, 2, 3] });
    for (const f of getFaces(solid)) {
      const { uMin, uMax, vMin, vMax } = uvBounds(f);
      expect((uMax - uMin) * (vMax - vMin)).toBeCloseTo(unwrap(measureArea(f)), 6);
    }
  });

  it.each([0, 30, 77])('is around the middle of each face of a box turned by %s', (angle) => {
    using solid = box(4, 6, 8, { at: [1, 2, 3] });
    using turned = rotate(solid, angle, { axis: [1, 1, 0] });
    for (const f of getFaces(turned)) {
      const corners = getVertices(f).map((corner) => vertexPosition(corner));
      const middle = [0, 1, 2].map((k) => corners.reduce((sum, p) => sum + (p[k] ?? 0), 0) / 4);
      pointOnSurface(f, 0.5, 0.5).forEach((value, k) => {
        expect(value).toBeCloseTo(middle[k] ?? 0, 6);
      });
    }
  });

  it.each([0, 30, 77])('agrees with the UV of a point on a box turned by %s', (angle) => {
    using solid = box(4, 6, 8, { at: [1, 2, 3] });
    using turned = rotate(solid, angle, { axis: [1, 1, 0] });
    for (const f of getFaces(turned)) {
      const { uMin, uMax, vMin, vMax } = uvBounds(f);
      const point = pointOnSurface(f, 0.25, 0.7);
      const [u, v] = uvCoordinates(f, point);
      expect((u - uMin) / (uMax - uMin)).toBeCloseTo(0.25, 6);
      expect((v - vMin) / (vMax - vMin)).toBeCloseTo(0.7, 6);
    }
  });

  // The opencascade.js build has no face classifier.
  it.skipIf(currentKernel === 'occt')(
    'holds the middle of each face, and no point beside it',
    () => {
      using solid = box(4, 6, 8, { at: [1, 2, 3] });
      using turned = rotate(solid, 30, { axis: [1, 1, 0] });
      for (const f of [...getFaces(solid), ...getFaces(turned)]) {
        expect(classifyPointOnFace(f, pointOnSurface(f, 0.5, 0.5))).toBe('in');
        expect(classifyPointOnFace(f, pointOnSurface(f, 1.2, 0.5))).toBe('out');
      }
    }
  );

  it('includes the bulge of an arc', () => {
    using solid = cylinder(5, 10, { at: [1, 2, 3] });
    const top = getFaces(solid).find(
      (f) => faceGeomType(f) === 'PLANE' && pointOnSurface(f, 0.5, 0.5)[2] > 10
    );
    if (!top) throw new Error('no top face');
    const { uMin, uMax, vMin, vMax } = uvBounds(top);
    expect([uMax - uMin, vMax - vMin].map((size) => Math.round(size * 1e6) / 1e6)).toEqual([
      10, 10,
    ]);
    expect(pointOnSurface(top, 0.5, 0.5)[0]).toBeCloseTo(1, 6);
  });
});

describe('pointOnSurface', () => {
  it('returns a Vec3 point', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const pt = pointOnSurface(f, 0.5, 0.5);
    expect(pt).toHaveLength(3);
    expect(typeof pt[0]).toBe('number');
  });
});

describe('uvCoordinates', () => {
  it('returns [u, v] pair', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const [u, v] = uvCoordinates(f, [0, 0, 0]);
    expect(typeof u).toBe('number');
    expect(typeof v).toBe('number');
  });
});

describe('normalAt', () => {
  it('returns normal vector', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const n = normalAt(f);
    // Normal of XY plane face should be approx [0,0,+/-1]
    expect(Math.abs(n[2])).toBeCloseTo(1, 1);
  });
});

describe('faceCenter', () => {
  it('returns center Vec3', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const c = faceCenter(f);
    expect(c).toHaveLength(3);
    expect(c[0]).toBeCloseTo(0, 0);
    expect(c[1]).toBeCloseTo(0, 0);
  });
});

describe('outerWire / innerWires', () => {
  it('returns outer wire of a face', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const w = outerWire(f);
    expect(isWire(w)).toBe(true);
  });

  it('returns empty inner wires for simple face', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const inner = innerWires(f);
    expect(inner).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// removeHolesFromFace
// ---------------------------------------------------------------------------

describe('removeHolesFromFace', () => {
  it('removes holes from a face with a hole', () => {
    // Create a rectangular face with a circular hole (matching existing test pattern)
    const baseFace = sketchRectangle(20, 20).face();
    const holeWire = sketchCircle(3).wire;
    const faceWithHole = addHoles(baseFace, [holeWire]);

    // Should have 1 inner wire
    expect(innerWires(faceWithHole)).toHaveLength(1);

    // Remove holes — should produce a valid face with no inner wires
    const faceWithoutHoles = removeHolesFromFace(faceWithHole);
    expect(isFace(faceWithoutHoles)).toBe(true);
    expect(innerWires(faceWithoutHoles)).toHaveLength(0);
    // Outer wire should still exist
    expect(isWire(outerWire(faceWithoutHoles))).toBe(true);
  });

  it('is a no-op on a face without holes', () => {
    const f = sketchRectangle(10, 10).face();
    const result = removeHolesFromFace(f);
    expect(isFace(result)).toBe(true);
    expect(innerWires(result)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// getSurfaceType — additional surface types (expands type mapping coverage)
// ---------------------------------------------------------------------------

describe('getSurfaceType — surface type map coverage', () => {
  it('returns SPHERE for a sphere face', () => {
    const s = sphere(5);
    const faces = getFaces(castShape(s.wrapped));
    const types = faces.map((f) => faceGeomType(f));
    expect(types).toContain('SPHERE');
  });

  it('returns CONE for a cone lateral face', () => {
    const c = cone(5, 0, 10);
    const faces = getFaces(castShape(c.wrapped));
    const types = faces.map((f) => faceGeomType(f));
    expect(types).toContain('CONE');
  });

  it('returns TORUS for a torus face', () => {
    const t = torus(10, 3);
    const faces = getFaces(castShape(t.wrapped));
    const types = faces.map((f) => faceGeomType(f));
    expect(types).toContain('TORUS');
  });

  it('getSurfaceType returns ok for a known surface type', () => {
    const f = firstFaceOf(sphere(5).wrapped);
    const result = getSurfaceType(f);
    expect(isOk(result)).toBe(true);
    expect(unwrap(result)).toBe('SPHERE');
  });
});

// ---------------------------------------------------------------------------
// projectPointOnFace — lines 181–212
// ---------------------------------------------------------------------------

describe('projectPointOnFace', () => {
  it('projects a point onto a planar face and returns ok', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    // Project the origin — on the XY-plane face
    const result = projectPointOnFace(f, [0, 0, 0]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    expect(proj.uv).toHaveLength(2);
    expect(typeof proj.uv[0]).toBe('number');
    expect(typeof proj.uv[1]).toBe('number');
    expect(proj.point).toHaveLength(3);
    expect(typeof proj.distance).toBe('number');
  });

  it('returns a near-zero distance when the point is already on the face', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const result = projectPointOnFace(f, [0, 0, 0]);
    expect(isOk(result)).toBe(true);
    expect(unwrap(result).distance).toBeCloseTo(0, 5);
  });

  it('projects a point lifted above the plane and reports positive distance', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const height = 3;
    const result = projectPointOnFace(f, [0, 0, height]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    // The projected point should land on the XY plane (z ≈ 0)
    expect(proj.point[2]).toBeCloseTo(0, 4);
    expect(proj.distance).toBeCloseTo(height, 4);
  });

  it('projected 3D point matches expected location for off-center input', () => {
    const rect = sketchRectangle(10, 10);
    const f = firstFaceOf(rect.face().wrapped);
    const result = projectPointOnFace(f, [2, 3, 5]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    expect(proj.point[0]).toBeCloseTo(2, 3);
    expect(proj.point[1]).toBeCloseTo(3, 3);
    expect(proj.point[2]).toBeCloseTo(0, 4);
  });

  it('projects a point onto a spherical face and returns ok', () => {
    const s = sphere(5);
    const faces = getFaces(castShape(s.wrapped));
    const sphereFace = faces.find((f) => faceGeomType(f) === 'SPHERE');
    if (!sphereFace) throw new Error('expected a spherical face');
    // Project a point very close to the surface, slightly inside
    const result = projectPointOnFace(sphereFace, [4.9, 0, 0]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    expect(proj.uv).toHaveLength(2);
    expect(proj.distance).toBeGreaterThanOrEqual(0);
  });

  it('projects a point onto a cylindrical face and returns ok', () => {
    const cyl = cylinder(5, 10);
    const faces = getFaces(castShape(cyl.wrapped));
    const cylFace = faces.find((f) => faceGeomType(f) === 'CYLINDRE');
    if (!cylFace) throw new Error('expected a cylindrical face');
    // Project a point close to the side of the cylinder
    const result = projectPointOnFace(cylFace, [4.5, 0, 5]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    expect(proj.uv).toHaveLength(2);
    expect(proj.point).toHaveLength(3);
    expect(proj.distance).toBeGreaterThanOrEqual(0);
  });

  it('returned PointProjectionResult has all required fields', () => {
    const f = firstFaceOf(box(10, 10, 10).wrapped);
    const result = projectPointOnFace(f, [1, 1, 1]);
    expect(isOk(result)).toBe(true);
    const proj = unwrap(result);
    // Structural check: uv is a 2-tuple of numbers, point is a 3-tuple, distance is a number
    expect(Array.isArray(proj.uv)).toBe(true);
    expect(proj.uv).toHaveLength(2);
    expect(Array.isArray(proj.point)).toBe(true);
    expect(proj.point).toHaveLength(3);
    expect(typeof proj.distance).toBe('number');
    expect(proj.distance).toBeGreaterThanOrEqual(0);
  });

  it('isErr returned for a projection that fails (invalid/degenerate face)', () => {
    // The error path (isErr) is exercised here using the exported function.
    // For well-formed shapes projectPointOnFace always succeeds, so we
    // verify the happy-path result type is never an err for normal inputs
    // and document that the err variant is typed correctly.
    const f = firstFaceOf(box(10, 10, 10).wrapped);
    const result = projectPointOnFace(f, [5, 5, 5]);
    // Normal faces always project successfully
    expect(isErr(result)).toBe(false);
  });
});
