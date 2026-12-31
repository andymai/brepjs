import { map, type Result } from '@/core/result.js';
import { svgPathOutlines } from '@/io/svgImportFns.js';
import { Drawing } from './drawing.js';

/**
 * Import each `<path>` element of an SVG string as a Drawing with its holes.
 *
 * The path fills its area by the rule `nonzero`, which is the default of SVG. A loop inside
 * another loop is a hole if it runs in the opposite direction. A path can also have more than
 * one part. The Y axis is flipped to match brepjs coordinates (Y up).
 *
 * @remarks A path that fills no area, such as one line, gives no Drawing. The function does not
 * read other attributes, such as `fill-rule`, `transform` or `stroke`.
 *
 * @param svgString - Complete SVG XML string.
 * @returns A `Result` wrapping an array of Drawings, or an error if a path cannot be parsed or if
 * no path fills an area.
 *
 * @example
 * ```ts
 * const [ring] = unwrap(importSVGDrawings('<path d="M0 0H10V10H0Z M2 2V8H8V2Z"/>'));
 * const solid = ring.sketchOnPlane('XY').extrude(2);
 * ```
 *
 * @see {@link importSVG} to get the curves of each path without the fill.
 */
export function importSVGDrawings(svgString: string): Result<Drawing[]> {
  return map(svgPathOutlines(svgString), (paths) => paths.map((path) => new Drawing(path)));
}
