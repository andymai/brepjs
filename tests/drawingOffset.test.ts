import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import { withLiveCurves } from './helpers/curveHandles.js';
import {
  draw,
  drawEllipse,
  drawPointsInterpolation,
  drawRectangle,
  drawText,
  isValid,
  loadFont,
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
const ring = (...points: [Point2D, ...Point2D[]]) =>
  drawPointsInterpolation([...points, points[0]], {}, { closeShape: true });
const smallCorner = () => ring([7, 0], [0, 8], [-8, 0], [0, -6]);
const oneCurve = () =>
  ring([9.4, 0], [5.8, 7.2], [-1.9, 8.3], [-8.2, 3.9], [-8.8, -4.3], [-1.7, -7.3], [5.7, -7.1]);
const almostSmooth = () => ring([7.9, 0], [0, 7.9], [-8, 0], [0, -9.4]);
const almostSmoothOut = () => ring([7.8, 0], [0, 9.3], [-7.8, 0], [0, -9.1]);

/** A plate of 12 x 10 with a pocket of 8 x 5. The mouth of the pocket has a width of 1. */
const pocket = () =>
  draw([0, 0])
    .hLine(12)
    .vLine(10)
    .hLine(-5.5)
    .vLine(-2)
    .hLine(3.5)
    .vLine(-5)
    .hLine(-8)
    .vLine(5)
    .hLine(3.5)
    .vLine(2)
    .hLine(-5.5)
    .close();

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
    ['a pocket that becomes a hole', pocket, 0.6, 121.5319],
    ['a loop with a corner of 1.5 degrees', smallCorner, 0.5, 191.7683],
    ['a loop with a corner of 3 degrees, in one curve', oneCurve, 0.5, 281.2955],
    ['a loop with a corner of 0.07 degrees', almostSmooth, 0.05, 223.2736],
    ['a loop with a corner of 0.003 degrees, to the inside', almostSmoothOut, -0.5, 203.2071],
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

  it.each([
    ['s', 0.2, 51.583],
    ['s', 0.5, 66.2075],
    ['y', 0.2, 57.6567],
  ])('gives a valid solid for the letter %s and %f', async (letter, distance, area) => {
    const file = '../packages/brepjs-cad/assets/fonts/Inter-Bold.ttf';
    const font = await readFile(new URL(file, import.meta.url));
    unwrap(await loadFont(Uint8Array.from(font).buffer, 'Inter'));
    const text = drawText(letter, { fontFamily: 'Inter', fontSize: 16 });
    const measured = areaOf(text.offset(distance));
    expect(Math.abs(measured - area) / area).toBeLessThan(TOLERANCE);
  });

  it.each([-7, -30])('gives nothing when an ellipse of 20 x 10 is too small for %s', (distance) => {
    expect(ellipse().offset(distance).toSVGPaths()).toEqual([]);
  });
});
