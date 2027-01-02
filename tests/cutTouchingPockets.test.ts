import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import {
  box,
  cut,
  draw,
  drawRoundedRectangle,
  isSolid,
  isValidSolid,
  measureVolume,
  translate,
  unwrap,
  type Shape3D,
  type Sketch,
  type ValidSolid,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const WIDTH = 16;
const LENGTH = 50;
const DEPTH = 10;
const EDGE = 1;
const TOP = 30;
const STEPS = 6;

function solid(shape: Shape3D): ValidSolid {
  if (!isSolid(shape) || !isValidSolid(shape)) throw new Error('expected a valid solid');
  return shape;
}

function section(grow: number, z: number): Sketch {
  const [x, y] = [WIDTH / 2, LENGTH / 2];
  const outline =
    grow === 0
      ? draw([-x, -y]).lineTo([x, -y]).lineTo([x, y]).lineTo([-x, y]).close()
      : drawRoundedRectangle(WIDTH + 2 * grow, LENGTH + 2 * grow, grow);
  return outline.sketchOnPlane('XY', z) as Sketch;
}

function pocketTool(): ValidSolid {
  const foot = TOP - EDGE;
  const edge = Array.from({ length: STEPS }, (_, i) => {
    const turn = ((i + 1) / STEPS) * (Math.PI / 2);
    return section(EDGE * (1 - Math.cos(turn)), foot + EDGE * Math.sin(turn));
  });
  return solid(section(0, TOP - DEPTH).loftWith([section(0, foot), ...edge], { ruled: true }));
}

describe.skipIf(shouldSkipSuite('cutTouchingPockets'))(
  'two pockets with a gap as wide as their round entry edge',
  () => {
    // The fault depends on the rounding of the coordinates, so one position is not sufficient.
    it.each([-18.89, -14.08, -9.27])('removes each pocket, with the first one at x = %d', (x) => {
      using tool = pocketTool();
      using block = box(100, 82, TOP, { at: [0, 0, TOP / 2] });
      using first = solid(translate(tool, [x, 0, 0]));
      using second = solid(translate(tool, [x + WIDTH + EDGE, 0, 0]));
      using one = unwrap(cut(block, first));
      using two = unwrap(cut(one, second));

      const [whole, afterOne, afterTwo] = [block, one, two].map((s) => unwrap(measureVolume(s)));
      const walls = WIDTH * LENGTH * DEPTH;
      expect(Number(whole) - Number(afterOne)).toBeGreaterThan(walls);
      expect(Number(afterOne) - Number(afterTwo)).toBeGreaterThan(walls);
    });
  }
);
