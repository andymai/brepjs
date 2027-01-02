import { beforeAll, describe, expect, it } from 'vitest';
import {
  cylinder,
  fillet,
  filletWithEvolution,
  getBounds,
  getEdges,
  isErr,
  measureVolume,
  unwrap,
  unwrapErr,
  variableFillet,
  type Edge,
  type Result,
} from '@/index.js';
import { getAtOrThrow } from '@/utils/arrayAccess.js';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const rim = (solid: Parameters<typeof getEdges>[0]) =>
  getEdges(solid).filter((edge) => getBounds(edge).zMin > 9) as Edge[];

describe.skipIf(shouldSkipSuite('filletClosedEdge'))(
  'a fillet on the closed rim of a cylinder',
  () => {
    it.each<[number, number]>([
      [2, 1],
      [1, 2],
    ])('refuses the two radii %d and %d', (start, end) => {
      using solid = cylinder(5, 10);
      const edges = rim(solid);
      const points = [
        { param: 0, radius: start },
        { param: 1, radius: end },
      ];
      const codes = [
        fillet(solid, edges, [start, end]),
        fillet(solid, edges, () => [start, end]),
        fillet(solid, edges, [start, end], { trackEvolution: false }),
        filletWithEvolution(solid, edges, [start, end]),
        filletWithEvolution(solid, edges, () => [start, end]),
        variableFillet(solid, getAtOrThrow(edges, 0), points),
      ].map((result: Result<unknown>) => isErr(result) && unwrapErr(result).code);
      expect(codes).toEqual([
        ...Array<string>(5).fill('INVALID_FILLET_RADIUS'),
        'VARIABLE_FILLET_FAILED',
      ]);
    });

    it('takes a pair of two equal radii', () => {
      using solid = cylinder(5, 10);
      using result = unwrap(fillet(solid, rim(solid), [2, 2]));
      // π r² h minus the volume outside a quarter circle of radius 2 that turns about the axis.
      const centroid = 5 - 2 + (2 * (1 / 2 - 1 / 3)) / (1 - Math.PI / 4);
      const removed = 2 * Math.PI * centroid * 4 * (1 - Math.PI / 4);
      expect(unwrap(measureVolume(result))).toBeCloseTo(250 * Math.PI - removed, 2);
    });
  }
);
