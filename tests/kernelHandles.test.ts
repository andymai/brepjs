import { beforeAll, describe, expect, it, vi } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  box,
  cylinder,
  DisposalScope,
  drawCircle,
  FaceSketcher,
  faceGeomType,
  getBounds,
  getFaces,
  iterSolids,
  measureArea,
  outerWire,
  removeHolesFromFace,
  Sketcher,
  type CompoundSketch,
  type Deletable,
  type Face,
  type Sketch,
} from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelAdapter } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const roundSide = (scope: DisposalScope): Face => {
  const side = getFaces(scope.register(cylinder(5, 20))).find(
    (f) => faceGeomType(f) === 'CYLINDRE'
  );
  if (!side) throw new Error('expected a round face');
  return side;
};

it('a solid from iterSolids() is not the input, so the caller can free it', () => {
  using solid = box(20, 20, 20);
  const [face] = getFaces(solid);
  if (!face) throw new Error('expected a face');
  const area = measureArea(face);
  for (const item of iterSolids(solid)) item[Symbol.dispose]();
  expect(getBounds(solid).xMax).toBeCloseTo(20, 5);
  expect(measureArea(face)).toEqual(area);
});

// On opencascade.js, the shape of a branded handle is not the object that the kernel returned.
describe.skipIf(currentKernel !== 'occt')('the objects that opencascade.js returns', () => {
  it.each<[string, keyof KernelAdapter, (scope: DisposalScope) => Deletable]>([
    [
      'a sketch on a round face',
      'extractSurfaceFromFace',
      (scope) => drawCircle(1).sketchOnFace(roundSide(scope), 'original') as Sketch,
    ],
    [
      'FaceSketcher',
      'extractSurfaceFromFace',
      (scope) =>
        new FaceSketcher(roundSide(scope), [0.2, 0.2])
          .lineTo([0.4, 0.2])
          .lineTo([0.4, 0.6])
          .close(),
    ],
    [
      'closeWithMirror()',
      'mirror',
      () => new Sketcher('XY').hLine(9).vLine(5).hLine(-9).closeWithMirror(),
    ],
    [
      'outerWire()',
      'outerWire',
      (scope) => outerWire(getFaces(scope.register(box(1, 2, 3)))[0] as Face),
    ],
    [
      'removeHolesFromFace()',
      'removeHolesFromFace',
      (scope) => {
        const ring = drawCircle(5).cut(drawCircle(2)).sketchOnPlane() as CompoundSketch;
        scope.register(ring);
        return removeHolesFromFace(scope.register(ring.face()));
      },
    ],
  ])('%s frees the object of %s()', (_name, method, make) => {
    using scope = new DisposalScope();
    const spy = vi.spyOn(getKernel(), method);
    try {
      scope.register(make(scope));
      const objects = spy.mock.results.map(({ value }) => value as { isDeleted(): boolean });
      expect(objects.length).toBeGreaterThan(0);
      expect(objects.map((object) => object.isDeleted())).toEqual(objects.map(() => true));
    } finally {
      spy.mockRestore();
    }
  });
});
