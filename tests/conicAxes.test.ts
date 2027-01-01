/**
 * An arc, a circle, an ellipse and a helix take only a normal. Each kernel must start the angles
 * at the same point, or the same call puts the curve in another place.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initKernel } from './setup.js';
import {
  castShape,
  circle,
  curveEndPoint,
  curveIsClosed,
  curveStartPoint,
  ellipse,
  ellipseArc,
  getBounds,
  getKernel,
  helix,
  importDXF,
  unwrap,
  unwrapErr,
} from '@/index.js';
import type { Edge } from '@/core/shapeTypes.js';
import type { BrepkitKernel } from '@/kernel/brepkit/brepkitWasmTypes.js';
import * as brepkit from '@/kernel/brepkit/constructionOps.js';
import type { Vec3 } from '@/core/types.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const CENTER: Vec3 = [1, 2, 3];
const D = 5 * Math.SQRT1_2;

/** The normal, and the points at 0 and at 90 degrees of a circle with the radius 5 at [0, 0, 0]. */
const AXES: [normal: Vec3, start: Vec3, quarter: Vec3][] = [
  [
    [0, 0, 1],
    [5, 0, 0],
    [0, 5, 0],
  ],
  [
    [0, 0, 7],
    [5, 0, 0],
    [0, 5, 0],
  ],
  [
    [0, 0, -1],
    [-5, 0, 0],
    [0, 5, 0],
  ],
  [
    [1, 0, 0],
    [0, 0, 5],
    [0, -5, 0],
  ],
  [
    [-1, 0, 0],
    [0, 0, -5],
    [0, -5, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 5],
    [5, 0, 0],
  ],
  [
    [0, -1, 0],
    [0, 0, -5],
    [5, 0, 0],
  ],
  [
    [1, 0, 1],
    [D, 0, -D],
    [0, 5, 0],
  ],
  [
    [1, 1, 0],
    [D, -D, 0],
    [0, 0, -5],
  ],
];

function expectPoint(actual: Vec3, fromCenter: Vec3, scale = 1): void {
  actual.forEach((value, i) => {
    expect(value).toBeCloseTo((CENTER[i] ?? 0) + (fromCenter[i] ?? 0) * scale, 5);
  });
}

describe.each(AXES)('a curve with the normal %j', (axis, start, quarter) => {
  it('an arc starts at the angle 0', () => {
    using arc = castShape(
      getKernel().makeCircleArc([...CENTER], [...axis], 5, 0, Math.PI / 2)
    ) as Edge;
    expectPoint(curveStartPoint(arc), start);
    expectPoint(curveEndPoint(arc), quarter);
  });

  it('a full circle and a full ellipse start there too', () => {
    using round = circle(5, { at: CENTER, axis });
    expectPoint(curveStartPoint(round), start);
    using oval = unwrap(ellipse(5, 3, { at: CENTER, axis }));
    expectPoint(curveStartPoint(oval), start);
  });

  it('a helix starts there too', () => {
    using spiral = helix(4, 8, 5, { at: CENTER, axis });
    expectPoint(curveStartPoint(spiral), start);
  });

  it('an arc of an ellipse has its long axis there', () => {
    using arc = unwrap(ellipseArc(5, 3, 0, 90, { at: CENTER, axis }));
    expectPoint(curveStartPoint(arc), start);
    expectPoint(curveEndPoint(arc), quarter, 3 / 5);
  });
});

it.each([
  ['ellipse()', () => ellipse(5, 3, { xDir: [3, 4, 2] })],
  ['ellipseArc()', () => ellipseArc(5, 3, 0, 90, { xDir: [3, 4, 2] })],
])('%s stays in its plane for an xDir that is not in the plane', (_name, make) => {
  using oval = unwrap(make());
  [3, 4, 0].forEach((value, i) => {
    expect(curveStartPoint(oval)[i]).toBeCloseTo(value, 5);
  });
});

it.each([
  ['an xDir parallel to the axis', { xDir: [0, 0, 1] as Vec3 }],
  ['an axis of 0', { axis: [0, 0, 0] as Vec3 }],
])('an ellipse with %s gives an error', (_name, options) => {
  for (const result of [ellipse(5, 3, options), ellipseArc(5, 3, 0, 90, options)]) {
    expect(unwrapErr(result).code).toBe('ELLIPSE_FAILED');
  }
});

it('brepkit-wasm 2.88 has no start direction, and it still builds a circle and an ellipse', () => {
  const makeCircleEdge = vi.fn(() => 1);
  const makeEllipseEdge = vi.fn(() => 2);
  const old = { makeCircleEdge, makeEllipseEdge } as unknown as BrepkitKernel;
  brepkit.makeCircleEdge(old, [1, 2, 3], [0, 0, 7], 5);
  expect(makeCircleEdge).toHaveBeenCalledWith(1, 2, 3, 0, 0, 1, 5);
  brepkit.makeEllipseEdge(old, [1, 2, 3], [0, 0, 7], 5, 3);
  expect(makeEllipseEdge).toHaveBeenCalledWith(1, 2, 3, 0, 0, 1, 5, 3);
});

it('importDXF() puts an ARC between the lines that touch it', async () => {
  const dxf = [
    ...['0', 'SECTION', '2', 'ENTITIES'],
    ...['0', 'ARC', '8', '0', '10', '0', '20', '0', '40', '5', '50', '0', '51', '90'],
    ...['0', 'LINE', '8', '0', '10', '0', '20', '5', '11', '0', '21', '0'],
    ...['0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '5', '21', '0'],
    ...['0', 'ENDSEC', '0', 'EOF'],
  ].join('\n');
  const [wire, ...others] = unwrap(await importDXF(new Blob([dxf])));
  expect(others).toHaveLength(0);
  if (!wire) throw new Error('no wire');
  using _wire = wire;
  const { xMin, xMax, yMin, yMax } = getBounds(wire);
  [xMin, xMax, yMin, yMax].forEach((value, i) => {
    expect(value).toBeCloseTo([0, 5, 0, 5][i] ?? 0, 3);
  });
  expect(curveIsClosed(wire)).toBe(true);
});
