import { beforeAll, describe, expect, it } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  box,
  draw,
  drawPointsInterpolation,
  FaceSketcher,
  getFaces,
  isValid,
  measureArea,
  measureVolume,
  unwrap,
} from '@/index.js';
import type { Drawing } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const plate = (gap: number) =>
  draw([0, 0]).hLineTo(10).vLineTo(5).hLineTo(0).lineTo([0, gap]).close();
const loop = (gap: number) =>
  draw([0, 0])
    .bezierCurveTo(
      [0, gap],
      [
        [8, -4],
        [8, 10],
        [-2, 7],
      ]
    )
    .close();
const wideLoop = (gap: number) =>
  draw([0, 0])
    .bezierCurveTo(
      [0, gap],
      [
        [10, -5],
        [10, 12],
        [-3, 8],
      ]
    )
    .close();
const slot = (gap: number) =>
  draw([0, 0])
    .hLine(10)
    .tangentArc(0, 4)
    .hLine(-10)
    .threePointsArcTo([0, gap], [-2, 2 + gap / 2])
    .close();
const interpolation = (gap: number) =>
  drawPointsInterpolation(
    [
      [0, 0],
      [5, -1],
      [10, 0],
      [10, 5],
      [5, 7],
      [0, 5],
      [0, gap],
    ],
    {},
    { closeShape: true }
  );

const volumeOf = (drawing: Drawing) => {
  const solid = drawing.sketchOnPlane().extrude(3);
  expect(isValid(solid)).toBe(true);
  return unwrap(measureVolume(solid));
};

const outlines: Array<[string, (gap: number) => Drawing]> = [
  ['a plate', plate],
  ['a plate, scaled', (gap) => plate(gap).scale(100)],
  ['a plate with round corners', (gap) => plate(gap).fillet(1)],
  ['a plate with chamfers', (gap) => plate(gap).chamfer(1)],
  ['the offset of a plate', (gap) => plate(gap).offset(1)],
  ['a loop', loop],
  ['a loop with a round corner', (gap) => loop(gap).fillet(0.5)],
  ['the offset of a loop', (gap) => wideLoop(gap).offset(0.5)],
  ['a slot', slot],
  ['a slot with round corners', (gap) => slot(gap).fillet(0.5)],
  ['the offset of a slot', (gap) => slot(gap).offset(-0.5)],
  ['an interpolation', interpolation],
  ['an interpolation with a round corner', (gap) => interpolation(gap).fillet(0.5)],
  ['the offset of an interpolation', (gap) => interpolation(gap).offset(0.5)],
];

describe('an outline with a small gap', () => {
  it.each(outlines)('%s has the volume of the outline without a gap', (_name, make) => {
    const volume = volumeOf(make(0));
    for (const gap of [5e-8, 7e-8, 3e-7, 5e-7, 9.9e-7]) {
      expect(volumeOf(make(gap)) / volume, `gap ${gap}`).toBeCloseTo(1, 5);
    }
  });

  it.skipIf(currentKernel === 'manifold')(
    'closes on a face, where a unit of the pen is the side of the face',
    () => {
      const areaOf = (gap: number) => {
        const [face] = getFaces(box(20, 20, 20));
        if (!face) throw new Error('expected a face');
        const sketch = new FaceSketcher(face, [0.2, 0.2])
          .lineTo([0.6, 0.2])
          .lineTo([0.6, 0.6])
          .lineTo([0.2, 0.2 + gap])
          .close();
        return unwrap(measureArea(sketch.face()));
      };
      for (const gap of [5e-9, 5e-8, 5e-7]) {
        expect(areaOf(gap) / areaOf(0), `gap ${gap}`).toBeCloseTo(1, 5);
      }
    }
  );
});
