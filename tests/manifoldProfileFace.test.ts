// @vitest-environment node
/**
 * Profile faces on the manifold adapter answer their normal natively.
 *
 * `extrude` reads the normal of a planar face to reject a vector in its plane.
 * A profile face has no B-rep surface, so a normal query that replays the face
 * onto OCCT costs one replay for each extrusion on the preview kernel.
 */
import { describe, it, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { initKernel, initOCCT } from './setup.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import { DisposalScope } from '@/core/disposal.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import { getAtOrThrow } from '@/utils/arrayAccess.js';
import {
  withKernel,
  addHoles,
  circle,
  exportSTEP,
  extrude,
  face,
  getBounds,
  importSVGPathD,
  isClosedWire,
  isPlanarWire,
  isValid,
  line,
  loft,
  polygon,
  translate,
  measureVolume,
  revolve,
  sweep,
  unwrap,
  unwrapErr,
  isErr,
  isOk,
  Sketch,
  wire,
  type Result,
} from '@/index.js';
import { Drawing } from '@/sketching/drawing.js';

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
const on = (...points: [number, number][]): Pt[] => points.map(([x, y]) => [x, y, 0]);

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

it.each<[string, Pt[], boolean, boolean]>([
  ['an open wire', on([0, 0], [10, 0], [10, 10]), false, true],
  ['an open wire that leaves its plane', [...on([0, 0], [9, 0], [9, 9]), [9, 9, 9]], false, false],
  ['a corner 9 mm above the plane', [...on([0, 0], [10, 0], [10, 10]), [0, 10, 9]], true, false],
  ['a corner 0.01 mm above', [...on([0, 0], [10, 0], [10, 10]), [0, 10, 0.01]], true, false],
  ['a corner 1e-6 mm above', [...on([0, 0], [10, 0], [10, 10]), [0, 10, 1e-6]], true, true],
  ['a slanted triangle', TRIANGLE, true, true],
  [
    'two equal loops that cancel, in the XZ plane',
    [
      [0, 0, 0],
      [5, 0, 5],
      [5, 0, 0],
      [0, 0, 5],
    ],
    true,
    true,
  ],
])('checks if a wire is closed and planar: %s', (_name, corners, closed, planar) => {
  if (!haveManifold) return;
  for (const id of ['occt-wasm', 'manifold'] as const) {
    withKernel(id, () => {
      using scope = new DisposalScope();
      const count = corners.length - (closed ? 0 : 1);
      const sides = corners
        .slice(0, count)
        .map((p, i) => scope.register(line(p, getAtOrThrow(corners, (i + 1) % corners.length))));
      const outline = scope.register(unwrap(wire(sides)));
      const moved = scope.register(translate(outline, [100, -20, 3]));
      for (const w of [outline, moved]) {
        expect(isClosedWire(w), id).toBe(closed);
        // occt-wasm can also refuse an open wire that lies in a plane.
        if (closed || id === 'manifold') expect(isPlanarWire(w), id).toBe(planar);
      }
    });
  }
});

it('gives the same answer for a wire from each of its corners', () => {
  if (!haveManifold) return;
  const corners: Pt[] = [...on([0, 0], [10, 0]), [4, 4, 1e-6], [0, 10, 0]];
  withKernel('manifold', () => {
    using scope = new DisposalScope();
    const answers = corners.map((_, start) => {
      const turned = [...corners.slice(start), ...corners.slice(0, start)];
      const sides = turned.map((p, i) =>
        scope.register(line(p, getAtOrThrow(turned, (i + 1) % 4)))
      );
      return isPlanarWire(scope.register(unwrap(wire(sides))));
    });
    expect(answers).toEqual([true, true, true, true]);
  });
});

it('finds the plane of a tilted circle, and none for one line', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    using edge = circle(5, { at: [100, 20, 3], axis: [1, 2, 3] });
    using ring = unwrap(wire([edge]));
    expect(isPlanarWire(ring)).toBe(true);
    using side = line([0, 0, 0], [5, 0, 0]);
    using path = unwrap(wire([side]));
    expect(isPlanarWire(path)).toBe(false);
  });
});

it.each(['manifold', 'occt'] as const)('makes a face only from a planar wire of %s', (id) => {
  if (!haveManifold) return;
  const manifold = getKernel('manifold');
  const k = getKernel(id);
  for (const height of [0, 9]) {
    const corners: Pt[] = [...on([0, 0], [10, 0], [10, 10]), [0, 10, height]];
    const sides = corners.map((p, i) => k.makeLineEdge(p, getAtOrThrow(corners, (i + 1) % 4)));
    const outline = k.makeWire(sides);
    try {
      for (const planar of [true, false]) {
        const make = () => {
          manifold.dispose(manifold.makeFace(outline, planar));
        };
        if (height === 0) expect(make).not.toThrow();
        else expect(make).toThrow('not planar');
      }
    } finally {
      for (const shape of [...sides, outline]) k.dispose(shape);
    }
  }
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
    const withGap = k.makeWire([sides[0], sides[2]]);
    try {
      expect([loop, withGap].map((wire) => k.curveIsClosed(wire))).toEqual([true, false]);
      expect(k.iterShapes(loop, 'edge')).toHaveLength(3);
      const face = k.makeFace(loop);
      const prism = k.extrude(face, [0.8, -0.6, 0], 5);
      expect(k.volume(prism)).toBeCloseTo(250, 6);
      for (const shape of [face, prism]) k.dispose(shape);
      // Two sides, and the line across the gap.
      expect(k.iterShapes(withGap, 'edge')).toHaveLength(3);
    } finally {
      for (const shape of [...edges, ...sides, loop, withGap]) k.dispose(shape);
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

const SQUARE: Pt[] = [
  [0, 0, 0],
  [10, 0, 0],
  [10, 20, 0],
  [0, 20, 0],
];
// Two squares of 1 mm² that share the corner (1, 1).
const STEPS: Pt[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [2, 1, 0],
  [2, 2, 0],
  [1, 2, 0],
  [1, 1, 0],
  [0, 1, 0],
];

function sideOf(corners: Pt[], side: number, isBackwards = false): KernelShape {
  const ends: [Pt, Pt] = [
    getAtOrThrow(corners, side),
    getAtOrThrow(corners, (side + 1) % corners.length),
  ];
  return getKernel().makeLineEdge(...((isBackwards ? ends.reverse() : ends) as [Pt, Pt]));
}

/** The area that a wire bounds, or `undefined` when the wire is open. Disposes the wire. */
function boundedArea(outline: KernelShape): number | undefined {
  const k = getKernel();
  using scope = new DisposalScope();
  const own = (shape: KernelShape): KernelShape => {
    scope.register({
      delete: () => {
        k.dispose(shape);
      },
    });
    return shape;
  };
  own(outline);
  if (!k.curveIsClosed(outline)) return undefined;
  return k.volume(own(k.extrude(own(k.makeFace(outline)), [0, 0, 1], 1)));
}

function areaOfSides(corners: Pt[], order: number[], backwards: number[] = []): number | undefined {
  const k = getKernel();
  const sides = order.map((side) => sideOf(corners, side, backwards.includes(side)));
  const area = boundedArea(k.makeWire(sides));
  for (const side of sides) k.dispose(side);
  return area;
}

function permutations(items: number[]): number[][] {
  if (items.length === 0) return [[]];
  return items.flatMap((item) =>
    permutations(items.filter((other) => other !== item)).map((rest) => [item, ...rest])
  );
}

it.each([
  ['at its end', 3],
  ['between two sides', 1],
])('takes an outline with a gap %s that close() leaves', (_name, sideWithGap) => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const closed = [1e-6, 3e-6].map((gap) => {
      const sides = SQUARE.map((from, i) => {
        const [x, y, z] = SQUARE[(i + 1) % 4] as Pt;
        return k.makeLineEdge(from, i === sideWithGap ? [x + gap, y + gap, z] : [x, y, z]);
      });
      const wire = k.makeWire(sides);
      const isClosed = k.curveIsClosed(wire);
      for (const shape of [...sides, wire]) k.dispose(shape);
      return isClosed;
    });
    expect(closed).toEqual([true, false]);
  });
});

it.each<[string, string, number | undefined]>([
  ['the area of a square ring', 'M0 0H10V10H0Z M2 2V8H8V2Z', 64],
  ['the area of two squares', 'M2 2H6V6H2Z M12 2H16V6H12Z', 32],
  ['no area for a square and an open part', 'M2 2H6V6H2Z M12 2H16V6', undefined],
])('an SVG path gives %s', (_name, path, area) => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    using scope = new DisposalScope();
    using drawing = new Drawing(unwrap(importSVGPathD(path)));
    const sketch = scope.register(drawing.sketchOnPlane('XY') as Sketch);
    const wires = [
      k.copyShape(sketch.wire.wrapped),
      k.makeWireFromMixed([sketch.wire.wrapped]),
      k.translate(sketch.wire.wrapped, 5, 0, 0),
    ];
    const areas = wires.map((wire) => boundedArea(wire));
    expect(areas.map((a) => a && Math.round(a * 1e6) / 1e6)).toEqual([area, area, area]);
  });
});

it('a wire whose last loop ends at its first point does not repeat this point', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    using scope = new DisposalScope();
    const path = 'M0 0H4V4H0Z M10 10H12V12H10Z M0 0V-4H-4V0Z';
    using drawing = new Drawing(unwrap(importSVGPathD(path)));
    const { wrapped } = scope.register(drawing.sketchOnPlane('XY') as Sketch).wire;
    const wires = [wrapped, k.makeWireFromMixed([wrapped]), k.translate(wrapped, 5, 0, 0)];
    // 12 sides, and the lines to the second loop and to the third one.
    expect(wires.map((wire) => k.iterShapes(wire, 'edge').length)).toEqual([14, 14, 14]);
    for (const outline of wires.slice(1)) k.dispose(outline);
    using solid = (drawing.sketchOnPlane('XY') as Sketch).extrude(1);
    expect(isOk(exportSTEP(solid))).toBe(true);
  });
});

it('joins the sides of a square in each order and each direction', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    for (const order of permutations([0, 1, 2, 3])) {
      for (let directions = 0; directions < 16; directions++) {
        const backwards = order.filter((side) => directions & (1 << side));
        expect(areaOfSides(SQUARE, order, backwards)).toBeCloseTo(200, 6);
      }
    }
  });
});

/** The solid of `revolve()` around the Y axis. The outline has the given sides, in this order. */
function revolvedSides(corners: Pt[], order: number[], backwards: number[]) {
  using scope = new DisposalScope();
  const sides = order.map((side) => {
    const start = getAtOrThrow(corners, side);
    const end = getAtOrThrow(corners, (side + 1) % corners.length);
    return scope.register(backwards.includes(side) ? line(end, start) : line(start, end));
  });
  // `revolve()` also takes an open outline.
  const outline = unwrap(wire(sides)) as ConstructorParameters<typeof Sketch>[0];
  const options = { defaultOrigin: [0, 0, 0], defaultDirection: [0, 0, 1] } as const;
  return new Sketch(outline, { ...options }).revolve([0, 1, 0]);
}

const ORDERS_OF_4 = permutations([0, 1, 2, 3]);
const CONE_VOLUME = (80 * Math.PI) / 3;

it.each<[string, Pt[], number[][], number[], number]>([
  ['a rectangle', on([0, 0], [4, 0], [4, 5], [0, 5]), ORDERS_OF_4, [], 80 * Math.PI],
  ['a backward rectangle', on([0, 0], [0, 5], [4, 5], [4, 0]), ORDERS_OF_4, [], 80 * Math.PI],
  ['a triangle', on([0, 0], [4, 0], [0, 5]), permutations([0, 1, 2]), [], CONE_VOLUME],
  ['an open half section', on([0, 0], [4, 2], [0, 5]), permutations([0, 1]), [], CONE_VOLUME],
  [
    'a concave outline with one side backwards',
    on([1, 0], [5, 0], [2, 1], [3, 5]),
    [
      [2, 1, 3, 0],
      [1, 3, 0, 2],
      [3, 0, 2, 1],
    ],
    [0],
    (50 * Math.PI) / 3,
  ],
])('revolves the sides of %s in another order', (_name, corners, orders, backwards, volume) => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    for (const order of orders) {
      using solid = revolvedSides(corners, order, backwards);
      expect(isValid(solid), `order ${order.join()}`).toBe(true);
      expect(unwrap(measureVolume(solid)) / volume, `order ${order.join()}`).toBeCloseTo(1, 3);
    }
  });
});

it.each(['M0 0H4V4H0Z', 'M0 0V4H4V0Z', 'M0 0H4V4H0'])('revolves the SVG path %s', (path) => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    using drawing = new Drawing(unwrap(importSVGPathD(path)));
    using solid = (drawing.sketchOnPlane('XY') as Sketch).revolve([0, 1, 0]);
    expect(isValid(solid)).toBe(true);
    expect(unwrap(measureVolume(solid)) / (64 * Math.PI)).toBeCloseTo(1, 3);
  });
});

it.each<[string, number[], number[], number | undefined]>([
  ['the order of the outline', [0, 1, 2, 3, 4, 5, 6, 7], [], 2],
  ['the order of the outline, the first side backwards', [0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 5], 2],
  ['an order that joins', [0, 1, 6, 7, 2, 3, 4, 5], [], 2],
  ['a mixed order', [5, 1, 0, 3, 2, 4, 7, 6], [], 2],
  ['a mixed order and two directions', [5, 1, 0, 3, 2, 4, 7, 6], [2, 6], undefined],
])(
  'gives the exact area or no face for an outline that touches itself: %s',
  (_name, order, backwards, area) => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      const measured = areaOfSides(STEPS, order, backwards);
      if (area === undefined) expect(measured).toBeUndefined();
      else expect(measured).toBeCloseTo(area, 6);
    });
  }
);

it('uses the pieces of a wire with a gap, also after a move', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const sides = SQUARE.map((_, side) => sideOf(SQUARE, side));
    const twoSides = k.makeWire([sides[0], sides[2]]);
    const far = k.translate(twoSides, 5, 0, 0);
    const back = k.translate(far, -5, 0, 0);
    for (const piece of [twoSides, back]) {
      expect(boundedArea(k.makeWireFromMixed([piece, sides[1], sides[3]]))).toBeCloseTo(200, 6);
    }
    for (const shape of [...sides, twoSides, far, back]) k.dispose(shape);
  });
});

it('gives an open path the direction of its sides', () => {
  if (!haveManifold) return;
  withKernel('manifold', () => {
    const k = getKernel();
    const sides = [1, 2, 0].map((side) => sideOf(SQUARE, side));
    const path = k.makeWire(sides);
    const ends = k.curveParameters(path).map((param) => k.curvePointAtParam(path, param));
    expect(ends).toEqual([SQUARE[0], SQUARE[3]]);
    for (const shape of [...sides, path]) k.dispose(shape);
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

describe('a wire with three or more loops on Manifold', () => {
  const L_SHAPE = 'M2 2H6V6H2Z M12 2H16V6H12Z M2 12H6V16H2Z';
  const volumeOf = (shape: Parameters<typeof measureVolume>[0]) => unwrap(measureVolume(shape));
  const loops = (scope: DisposalScope) => {
    const corners = (x: number, y: number) => on([x, y], [x + 4, y], [x + 4, y + 4], [x, y + 4]);
    const squares = [corners(2, 2), corners(12, 2), corners(2, 12)];
    const edges = squares.flatMap((square) =>
      square.map((_, side) => scope.track(edgeOf(square, side)))
    );
    const profile = scope.track(unwrap(wire(edges)));
    if (!isClosedWire(profile) || !isPlanarWire(profile)) throw new Error('expected an outline');
    return profile;
  };
  const edgeOf = (corners: Pt[], side: number) =>
    line(getAtOrThrow(corners, side), getAtOrThrow(corners, (side + 1) % corners.length));

  it.each([
    ['three squares in an L', L_SHAPE, 96],
    ['four squares around a square', 'M0 0H4V4H0Z M4 4H8V8H4Z M4 8V12H0V8Z M0 8H-4V4H0Z', 128],
    ['four squares', 'M0 0H4V4H0Z M10 0H14V4H10Z M0 10H4V14H0Z M10 10H14V14H10Z', 128],
    ['a plate with two holes', 'M0 0H20V10H0Z M2 2V8H8V2Z M12 2V8H18V2Z', 256],
    ['three squares in a row', 'M0 0H4V4H0Z M10 0H14V4H10Z M20 0H24V4H20Z', 96],
    ['a last square at the first corner', 'M0 0H4V4H0Z M20 0H24V4H20Z M0 0H-4V-4H0Z', 96],
  ])('extrudes %s', (_name, path, volume) => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      using drawing = new Drawing(unwrap(importSVGPathD(path)));
      using solid = (drawing.sketchOnPlane('XY') as Sketch).extrude(2);
      expect(isValid(solid)).toBe(true);
      expect(volumeOf(solid)).toBeCloseTo(volume, 3);
    });
  });

  it.each(['XY', 'XZ', 'YZ'] as const)('takes the first loop as outline in %s', (plane) => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      // The areas cancel. A loop in the opposite direction is a hole, also next to the others.
      const path = 'M0 0H4V4H0Z M10 0V4H14V0Z M0 10H4V14H0Z M10 10V14H14V10Z';
      using drawing = new Drawing(unwrap(importSVGPathD(path)));
      using solid = (drawing.sketchOnPlane(plane) as Sketch).extrude(2);
      expect(volumeOf(solid)).toBeCloseTo(64, 3);
      const { xMax, yMax } = getBounds(solid);
      expect(plane === 'YZ' ? yMax : xMax).toBeCloseTo(4, 3);
    });
  });

  it('extrudes and revolves the face of a wire, and cuts the loops as holes', () => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      using scope = new DisposalScope();
      const profile = loops(scope);
      using flat = unwrap(face(profile));
      using part = unwrap(extrude(flat, 1));
      expect(volumeOf(part)).toBeCloseTo(48, 3);
      using turned = unwrap(revolve(profile, { axis: [0, 1, 0] }));
      expect(volumeOf(turned) / (704 * Math.PI)).toBeCloseTo(1, 2);
      using plate = unwrap(polygon(on([0, 0], [20, 0], [20, 20], [0, 20])));
      using withHoles = addHoles(plate, [profile]);
      using holed = unwrap(extrude(withHoles, 1));
      expect(volumeOf(holed)).toBeCloseTo(352, 3);
    });
  });
});

describe('an open profile on Manifold', () => {
  let scope: DisposalScope;
  beforeEach(() => {
    scope = new DisposalScope();
  });
  afterEach(() => {
    scope[Symbol.dispose]();
  });
  const own = <T extends Disposable>(result: Result<T>) => scope.track(unwrap(result));
  const edges = (z: number, points: [number, number][]) =>
    points.slice(1).map((to, i) => scope.track(line([...getAtOrThrow(points, i), z], [...to, z])));
  const at = (z: number, ...points: [number, number][]) => own(wire(edges(z, points)));
  const open = (z = 0) => at(z, [0, 0], [4, 0], [4, 2]);
  const closed = (z = 0) => at(z, [0, 0], [4, 0], [4, 2], [0, 0]);
  const path = () => own(wire([scope.track(line([0, 0, 0], [0, 0, 30]))]));
  const about = { axis: [0, 1, 0], at: [-2, 0, 0] } as const;

  it('gives an error for a sweep, a loft and a revolve', () => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      expect(unwrapErr(sweep(open(), path())).code).toBe('UNSUPPORTED_CAPABILITY');
      expect(unwrapErr(loft([open(), open(5)])).code).toBe('UNSUPPORTED_CAPABILITY');
      expect(isErr(revolve(open(), about))).toBe(true);
    });
  });

  it('revolves an open half section with its ends on the axis', () => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      const half = at(0, [0, 0], [4, 0], [4, 6], [0, 6]);
      const drum = own(revolve(half, { axis: [0, 1, 0] }));
      expect(unwrap(measureVolume(drum)) / (96 * Math.PI)).toBeCloseTo(1, 2);
      expect(isErr(revolve(half, { axis: [0, 1, 0], at: [0.001, 0, 0] }))).toBe(true);
    });
  });

  it('gives an error when an end at a gap is not on the axis', () => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      const around = { axis: [0, 1, 0] } as const;
      const low = edges(0, [
        [0, 0],
        [4, 0],
        [4, 2],
      ]);
      const high = edges(0, [
        [4, 4],
        [4, 6],
        [0, 6],
      ]);
      expect(isErr(revolve(own(wire([...low, ...high])), around))).toBe(true);
    });
  });

  it('gives the same solids for a closed profile as before', () => {
    if (!haveManifold) return;
    withKernel('manifold', () => {
      const volumeOf = (shape: Parameters<typeof measureVolume>[0]) => unwrap(measureVolume(shape));
      expect(volumeOf(own(sweep(closed(), path())))).toBeCloseTo(120, 3);
      expect(volumeOf(own(loft([closed(), closed(5)])))).toBeCloseTo(20, 3);
      expect(volumeOf(own(revolve(closed(), about)))).toBeCloseTo((2 * Math.PI * 56) / 3, 1);
    });
  });

  it('marks a missing operation as not supported', () => {
    if (!haveManifold) return;
    const call = () => getKernel('manifold').makeRectangle(1, 1);
    expect(call).toThrow('manifold: makeRectangle is not implemented');
    expect(isUnsupportedKernelOperationError(captured(call))).toBe(true);
  });
});

function captured(call: () => unknown): unknown {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
}
