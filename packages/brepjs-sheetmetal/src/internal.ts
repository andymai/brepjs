import {
  type Result,
  type Solid,
  type Vec3,
  clone,
  err,
  getSolids,
  isSolid,
  isValid,
  ok,
  validationError,
} from 'brepjs';
import type { FlatPattern, FlatSide } from './types.js';

/**
 * Owns the shapes that a function makes. At the end of the scope it frees each of them,
 * the newest first, except those that {@link release} gave to the caller. It does so on
 * an error return also.
 * Do not register a shape that came in as an argument: that one belongs to the caller.
 */
export class BuildScope implements Disposable {
  private readonly shapes = new Set<Disposable>();

  register<T extends Disposable>(shape: T): T {
    this.shapes.add(shape);
    return shape;
  }

  release<T extends Disposable>(shape: T): T {
    this.shapes.delete(shape);
    return shape;
  }

  [Symbol.dispose](): void {
    for (const shape of [...this.shapes].reverse()) shape[Symbol.dispose]();
    this.shapes.clear();
  }
}

/**
 * OCCT boolean fuse returns a compound wrapping the unioned solid. Extract the
 * single solid so a part's cached shape is a true `Solid` (clean STEP/GLB
 * export); fall back to the compound if the union produced multiple bodies.
 *
 * Register `shape` in `scope` before the call. A shape that needs no change comes back
 * as it is, and this function registers only the copy that it makes. The solid inside a
 * compound belongs to the compound and goes away with it, so that result is a copy.
 */
export function normalizeSolid(shape: Solid, scope: BuildScope): Result<Solid> {
  if (isSolid(shape)) return ok(shape);
  const solids = getSolids(shape);
  const only = solids.length === 1 ? solids[0] : undefined;
  if (only === undefined) return ok(shape);
  const copy = clone(only);
  if (copy.ok) scope.register(copy.value);
  return copy;
}

/** {@link normalizeSolid} that fails with `code` when the shape is not one valid body. */
export function oneValidBody(
  shape: Solid,
  scope: BuildScope,
  code: string,
  message: string
): Result<Solid> {
  const solid = normalizeSolid(shape, scope);
  if (!solid.ok) return solid;
  if (!isValid(solid.value) || getSolids(solid.value).length > 1) {
    return err(validationError(code, message));
  }
  return solid;
}

/** Each kernel shape that a flat pattern holds. */
export function patternShapes(pattern: FlatPattern): Disposable[] {
  return [
    pattern.outline,
    ...pattern.bendLines.map((bend) => bend.line),
    ...pattern.holes,
    ...pattern.formCuts,
    ...pattern.formMarkers,
    ...pattern.formHinges,
    ...pattern.loftedDevelopments,
  ];
}

export function disposePattern(pattern: FlatPattern): void {
  for (const shape of patternShapes(pattern)) shape[Symbol.dispose]();
}

/**
 * Fallback develop side for a hand-built flange whose `baseEdge.side` is omitted:
 * derive it from the recorded bend axis. An axis along +Y (|axisDir.y|>0.5) is an
 * east flange that develops in +X (`xmax`); an axis along +X is a north flange
 * developing in +Y (`ymax`). This preserves the original axis-only unfold
 * heuristic for external fixtures predating the explicit `side` field; parts from
 * {@link authorPart} always set `side`, so this only kicks in for the legacy path.
 */
export function sideFromAxisDir(axisDir: Vec3): FlatSide | undefined {
  if (Math.abs(axisDir[1]) > 0.5) return 'xmax';
  if (Math.abs(axisDir[0]) > 0.5) return 'ymax';
  return undefined;
}
