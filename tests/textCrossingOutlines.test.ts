import { beforeAll, describe, expect, it } from 'vitest';
import opentype from 'opentype.js';
import { initKernel } from './setup.js';
import { box, cut, isValid, loadFont, measureVolume, sketchText, textBlueprints } from '@/index.js';
import { unwrap } from '@/core/result.js';

type Point = [number, number];
/** An outline of straight lines, or a curve to the third point with two control points. */
type Outline = (Point | [Point, Point, Point])[];

const rectangle = (x0: number, y0: number, x1: number, y1: number): Outline => [
  [x0, y0],
  [x0, y1],
  [x1, y1],
  [x1, y0],
];
const hole = (...corners: [number, number, number, number]) => rectangle(...corners).reverse();

// 100 font units are 1 unit of the drawing at the font size 10.
const glyphs: Record<string, { outlines: Outline[]; area: number; blueprints: number }> = {
  // The hole of each square is outside the other square.
  A: {
    outlines: [
      rectangle(0, 0, 600, 600),
      hole(100, 100, 200, 200),
      rectangle(400, 400, 1000, 1000),
      hole(800, 800, 900, 900),
    ],
    area: 66,
    blueprints: 1,
  },
  // Two outlines are around the hole and the island, so the font fills both.
  B: {
    outlines: [
      hole(200, 200, 400, 400),
      rectangle(0, 100, 600, 700),
      rectangle(100, 0, 500, 800),
      rectangle(250, 500, 350, 600),
    ],
    area: 44,
    blueprints: 1,
  },
  // The bar closes the open side of the other outline. That makes a new hole.
  C: {
    outlines: [
      [
        [0, 0],
        [0, 600],
        [600, 600],
        [600, 500],
        [100, 500],
        [100, 100],
        [600, 100],
        [600, 0],
      ],
      rectangle(400, -100, 500, 700),
    ],
    area: 16 + 8 - 2,
    blueprints: 1,
  },
  // The bar crosses only the hole.
  D: {
    outlines: [rectangle(0, 0, 600, 600), hole(100, 100, 500, 500), rectangle(50, 250, 550, 350)],
    area: 24,
    blueprints: 1,
  },
  // A rectangle crosses a parabola of the width 600 and the height 300.
  E: {
    outlines: [
      [
        [0, 0],
        [
          [200, 400],
          [400, 400],
          [600, 0],
        ],
      ],
      rectangle(200, 200, 400, 500),
    ],
    area: 12 + 6 - 16 / 9,
    blueprints: 1,
  },
  // The third line goes back over the second one.
  F: {
    outlines: [
      [
        [0, 0],
        [0, 600],
        [610, 600],
        [600, 600],
        [600, 0],
      ],
    ],
    area: 36,
    blueprints: 1,
  },
  // The rectangle fills the round corner, and its sides are tangent to the curve at both ends.
  G: {
    outlines: [
      [
        [0, 300],
        [0, 600],
        [600, 600],
        [600, 0],
        [300, 0],
        [
          [100, 0],
          [0, 100],
          [0, 300],
        ],
      ],
      rectangle(0, 0, 700, 500),
    ],
    area: 36 + 5,
    blueprints: 1,
  },
  // The outlines only touch, so they stay apart.
  H: {
    outlines: [rectangle(0, 0, 300, 600), rectangle(300, 100, 600, 200)],
    area: 21,
    blueprints: 2,
  },
};

function fontBytes(): ArrayBuffer {
  const toGlyph = (name: string, code: number, outlines: Outline[], advanceWidth: number) => {
    const path = new opentype.Path();
    for (const [start, ...rest] of outlines) {
      path.moveTo(...(start as Point));
      for (const to of rest) {
        if (to.length === 3) path.curveTo(...to[0], ...to[1], ...to[2]);
        else path.lineTo(...to);
      }
      path.close();
    }
    return new opentype.Glyph({ name, unicode: code, advanceWidth, path });
  };
  return new opentype.Font({
    familyName: 'Crossing',
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs: [
      toGlyph('.notdef', 0, [], 600),
      ...Object.entries(glyphs).map(([name, { outlines }]) =>
        toGlyph(name, name.charCodeAt(0), outlines, 500)
      ),
    ],
  }).toArrayBuffer();
}

const config = { fontSize: 10, fontFamily: 'crossing' };

beforeAll(async () => {
  await initKernel();
  unwrap(await loadFont(fontBytes(), 'crossing'));
}, 30000);

describe('text with outlines that cross', () => {
  it.each(Object.entries(glyphs))('fills %s by the nonzero rule', (text, { area, blueprints }) => {
    using letter = sketchText(text, config).extrude(1);
    expect(isValid(letter)).toBe(true);
    expect(unwrap(measureVolume(letter))).toBeCloseTo(area, 6);

    using plate = box(60, 60, 1, { at: [0, 0, 0.5] });
    using engraved = unwrap(cut(plate, letter));
    expect(isValid(engraved)).toBe(true);
    expect(unwrap(measureVolume(engraved))).toBeCloseTo(3600 - area, 6);
    expect(textBlueprints(text, config).blueprints).toHaveLength(blueprints);
  });

  it('joins two letters that cross, and keeps the hole of each', () => {
    // The second D starts at 500, so it covers the right side of the first one.
    using word = sketchText('DD', config).extrude(1);
    expect(isValid(word)).toBe(true);
    expect(unwrap(measureVolume(word))).toBeCloseTo(2 * 24 - 6, 6);
  });
});
