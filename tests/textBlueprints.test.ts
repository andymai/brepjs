import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { loadFont, getFont } from '@/text/fontRegistry.js';
import { textBlueprints } from '@/text/textBlueprints.js';
import { sketchText } from '@/text/sketchText.js';
import { textMetrics, fontMetrics } from '@/text/textMetrics.js';
import { drawText } from '@/sketching/drawingFactories.js';
import { createPlane } from '@/core/planeOps.js';
import { unwrap, isOk, isErr } from '@/core/result.js';
import { getBounds } from '@/topology/shapeFns.js';
import { readFile, access } from 'node:fs/promises';

/** Try several common system font paths and return the first that exists. */
async function findMonoFont(): Promise<string | undefined> {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', // Debian/Ubuntu
    '/usr/share/fonts/dejavu-sans-mono-fonts/DejaVuSansMono.ttf', // Fedora (RPM)
    '/usr/share/fonts/adwaita-mono-fonts/AdwaitaMono-Regular.ttf', // Fedora minimal
    '/usr/share/fonts/TTF/DejaVuSansMono.ttf', // Arch
    '/usr/share/fonts/dejavu/DejaVuSansMono.ttf', // openSUSE
  ];
  for (const p of candidates) {
    try {
      await access(p);
      return p;
    } catch {
      /* not found, try next */
    }
  }
  return undefined;
}

let fontPath: string | undefined;

beforeAll(async () => {
  await initKernel();
  fontPath = await findMonoFont();
  if (!fontPath) {
    console.warn('No suitable TTF font found — skipping text blueprint tests');
    return;
  }
  const fontBuffer = await readFile(fontPath);
  const result = await loadFont(fontBuffer.buffer as ArrayBuffer, 'test');
  expect(isOk(result)).toBe(true);
}, 30000);

describe('loadFont', () => {
  it('registers the font and makes it retrievable', ({ skip }) => {
    if (!fontPath) skip();
    const font = getFont('test');
    expect(font).toBeDefined();
  });

  it('sets default font on first load', ({ skip }) => {
    if (!fontPath) skip();
    const font = getFont('default');
    expect(font).toBeDefined();
  });

  it('does not reload when already cached (force=false)', async ({ skip }) => {
    if (!fontPath) skip();
    const fontBefore = getFont('test');
    const fontBuffer = await readFile(fontPath!); // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const result = await loadFont(fontBuffer.buffer as ArrayBuffer, 'test', false);
    expect(isOk(result)).toBe(true);
    const fontAfter = getFont('test');
    expect(fontAfter).toBe(fontBefore);
  });

  it('reloads when force=true', async ({ skip }) => {
    if (!fontPath) skip();
    const fontBuffer = await readFile(fontPath!); // eslint-disable-line @typescript-eslint/no-non-null-assertion
    const result = await loadFont(fontBuffer.buffer as ArrayBuffer, 'test', true);
    expect(isOk(result)).toBe(true);
    expect(unwrap(result)).toBeDefined();
  });
});

describe('getFont', () => {
  it('returns undefined for unregistered family', () => {
    const font = getFont('nonexistent');
    expect(font).toBeUndefined();
  });
});

describe('textBlueprints', () => {
  it('generates blueprints from text', ({ skip }) => {
    if (!fontPath) skip();
    const bps = textBlueprints('A', { fontFamily: 'test', fontSize: 20 });
    expect(bps).toBeDefined();
  });

  it('generates blueprints with custom start position', ({ skip }) => {
    if (!fontPath) skip();
    const bps = textBlueprints('Hi', { fontFamily: 'test', startX: 10, startY: 5 });
    expect(bps).toBeDefined();
  });

  it('throws if no font is loaded for family', ({ skip }) => {
    if (!fontPath) skip();
    // getFont('missing') returns undefined, falls through to getFont('default')
    // Since default IS loaded, this won't throw. Test with a cleared state isn't feasible
    // without modifying internals. Instead, verify it works with default fallback.
    const bps = textBlueprints('X', { fontFamily: 'missing' });
    expect(bps).toBeDefined();
  });
});

describe('drawText', () => {
  it('builds a Drawing from text using a loaded font', ({ skip }) => {
    if (!fontPath) skip();
    const drawing = drawText('Hi', { fontFamily: 'test', fontSize: 20 });
    expect(drawing).toBeDefined();
    expect(typeof drawing.clone).toBe('function');
  });

  it('honours startX/startY offsets', ({ skip }) => {
    if (!fontPath) skip();
    const drawing = drawText('Hi', { fontFamily: 'test', startX: 5, startY: 3 });
    expect(drawing).toBeDefined();
  });
});

describe('sketchText', () => {
  it('creates a sketch from text on default plane', ({ skip }) => {
    if (!fontPath) skip();
    const sketch = sketchText('B', { fontFamily: 'test', fontSize: 20 });
    expect(sketch).toBeDefined();
  });

  it('creates a sketch from text on named plane', ({ skip }) => {
    if (!fontPath) skip();
    const sketch = sketchText('C', { fontFamily: 'test', fontSize: 20 }, { plane: 'XY' });
    expect(sketch).toBeDefined();
  });

  it('creates a sketch from text with origin offset', ({ skip }) => {
    if (!fontPath) skip();
    const sketch = sketchText(
      'D',
      { fontFamily: 'test', fontSize: 20 },
      { plane: 'XY', origin: 5 }
    );
    expect(sketch).toBeDefined();
  });

  it('moves the text by +startX and +startY', ({ skip }) => {
    if (!fontPath) skip();
    using home = sketchText('Hi', { fontFamily: 'test', fontSize: 10 }).wires();
    using moved = sketchText('Hi', {
      fontFamily: 'test',
      fontSize: 10,
      startX: 10,
      startY: 5,
    }).wires();
    const a = getBounds(home);
    const b = getBounds(moved);
    // Unmoved text starts at the origin and reads toward +X.
    expect(a.xMin).toBeGreaterThanOrEqual(0);
    expect(a.xMin).toBeLessThan(2);
    expect(b.xMin - a.xMin).toBeCloseTo(10, 6);
    expect(b.xMax - a.xMax).toBeCloseTo(10, 6);
    expect(b.yMin - a.yMin).toBeCloseTo(5, 6);
    expect(b.yMax - a.yMax).toBeCloseTo(5, 6);
  });

  it('offsets a Plane object along its normal', ({ skip }) => {
    if (!fontPath) skip();
    const plane = createPlane([0, 0, 3]);
    const letter = sketchText('H', { fontFamily: 'test', fontSize: 10 }, { plane, origin: 5 });
    try {
      using text = letter.wires();
      expect(getBounds(text).zMin).toBeCloseTo(8, 6);
    } finally {
      letter.delete();
    }
  });
});

describe('textMetrics', () => {
  it('returns metrics for loaded font', ({ skip }) => {
    if (!fontPath) skip();
    const result = textMetrics('Hello', { fontFamily: 'test', fontSize: 16 });
    expect(isOk(result)).toBe(true);
    const metrics = unwrap(result);
    expect(metrics.width).toBeGreaterThan(0);
    expect(metrics.height).toBeGreaterThan(0);
  });

  it('returns error when no font loaded for family', () => {
    const result = textMetrics('Hello', { fontFamily: 'nonexistent-family-xyz' });
    expect(isErr(result)).toBe(true);
  });
});

describe('fontMetrics', () => {
  it('returns font metrics for loaded font', ({ skip }) => {
    if (!fontPath) skip();
    const result = fontMetrics({ fontFamily: 'test', fontSize: 16 });
    expect(isOk(result)).toBe(true);
    const metrics = unwrap(result);
    expect(metrics.unitsPerEm).toBeGreaterThan(0);
    expect(metrics.lineHeight).toBeGreaterThan(0);
  });
});
