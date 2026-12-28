import { beforeAll, describe, expect, it } from 'vitest';
import opentype from 'opentype.js';
import { skipIfDiverges } from './helpers/kernelDivergences.js';
import { initKernel } from './setup.js';
import { box, cut, isValid, loadFont, measureVolume, sketchText, textBlueprints } from '@/index.js';
import { unwrap } from '@/core/result.js';

const rect = (x0: number, y0: number, x1: number, y1: number) =>
  `M${x0} ${y0}L${x0} ${y1}L${x1} ${y1}L${x1} ${y0}Z`;
const hole = (x0: number, y0: number, x1: number, y1: number) => rect(x1, y0, x0, y1);
const ring = rect(0, 0, 6, 6) + hole(1, 1, 5, 5);

// Name, outlines, area and number of blueprints. The font size is 10 and startX is 0 if not given.
const letters: [string, string, number, number, number?, number?][] = [
  ['a bar across a hole', ring + rect(0.5, 2.5, 5.5, 3.5), 24, 1],
  ['a bar that shares a side with a hole', ring + rect(1, 2.5, 5.5, 3.5), 24, 1],
  ['a ring after its hole', hole(1, 1, 5, 5) + rect(0, 0, 6, 6) + rect(-0.5, 2.5, 6.5, 3.5), 25, 1],
  ['a hole in two outlines', hole(2, 2, 4, 4) + rect(0, 1, 6, 7) + rect(1, 0, 5, 8), 44, 1],
  ['a bar that closes a C', 'M0 0L0 6L6 6L6 5L1 5L1 1L6 1L6 0Z' + rect(4, -1, 5, 7), 22, 1],
  ['an outline that touches from inside', rect(0, 0, 6, 6) + 'M3 0L2 3L3 6L4 3Z', 36, 1],
  ['an outline that crosses itself', 'M0 0L0 4L4 4L4 -1L1 -1L1 1L5 1L5 0Z', 20, 1],
  ['opposite directions', rect(0, 0, 4, 4) + hole(2, 2, 6, 6), 24, 2],
  ['a crossing at two corners', rect(0, 0, 4, 8) + 'M4 2L2 4L4 6L6 4Z', 36, 1],
  ['corners on straight sides', 'M0 0L0 4L2 4L4 4L4 2L4 0Z' + rect(2, 2, 6, 6), 28, 1],
  ['a shared diagonal', 'M0 0L4 0L4 4ZM0 0L0 4L4 4Z' + hole(3, 1, 7, 1.5), 17.5, 1],
  ['a parabola', 'M0 0C2 4 4 4 6 0Z' + rect(2, 2, 4, 5), 18 - 16 / 9, 1],
  ['tangents', 'M0 3L0 6L6 6L6 0L3 0C1 0 0 1 0 3Z' + rect(0, 0, 7, 5), 41, 1],
  ['a line that goes back', 'M0 0L0 6L6.1 6L6 6L6 0Z', 36, 1],
  ['a line that goes back to its start', 'M0 0L4 0L4 4L5 4L4 4L0 4Z', 16, 1],
  ['a line that goes back at the end', 'M6 6L6 0L0 0L0 6L6.1 6Z', 36, 1],
  ['a tiny corner', rect(0, 0, 4, 4) + 'M-2 0.01L-2 2L2.01 2L2.01 -0.01Z', 20, 1, 0.2],
  ['a far position', rect(0, 0, 4, 4) + 'M-1 1L0.83 2.83L3 2.83L3 1Z', 16.5, 1, 10, 1e6],
];

function fontBytes(): ArrayBuffer {
  const toGlyph = (name: string, outlines: string) => {
    const path = new opentype.Path();
    for (const [, type, list = ''] of outlines.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = list.split(' ').map((n) => 100 * +n);
      if (type === 'M') path.moveTo(a, b);
      else if (type === 'L') path.lineTo(a, b);
      else if (type === 'C') path.curveTo(a, b, c, d, e, f);
      else path.close();
    }
    return new opentype.Glyph({ name, unicode: name.charCodeAt(0), advanceWidth: 500, path });
  };
  return new opentype.Font({
    familyName: 'Crossing',
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs: [
      new opentype.Glyph({ name: '.notdef', advanceWidth: 500, path: new opentype.Path() }),
      ...letters.map(([, outlines], i) => toGlyph(String.fromCharCode(65 + i), outlines)),
      toGlyph('a', rect(0, 0, 3, 6) + rect(3, 1, 6, 2)),
    ],
  }).toArrayBuffer();
}

const config = { fontSize: 10, fontFamily: 'crossing' };

function expectArea(text: string, area: number, fontSize = 10, startX = 0) {
  const scale = (fontSize / 10) ** 2;
  using letter = sketchText(text, { ...config, fontSize, startX }).extrude(1);
  expect(isValid(letter)).toBe(true);
  expect(unwrap(measureVolume(letter))).toBeCloseTo(area * scale, 6);
  using plate = box(6 * fontSize, 6 * fontSize, 1, { at: [startX, 0, 0.5] });
  using engraved = unwrap(cut(plate, letter));
  expect(isValid(engraved)).toBe(true);
  expect(unwrap(measureVolume(engraved))).toBeCloseTo((3600 - area) * scale, 6);
}

describe('text with outlines that cross', () => {
  beforeAll(async () => {
    await initKernel();
    unwrap(await loadFont(fontBytes(), 'crossing'));
  }, 30000);

  it.for(letters)('fills %s by the nonzero rule', ([name, , area, blueprints, ...place], ctx) => {
    skipIfDiverges(ctx, `textCrossingOutlines.${name}`);
    const text = String.fromCharCode(65 + letters.findIndex(([other]) => other === name));
    expect(textBlueprints(text, config).blueprints).toHaveLength(blueprints);
    expectArea(text, area, ...place);
  });

  it('joins two letters that cross, and keeps the hole of each', () => {
    // The second letter starts at 5, so it covers the right side of the first one.
    expectArea('AA', 2 * 24 - 6);
  });

  it('keeps outlines apart that only touch', () => {
    expect(textBlueprints('a', config).blueprints).toHaveLength(2);
  });
});
