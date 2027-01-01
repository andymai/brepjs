// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DisposalScope } from '@/core/disposal.js';
import {
  CompoundSketch,
  Sketcher,
  exportSTEP,
  getBounds,
  importSTEP,
  isShape3D,
  measureVolume,
  measureVolumeProps,
  revolve,
  unwrap,
  withKernel,
  type PlaneName,
  type Shape3D,
  type Vec3,
} from '@/index.js';
import { initKernel } from './setup.js';

beforeAll(async () => {
  await initKernel('occt-wasm');
  await initKernel('manifold');
}, 60_000);

let scope: DisposalScope;
beforeEach(() => {
  scope = new DisposalScope();
});
afterEach(() => {
  scope[Symbol.dispose]();
});

function rectangle(plane: PlaneName, x: number, y: number, x2: number, y2: number) {
  const pen = new Sketcher(plane).movePointerTo([x, y]);
  return scope.register(pen.lineTo([x2, y]).lineTo([x2, y2]).lineTo([x, y2]).close());
}

const withHole = () =>
  new CompoundSketch([rectangle('XZ', 1, 0, 6, 5), rectangle('XZ', 2, 1, 3, 2)]);

function placeOf(solid: Shape3D): number[] {
  const { centerOfMass } = unwrap(measureVolumeProps(solid));
  return [unwrap(measureVolume(solid)), ...centerOfMass, ...Object.values(getBounds(solid))];
}

async function replayed(build: () => Shape3D): Promise<Shape3D> {
  const file = withKernel('manifold', () => unwrap(exportSTEP(build())));
  const solid = scope.track(unwrap(await importSTEP(file)));
  if (!isShape3D(solid)) throw new Error('expected a solid');
  return solid;
}

describe('revolve() on Manifold', () => {
  it.each<['XY' | 'XZ' | 'YZ', Vec3]>([
    ['XY', [0, 1, 0]],
    ['XY', [0, -1, 0]],
    ['XY', [1, 0, 0]],
    ['XZ', [0, 0, 1]],
    ['XZ', [1, 0, 0]],
    ['YZ', [0, 1, 0]],
    ['YZ', [0, 0, 1]],
  ])('puts a sketch on %s around the axis %j where the exact kernel puts it', (plane, axis) => {
    const pointsInPlane: Record<typeof plane, Vec3> = {
      XY: [-3, -5, 0],
      XZ: [-3, 0, -5],
      YZ: [0, -3, -5],
    };
    const points: Vec3[] = [[0, 0, 0], pointsInPlane[plane]];
    for (const at of points) {
      for (const angle of [2 * Math.PI, Math.PI / 2, -Math.PI / 2]) {
        const build = () => {
          using face = rectangle(plane, 1, 1, 4, 2).face();
          using solid = unwrap(revolve(face, { axis, at, angle }));
          return placeOf(solid);
        };
        const expected = withKernel('occt-wasm', build);
        const near = expected.map((value) => expect.closeTo(value, 1));
        expect(withKernel('manifold', build), `${angle} from ${at.join()}`).toEqual(near);
      }
    }
  });

  it('keeps the holes of a face', async () => {
    const build = () => scope.track(withHole().revolve());
    const volume = Math.PI * (35 * 5 - 5);
    withKernel('manifold', () => {
      expect(unwrap(measureVolume(build())) / volume).toBeCloseTo(1, 3);
    });
    expect(unwrap(measureVolume(await replayed(build)))).toBeCloseTo(volume, 3);
  });
});

describe('extrude() on Manifold', () => {
  const build = () => scope.track(withHole().extrude(4));

  it('keeps the holes of a face in the exact shape', async () => {
    expect(unwrap(measureVolume(await replayed(build)))).toBeCloseTo(96, 6);
  });

  it('gives the bounds of the solid', () => {
    withKernel('manifold', () => {
      const expected = { xMin: 1, xMax: 6, yMin: -4, yMax: 0, zMin: 0, zMax: 5 };
      const bounds = Object.entries(expected).map(([key, value]) => [
        key,
        expect.closeTo(value, 5),
      ]);
      expect(getBounds(build())).toEqual(Object.fromEntries(bounds));
    });
  });
});
