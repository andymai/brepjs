import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite } from './helpers/kernelDivergences.js';
import {
  drawCircle,
  getBounds,
  line,
  measureVolume,
  multiSectionSweep,
  wire,
  type Sketch,
  type Wire,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import { castShape } from '@/core/shapeTypes.js';
import { DisposalScope } from '@/core/disposal.js';
import { isErr, unwrap, unwrapErr } from '@/core/result.js';

function makeCircleWire(radius: number, z: number = 0): Wire {
  const oc = getKernel().oc;
  const scope = new DisposalScope();
  const ax = scope.register(
    new oc.gp_Ax2_4(
      scope.register(new oc.gp_Pnt_3(0, 0, z)),
      scope.register(new oc.gp_Dir_5(0, 0, 1))
    )
  );
  const circ = scope.register(new oc.gp_Circ_2(ax, radius));
  const edgeMaker = scope.register(new oc.BRepBuilderAPI_MakeEdge_8(circ));
  const wireMaker = scope.register(new oc.BRepBuilderAPI_MakeWire_2(edgeMaker.Edge()));
  return castShape(wireMaker.Wire()) as Wire;
}

function makeLineSpine(length: number): Wire {
  const oc = getKernel().oc;
  const scope = new DisposalScope();
  const p1 = scope.register(new oc.gp_Pnt_3(0, 0, 0));
  const p2 = scope.register(new oc.gp_Pnt_3(0, 0, length));
  const edgeMaker = scope.register(new oc.BRepBuilderAPI_MakeEdge_3(p1, p2));
  const wireMaker = scope.register(new oc.BRepBuilderAPI_MakeWire_2(edgeMaker.Edge()));
  return castShape(wireMaker.Wire()) as Wire;
}

describe.skipIf(shouldSkipSuite('multiSweepFns'))('OCCT-specific: multiSweepFns', () => {
  beforeAll(async () => {
    await initKernel();
  });

  describe('multiSectionSweep', () => {
    it('returns error for fewer than 2 sections', () => {
      const spine = makeLineSpine(50);
      const circle1 = makeCircleWire(10);

      const result = multiSectionSweep([{ wire: circle1 }], spine);

      expect(isErr(result)).toBe(true);
      expect(unwrapErr(result).code).toBe('MULTI_SWEEP_INSUFFICIENT_SECTIONS');
    });
  });
});

describe.skipIf(shouldSkipSuite('multiSweepFns.places'))(
  'multiSectionSweep: section places',
  () => {
    beforeAll(async () => {
      await initKernel();
    });

    const circle = (radius: number) => (drawCircle(radius).sketchOnPlane('XY') as Sketch).wire;
    const spine = () => unwrap(wire([line([0, 0, 0], [0, 0, 30])]));

    it.each([
      ['two sections', [undefined, undefined], 0, 30],
      ['three sections', [undefined, undefined, undefined], 0, 30],
      ['the two ends given', [0, undefined, 1], 0, 30],
      ['the middle given', [undefined, 0.2, undefined], 0, 30],
      ['the start given', [0.5, undefined], 15, 30],
      ['the end given', [undefined, 0.5], 0, 15],
    ])('goes to the ends of the spine: %s', (_name, locations, from, to) => {
      const sections = locations.map((location) => ({
        wire: circle(4),
        ...(location === undefined ? {} : { location }),
      }));
      using solid = unwrap(multiSectionSweep(sections, spine()));
      const { zMin, zMax } = getBounds(solid);
      expect(zMin).toBeCloseTo(from, 3);
      expect(zMax).toBeCloseTo(to, 3);
      expect(unwrap(measureVolume(solid)) / (16 * Math.PI * (to - from))).toBeCloseTo(1, 2);
    });

    it.each([NaN, Infinity, -0.1, 1.1])('refuses the location %s', (location) => {
      const sections = [{ wire: circle(4) }, { wire: circle(4), location }];
      expect(unwrapErr(multiSectionSweep(sections, spine())).message).toContain('out of range');
    });

    it('puts the other sections at equal distances', () => {
      const sections = [2, 4, 4, 2].map((radius) => ({ wire: circle(radius) }));
      using solid = unwrap(multiSectionSweep(sections, spine(), { ruled: true }));
      // Two cone frustums of 10 mm around a cylinder of 10 mm.
      const volume = (2 * Math.PI * 10 * (4 + 8 + 16)) / 3 + 160 * Math.PI;
      expect(unwrap(measureVolume(solid)) / volume).toBeCloseTo(1, 2);
    });
  }
);
