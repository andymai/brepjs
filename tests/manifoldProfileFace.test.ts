// @vitest-environment node
/**
 * Profile faces on the manifold adapter answer their normal natively.
 *
 * `extrude` reads the normal of a planar face to reject a vector in its plane.
 * A profile face has no B-rep surface, so a normal query that replays the face
 * onto OCCT costs one replay for each extrusion on the preview kernel.
 */
import { describe, it, beforeAll, expect, vi } from 'vitest';
import { initKernel, initOCCT } from './setup.js';
import { getKernel } from '@/kernel/index.js';
import { withKernel, extrude, polygon, measureVolume, unwrap, isErr } from '@/index.js';

let haveManifold = false;
beforeAll(async () => {
  await initOCCT();
  try {
    await initKernel('manifold');
    haveManifold = true;
  } catch {
    haveManifold = false;
  }
}, 60_000);

type Pt = [number, number, number];
// A triangle of 50 mm² in a plane that contains the Z axis.
const TRIANGLE: Pt[] = [
  [3, 4, 0],
  [9, 12, 0],
  [3, 4, 10],
];

describe('manifold profile faces', () => {
  it('reports the same normal as the OCCT face of the same outline', () => {
    if (!haveManifold) return;
    const expected = withKernel('occt-wasm', () => {
      using face = unwrap(polygon(TRIANGLE));
      return getKernel().surfaceNormal(face.wrapped, 0, 0);
    });
    withKernel('manifold', () => {
      using face = unwrap(polygon(TRIANGLE));
      expect(getKernel().surfaceType(face.wrapped)).toBe('plane');
      const normal = getKernel().surfaceNormal(face.wrapped, 0, 0);
      for (let i = 0; i < 3; i++) expect(normal[i]).toBeCloseTo(expected[i] ?? NaN, 9);
    });
  });

  it('extrudes and rejects an in-plane vector without a query on OCCT', () => {
    if (!haveManifold) return;
    const spies = (['occt', 'occt-wasm'] as const).flatMap((id) => [
      vi.spyOn(getKernel(id), 'surfaceNormal'),
      vi.spyOn(getKernel(id), 'uvBounds'),
      vi.spyOn(getKernel(id), 'makeFace'),
    ]);
    try {
      withKernel('manifold', () => {
        using face = unwrap(polygon(TRIANGLE));
        const flat = extrude(face, 20);
        expect(isErr(flat)).toBe(true);
        if (isErr(flat)) expect(flat.error.code).toBe('EXTRUDE_VECTOR_IN_PLANE');

        // 50 mm² swept 5 mm along the unit normal [0.8, -0.6, 0].
        using prism = unwrap(extrude(face, [4, -3, 0]));
        expect(unwrap(measureVolume(prism))).toBeCloseTo(250, 6);
      });
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});

it('knows without OCCT if a wire is closed', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const [a, b, c] = TRIANGLE as [Pt, Pt, Pt];
    const edges = [k.makeLineEdge(a, b), k.makeLineEdge(b, c), k.makeLineEdge(c, a)];
    const wires = [k.makeWire(edges), k.makeWire(edges.slice(0, 2))];
    const moved = wires.map((wire) => k.translate(wire, 1, 2, 3));
    const spies = (['occt', 'occt-wasm'] as const).map((id) =>
      vi.spyOn(getKernel(id), 'curveIsClosed')
    );
    try {
      for (const pair of [wires, moved]) {
        expect(pair.map((wire) => k.curveIsClosed(wire))).toEqual([true, false]);
      }
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      expect(wires.map((wire) => k.iterShapes(wire, 'edge').length)).toEqual([3, 2]);
    } finally {
      for (const spy of spies) spy.mockRestore();
      for (const shape of [...edges, ...wires, ...moved]) k.dispose(shape);
    }
  });
});

it('keeps a wire closed in another wire, and does not close a gap', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const [a, b, c] = TRIANGLE as [Pt, Pt, Pt];
    const edges = [k.makeLineEdge(a, b), k.makeLineEdge(b, c), k.makeLineEdge(c, a)];
    const loop = k.makeWire(edges);
    const again = k.makeWireFromMixed([loop]);
    const withGap = k.makeWire([edges[0], edges[2]]);
    const square: Pt[] = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ];
    const sides = square.map((p, i) => k.makeLineEdge(p, square[(i + 1) % 4] as Pt));
    const twoSides = k.makeWire([sides[0], sides[2]]);
    const gapInside = k.makeWireFromMixed([twoSides, sides[3]]);
    try {
      expect(
        [loop, again, withGap, twoSides, gapInside].map((wire) => k.curveIsClosed(wire))
      ).toEqual([true, true, false, false, false]);
      expect(k.iterShapes(again, 'edge')).toHaveLength(3);
    } finally {
      for (const shape of [...edges, ...sides, loop, again, withGap, twoSides, gapInside]) {
        k.dispose(shape);
      }
    }
  });
});

it('joins edges at either end, and keeps each edge of a wire with a gap', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const [a, b, c] = TRIANGLE as [Pt, Pt, Pt];
    const edges = [k.makeLineEdge(b, a), k.makeLineEdge(b, c), k.makeLineEdge(c, a)];
    const loop = k.makeWire(edges);
    const square: Pt[] = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ];
    const sides = square.map((p, i) => k.makeLineEdge(p, square[(i + 1) % 4] as Pt));
    const gapFirst = k.makeWire([sides[0], sides[2], sides[3]]);
    try {
      expect([loop, gapFirst].map((wire) => k.curveIsClosed(wire))).toEqual([true, false]);
      expect(k.iterShapes(loop, 'edge')).toHaveLength(3);
      const face = k.makeFace(loop);
      const prism = k.extrude(face, [0.8, -0.6, 0], 5);
      expect(k.volume(prism)).toBeCloseTo(250, 6);
      for (const shape of [face, prism]) k.dispose(shape);
      // Three sides, and the line across the gap.
      expect(k.iterShapes(gapFirst, 'edge')).toHaveLength(4);
    } finally {
      for (const shape of [...edges, ...sides, loop, gapFirst]) k.dispose(shape);
    }
  });
});

it('joins the edges of a wire in any order', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const corners: Pt[] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 20, 0],
      [0, 20, 0],
    ];
    const sides = corners.map((p, i) => k.makeLineEdge(p, corners[(i + 1) % 4] as Pt));
    const mixed = [sides[1], sides[2], sides[0], sides[3]];
    const loops = [k.makeWire(mixed), k.makeWireFromMixed(mixed)];
    try {
      for (const loop of loops) {
        expect(k.curveIsClosed(loop)).toBe(true);
        expect(k.iterShapes(loop, 'edge')).toHaveLength(4);
        const face = k.makeFace(loop);
        const prism = k.extrude(face, [0, 0, 1], 1);
        expect(k.volume(prism)).toBeCloseTo(200, 6);
        for (const shape of [face, prism]) k.dispose(shape);
      }
    } finally {
      for (const shape of [...sides, ...loops]) k.dispose(shape);
    }
  });
});

it('closes an outline with a very flat arc', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const edges = [
      k.makeArcEdge([0, 0, 0], [5000, -0.0005, 0], [10000, 0, 0]),
      k.makeLineEdge([10000, 0, 0], [10000, 10, 0]),
      k.makeLineEdge([10000, 10, 0], [0, 10, 0]),
      k.makeLineEdge([0, 10, 0], [0, 0, 0]),
    ];
    const outline = k.makeWire(edges);
    try {
      expect(k.curveIsClosed(outline)).toBe(true);
    } finally {
      for (const shape of [...edges, outline]) k.dispose(shape);
    }
  });
});

it('classifies construction profiles, a solid and its native subshapes', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    using face = unwrap(polygon(TRIANGLE));
    using solid = unwrap(extrude(face, [4, -3, 0]));
    const edge = k.makeLineEdge([0, 0, 0], [1, 0, 0]);
    try {
      const wire = k.makeWire([edge]);
      try {
        expect(k.shapeType(edge)).toBe('edge');
        expect(k.shapeType(wire)).toBe('wire');
        expect(k.shapeType(face.wrapped)).toBe('face');
        expect(k.shapeType(solid.wrapped)).toBe('solid');
        const copies = [edge, wire, face.wrapped, solid.wrapped].map((shape) => k.copyShape(shape));
        try {
          expect(copies.map((copy) => k.shapeType(copy))).toEqual([
            'edge',
            'wire',
            'face',
            'solid',
          ]);
        } finally {
          copies.forEach((copy) => {
            k.dispose(copy);
          });
        }
        for (const kind of ['face', 'edge', 'vertex'] as const) {
          const items = k.iterShapes(solid.wrapped, kind);
          expect(items.length).toBeGreaterThan(0);
          items.forEach((item) => {
            expect(k.shapeType(item)).toBe(kind);
          });
        }
      } finally {
        k.dispose(wire);
      }
    } finally {
      k.dispose(edge);
    }
  });
});
