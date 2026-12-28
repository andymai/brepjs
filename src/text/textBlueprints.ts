import type { Point2D } from '@/2d/lib/index.js';
import { crossProduct2d, dotProduct2d, samePoint, subtract2d } from '@/2d/lib/index.js';
import type Blueprints from '@/2d/blueprints/blueprints.js';
import { bug } from '@/core/errors.js';
import { fillNonzero } from '@/2d/blueprints/fillNonzero.js';
import { groupByBoundingBoxOverlap, organiseBlueprints } from '@/2d/blueprints/lib.js';
import { BlueprintSketcher } from '@/2d/blueprints/blueprintSketcher.js';
import { getFont } from './fontRegistry.js';
import type { OpenTypePathCommand } from '@/kernel/occt/wasmTypes/externals.js';

type DrawCommand = Exclude<OpenTypePathCommand, { type: 'Z' }>;

/**
 * One outline without the points where a line goes back over the line before it. Such a line
 * encloses no area, but the wire would touch itself.
 */
function withoutSpikes(outline: OpenTypePathCommand[]): OpenTypePathCommand[] {
  // The outline as a ring: each command draws the curve that ends at its point.
  const ring = outline.filter((command): command is DrawCommand => command.type !== 'Z');
  const step = (from: DrawCommand, to: DrawCommand) => subtract2d([to.x, to.y], [from.x, from.y]);
  const [start, last] = [ring.shift(), ring.at(-1)];
  if (!start || !last) return [];
  if (!samePoint(step(last, start), [0, 0])) ring.push({ ...start, type: 'L' });
  const isTip = (tip: DrawCommand, i: number) => {
    const [before, after] = [ring.at(i - 1), ring[(i + 1) % ring.length]];
    if (tip.type !== 'L' || !before || !after) return false;
    const [line, back] = [step(before, tip), step(tip, after)];
    if (samePoint(line, [0, 0])) return true;
    const turn = dotProduct2d(line, back);
    return after.type === 'L' && Math.abs(crossProduct2d(line, back)) < -1e-8 * turn;
  };
  for (let i = ring.findIndex(isTip); i >= 0; i = ring.findIndex(isTip)) ring.splice(i, 1);
  const end = ring.at(-1);
  return end ? [{ ...end, type: 'M' }, ...ring, { type: 'Z' }] : [];
}

const sketchFontCommands = function* (commands: OpenTypePathCommand[]) {
  let sk: BlueprintSketcher | null = null;
  let lastPoint: Point2D | null = null;

  for (const command of commands) {
    if (command.type === 'Z') {
      if (sk) yield sk.close();
      sk = null;
      continue;
    }

    const p: Point2D = [-command.x, command.y];

    if (command.type === 'M') {
      if (sk) {
        yield sk.done();
      }
      sk = new BlueprintSketcher();
      sk.movePointerTo(p);
      lastPoint = p;
      continue;
    }

    if (lastPoint && Math.abs(p[0] - lastPoint[0]) < 1e-9 && Math.abs(p[1] - lastPoint[1]) < 1e-9)
      continue;

    if (command.type === 'L') {
      sk?.lineTo(p);
    }

    if (command.type === 'C') {
      sk?.cubicBezierCurveTo(p, [-command.x1, command.y1], [-command.x2, command.y2]);
    }

    if (command.type === 'Q') {
      sk?.quadraticBezierCurveTo(p, [-command.x1, command.y1]);
    }

    lastPoint = p;
  }
};

/**
 * Convert a text string into 2D Blueprints using a loaded font.
 *
 * Each glyph outline is traced as a series of line/bezier curves, then
 * organised into a {@link Blueprints} collection (outer contours + holes).
 * Outlines that cross themselves or each other become new outlines by the nonzero rule of fonts.
 *
 * @param text - The string to render.
 * @returns A Blueprints instance representing the text outlines.
 *
 * @remarks Requires a font to be loaded via {@link loadFont} before use.
 */
export function textBlueprints(
  text: string,
  { startX = 0, startY = 0, fontSize = 16, fontFamily = 'default' } = {}
): Blueprints {
  let font = getFont(fontFamily);
  if (!font) font = getFont();
  if (!font) {
    bug('text', 'No fonts loaded. Call loadFont() before using text functions.');
  }
  // Glyph x is negated while tracing and the final point mirror negates both
  // axes, so x passes through unchanged and only y needs flipping here.
  const writtenText = font.getPath(text, startX, -startY, fontSize);
  const starts = writtenText.commands.flatMap(({ type }, i) => (type === 'M' ? [i] : []));
  const commands = starts.flatMap((start, i) =>
    withoutSpikes(writtenText.commands.slice(start, starts[i + 1]))
  );
  const outlines = groupByBoundingBoxOverlap(Array.from(sketchFontCommands(commands)));
  return organiseBlueprints(outlines.flatMap(fillNonzero)).mirror([0, 0]);
}
