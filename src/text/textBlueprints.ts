import { outlinesCross, type default as Blueprint } from '@/2d/blueprints/blueprint.js';
import type Blueprints from '@/2d/blueprints/blueprints.js';
import { crossProduct2d, samePoint, subtract2d, type Point2D } from '@/2d/lib/index.js';
import { bug } from '@/core/errors.js';
import { fillNonzero } from '@/2d/blueprints/fillNonzero.js';
import { organiseBlueprints } from '@/2d/blueprints/lib.js';
import { BlueprintSketcher } from '@/2d/blueprints/blueprintSketcher.js';
import { getFont } from './fontRegistry.js';
import type { OpenTypePathCommand } from '@/kernel/occt/wasmTypes/externals.js';

const sketchFontCommands = function* (commands: OpenTypePathCommand[]) {
  let sk: BlueprintSketcher | null = null;
  let lastPoint: Point2D | null = null;

  for (const [i, command] of commands.entries()) {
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
      // A line that goes back over the last one encloses no area, but the wire would cross itself.
      const next = commands[i + 1];
      if (lastPoint && next?.type === 'L') {
        const end: Point2D = [-next.x, next.y];
        const back = subtract2d(end, p);
        const line = subtract2d(p, lastPoint);
        const dot = line[0] * back[0] + line[1] * back[1];
        const reverses = Math.abs(crossProduct2d(line, back)) < -1e-8 * dot;
        if (reverses && !samePoint(end, lastPoint)) continue;
      }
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

/** Join the outlines that cross. Each other outline comes back unchanged, at the same position. */
function joinCrossingOutlines(outlines: Blueprint[]): Blueprint[] {
  const joined = new Map<Blueprint, Blueprint[]>();
  const left = new Set(outlines);
  for (const outline of left) {
    let crossed = false;
    const cluster = [outline];
    left.delete(outline);
    for (const member of cluster) {
      for (const other of left) {
        if (member.boundingBox.isOut(other.boundingBox)) continue;
        crossed ||= cluster.some((known) => outlinesCross(known, other));
        cluster.push(other);
        left.delete(other);
      }
    }
    if (!crossed) continue;
    for (const member of cluster) joined.set(member, []);
    joined.set(outline, fillNonzero(cluster));
  }
  return outlines.flatMap((outline) => joined.get(outline) ?? [outline]);
}

/**
 * Convert a text string into 2D Blueprints using a loaded font.
 *
 * Each glyph outline is traced as a series of line/bezier curves, then
 * organised into a {@link Blueprints} collection (outer contours + holes).
 * Outlines that cross, in one letter or in two, are joined by the nonzero rule
 * that fonts use.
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
  const blueprints = Array.from(sketchFontCommands(writtenText.commands));
  return organiseBlueprints(joinCrossingOutlines(blueprints)).mirror([0, 0]);
}
