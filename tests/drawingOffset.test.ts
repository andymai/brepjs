import { beforeAll, describe, expect, it } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import { withLiveCurves } from './helpers/curveHandles.js';
import {
  draw,
  drawEllipse,
  drawPointsInterpolation,
  drawRectangle,
  isValid,
  measureVolume,
  unwrap,
} from '@/index.js';
import type { Drawing, Point2D } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const loop = (points: Point2D[], gap = 0) =>
  drawPointsInterpolation([[0, 0], ...points, [0, gap]], {}, { closeShape: true });

const plate = (gap?: number) =>
  loop(
    [
      [5, -1],
      [10, 0],
      [10, 5],
      [5, 7],
      [0, 5],
    ],
    gap
  );
const wavy = (gap?: number) =>
  loop(
    [
      [4, 1],
      [8, 0],
      [8, 4],
      [4, 5],
      [0, 4],
    ],
    gap
  );
const fin = () =>
  loop([
    [10, -3],
    [14, 5],
    [6, 9],
    [-2, 6],
  ]);
const drop = () =>
  draw([0, 0])
    .bezierCurveTo(
      [0, 0],
      [
        [10, -5],
        [10, 12],
        [-3, 8],
      ]
    )
    .close();
const ellipse = () => drawEllipse(10, 5);

const areaOf = (drawing: Drawing) => {
  const solid = drawing.sketchOnPlane().extrude(1);
  expect(isValid(solid)).toBe(true);
  return unwrap(measureVolume(solid));
};

// The other kernels fit the curve less exactly, and Manifold has a polygon in place of it.
const TOLERANCE = { manifold: 0.05, occt: 0.01, brepkit: 0.001 }[currentKernel] ?? 1e-4;

describe('offset() of an outline with a tight curve or a corner', () => {
  // The areas are from the offset of a polygon with 1,000 points for each curve.
  it.each<[string, () => Drawing, number, number]>([
    ['a loop with equal ends', plate, 0.5, 93.8736],
    ['a loop with equal ends, to the inside', plate, -1, 47.9325],
    ['a loop with a gap of 3e-7', () => plate(3e-7), 2, 153.9903],
    ['a wavy loop', wavy, 0.5, 49.8626],
    ['a wavy loop, with cusps', wavy, 2, 100.8879],
    ['a wavy loop with a gap, with cusps', () => wavy(3e-7), 2, 100.8879],
    ['a wavy loop, to the inside', wavy, -1, 13.8391],
    ['a loop with an inner corner', fin, 0.5, 193.0668],
    ['a loop with an inner corner, to the inside', fin, -1, 124.72],
    ['a Bezier loop, to the inside', drop, -1, 20.6749],
    ['an ellipse', ellipse, 1, 208.6632],
    ['an ellipse, with cusps', ellipse, -4, 14.3698],
  ])('%s', (_name, make, distance, area) => {
    const measured = areaOf(make().offset(distance));
    expect(Math.abs(measured - area) / area).toBeLessThan(TOLERANCE);
  });

  it.each<[string, () => Drawing, number]>([
    ['with cusps', wavy, 2],
    ['that is empty', ellipse, -30],
    ['with parts that go away', drop, -1],
    ['with joins at the corners', () => drawRectangle(10, 5), 1],
  ])('frees each curve that is not in an offset %s', (_name, make, distance) => {
    const outline = make();
    const { result, live } = withLiveCurves(() => outline.offset(distance));
    expect(live).toBe(result.toSVGPaths().length ? result.blueprint.curves.length : 0);
  });

  it.each([-7, -30])('gives nothing when an ellipse of 20 x 10 is too small for %s', (distance) => {
    expect(ellipse().offset(distance).toSVGPaths()).toEqual([]);
  });
});
