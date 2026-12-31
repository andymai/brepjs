import { beforeAll, describe, expect, it, vi } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  box,
  cylinder,
  drawCircle,
  FaceSketcher,
  faceGeomType,
  getFaces,
  outerWire,
  removeHolesFromFace,
  Sketcher,
  type CompoundSketch,
  type Face,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelAdapter } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const roundSide = (): Face => {
  const side = getFaces(cylinder(5, 20)).find((f) => faceGeomType(f) === 'CYLINDRE');
  if (!side) throw new Error('expected a round face');
  return side;
};
const holedFace = () => (drawCircle(5).cut(drawCircle(2)).sketchOnPlane() as CompoundSketch).face();

// On opencascade.js, the shape of a branded handle is not the object that the kernel returned.
describe.skipIf(currentKernel !== 'occt')('the objects that opencascade.js returns', () => {
  it.each<[string, keyof KernelAdapter, () => unknown]>([
    [
      'a sketch on a round face',
      'extractSurfaceFromFace',
      () => drawCircle(1).sketchOnFace(roundSide(), 'original'),
    ],
    [
      'FaceSketcher',
      'extractSurfaceFromFace',
      () => new FaceSketcher(roundSide(), [0.2, 0.2]).lineTo([0.4, 0.2]).lineTo([0.4, 0.6]).close(),
    ],
    [
      'closeWithMirror()',
      'mirror',
      () => new Sketcher('XY').hLine(9).vLine(5).hLine(-9).closeWithMirror(),
    ],
    ['outerWire()', 'outerWire', () => outerWire(getFaces(box(1, 2, 3))[0] as Face)],
    ['removeHolesFromFace()', 'removeHolesFromFace', () => removeHolesFromFace(holedFace())],
  ])('%s frees the object of %s()', (_name, method, make) => {
    const spy = vi.spyOn(getKernel(), method);
    try {
      make();
      const objects = spy.mock.results.map(({ value }) => value as { isDeleted(): boolean });
      expect(objects.length).toBeGreaterThan(0);
      expect(objects.map((object) => object.isDeleted())).toEqual(objects.map(() => true));
    } finally {
      spy.mockRestore();
    }
  });
});
