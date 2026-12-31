import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from './setup.js';
import { cornerFinder, draw, drawRectangle, isValid, measureVolume, unwrap } from '@/index.js';
import type { Drawing } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const volumeOf = (drawing: Drawing): number => {
  const solid = drawing.sketchOnPlane().extrude(3);
  expect(isValid(solid)).toBe(true);
  return unwrap(measureVolume(solid));
};

/** A plate of 10 x 5 that starts in a corner and ends at `gap` from it. */
const plate = (gap: number) =>
  draw([0, 0]).hLineTo(10).vLineTo(5).hLineTo(0).lineTo([0, gap]).close();
const FOUR_ROUND = 3 * (50 - (4 - Math.PI));

describe('a corner that uses a whole side', () => {
  const lost = 4 - Math.PI;

  it.each([5, 7.3, 0.1 + 0.2, 12.7])('fillet() makes a half circle on a side of %f', (width) => {
    const radius = width / 2;
    for (const angle of [0, 17, 90, 201]) {
      const outline = drawRectangle(20, width).rotate(angle).translate(3, -8).fillet(radius);
      expect(volumeOf(outline) / 3 / (20 * width - lost * radius ** 2), `${angle}`).toBeCloseTo(
        1,
        6
      );
      expect(outline.blueprint.curves).toHaveLength(6);
    }
  });

  it('fillet() makes a circle from a square', () => {
    const circle = drawRectangle(5, 5).fillet(2.5);
    expect(volumeOf(circle)).toBeCloseTo(3 * Math.PI * 2.5 ** 2, 4);
    expect(circle.blueprint.curves).toHaveLength(4);
  });

  it('chamfer() makes a point on each end of a plate', () => {
    expect(volumeOf(drawRectangle(10, 5).chamfer(2.5))).toBeCloseTo(3 * 37.5, 6);
  });

  it('fillet() of one corner makes a quarter of a circle from a square', () => {
    const corner = cornerFinder().inBox([4, 4], [6, 6]);
    const quarter = drawRectangle(10, 10).fillet(10, () => corner);
    expect(volumeOf(quarter)).toBeCloseTo((3 * Math.PI * 10 ** 2) / 4, 4);
  });

  it.each([
    [10, 10],
    [5, 10],
    [10, 5],
  ])('fillet() changes nothing when two corners of %f x %f need the same side', (x, y) => {
    const plain = drawRectangle(x, y);
    expect(volumeOf(plain.fillet(Math.min(x, y)))).toBeCloseTo(3 * x * y, 6);
    expect(volumeOf(plain.chamfer(Math.min(x, y)))).toBeCloseTo(3 * x * y, 6);
  });

  it('the pen makes the same half circle', () => {
    const outline = draw([0, 0])
      .hLine(10)
      .customCorner(2.5)
      .vLine(5)
      .customCorner(2.5)
      .hLine(-10)
      .customCorner(2.5)
      .closeWithCustomCorner(2.5);
    expect(volumeOf(outline)).toBeCloseTo(3 * (50 - lost * 2.5 ** 2), 4);
  });
});

describe('a corner next to a short piece of a straight side', () => {
  it.each([1.1e-6, 1e-3, 0.5, 0.9, 1, 1.1, 4])(
    'fillet() rounds the four corners with a closing line of %f',
    (gap) => {
      expect(volumeOf(plate(gap).fillet(1))).toBeCloseTo(FOUR_ROUND, 4);
    }
  );

  it('chamfer() cuts the four corners', () => {
    const cut = volumeOf(plate(0).chamfer(1));
    expect(volumeOf(plate(0.5).chamfer(1))).toBeCloseTo(cut, 6);
  });

  it('rounds a corner when the outline starts in the side next to it', () => {
    const outline = draw([0.5, 0]).hLineTo(10).vLineTo(5).hLineTo(0).vLineTo(0).close();
    expect(volumeOf(outline.fillet(1))).toBeCloseTo(FOUR_ROUND, 4);
  });

  it('keeps the lines of a side when each corner has room', () => {
    const outline = draw([0, 0]).hLineTo(5).hLineTo(10).vLineTo(5).hLineTo(0).close();
    const sides = (drawing: Drawing) => drawing.blueprint.curves.length;
    expect(sides(outline)).toBe(5);
    expect(sides(outline.fillet(1))).toBe(9);
  });

  it('changes only the corners of the filter', () => {
    const start = cornerFinder().inBox([-1, -1], [1, 1]);
    const one = volumeOf(
      drawRectangle(10, 5)
        .translate(5, 2.5)
        .fillet(1, () => start)
    );
    expect(one).toBeCloseTo(3 * (50 - (4 - Math.PI) / 4), 4);
    expect(volumeOf(plate(0.5).fillet(1, () => start))).toBeCloseTo(one, 4);
  });
});
