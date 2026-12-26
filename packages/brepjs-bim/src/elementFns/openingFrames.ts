import type { FrameInput } from '../placementFrame.js';
import type { SlabOpeningSpec, WallOpeningSpec } from '../types/bimTypes.js';

const FILLER_CENTER_EPSILON_MM = 1e-9;

/** Panel XY is upright in wall coordinates. Its local Z points into the wall. */
export function wallOpeningFrame(spec: WallOpeningSpec, thickness: number): FrameInput {
  return {
    origin: [
      spec.offsetAlongWall + spec.width / 2,
      thickness,
      spec.offsetFromFloor + spec.height / 2,
    ],
    axisZ: [0, -1, 0],
    axisX: [1, 0, 0],
  };
}

/**
 * Filler placement frame relative to its enclosing wall Opening's frame.
 * Opening local X runs along the wall and local Y runs up (+Z in wall coords),
 * so an off-centre filler shifts by `(fillCenterAlong - openingCenterAlong,
 * fillCenterZ - openingCenterZ, 0)`. Returns `undefined` when both share the
 * same centre so callers keep exact identity placement.
 */
export function wallFillerFrameInOpening(
  filler: Pick<WallOpeningSpec, 'width' | 'height' | 'offsetAlongWall' | 'offsetFromFloor'>,
  opening: WallOpeningSpec
): FrameInput | undefined {
  const dx =
    filler.offsetAlongWall + filler.width / 2 - (opening.offsetAlongWall + opening.width / 2);
  const dy =
    filler.offsetFromFloor + filler.height / 2 - (opening.offsetFromFloor + opening.height / 2);
  const offsetX = Math.abs(dx) <= FILLER_CENTER_EPSILON_MM ? 0 : dx;
  const offsetY = Math.abs(dy) <= FILLER_CENTER_EPSILON_MM ? 0 : dy;
  if (offsetX === 0 && offsetY === 0) return undefined;
  return {
    origin: [offsetX, offsetY, 0],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
  };
}
export function slabOpeningFrame(spec: SlabOpeningSpec): FrameInput {
  return {
    origin: [spec.offsetX + spec.sizeX / 2, spec.offsetY + spec.sizeY / 2, 0],
    axisZ: [0, 0, 1],
    axisX: [1, 0, 0],
  };
}
