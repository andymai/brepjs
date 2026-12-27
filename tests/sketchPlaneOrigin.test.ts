import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  CompoundSketch,
  createPlane,
  drawCircle,
  drawRectangle,
  drawingToSketchOnPlane,
  getBounds,
  makePlane,
  measureVolume,
  resolvePlane,
  sketchCircle,
  sketchEllipse,
  sketchParametricFunction,
  sketchPolysides,
  sketchRectangle,
  sketchRoundedRectangle,
  Sketcher,
  translatePlane,
  unwrap,
  type Plane,
  type PlaneName,
  type PointInput,
  type Shape3D,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

type PlaceSketch = (
  plane: Plane | PlaneName,
  origin?: PointInput | number
) => { extrude: (distance: number) => Shape3D };

const at = (plane: Plane | PlaneName, origin?: PointInput | number) =>
  origin === undefined ? { plane } : { plane, origin };

const SKETCHES: [string, PlaceSketch][] = [
  ['Drawing.sketchOnPlane', (plane, origin) => drawRectangle(4, 2).sketchOnPlane(plane, origin)],
  [
    'Drawing.sketchOnPlane with a hole',
    (plane, origin) => drawRectangle(4, 4).cut(drawCircle(1)).sketchOnPlane(plane, origin),
  ],
  [
    'drawingToSketchOnPlane',
    (plane, origin) => drawingToSketchOnPlane(drawRectangle(4, 2), plane, origin),
  ],
  ['Sketcher', (plane, origin) => new Sketcher(plane, origin).hLine(4).vLine(2).hLine(-4).close()],
  ['sketchCircle', (plane, origin) => sketchCircle(2, at(plane, origin))],
  ['sketchEllipse', (plane, origin) => sketchEllipse(3, 2, at(plane, origin))],
  ['sketchRectangle', (plane, origin) => sketchRectangle(4, 2, at(plane, origin))],
  [
    'sketchRoundedRectangle',
    (plane, origin) => sketchRoundedRectangle(4, 2, 0.5, at(plane, origin)),
  ],
  ['sketchPolysides', (plane, origin) => sketchPolysides(2, 5, 0, at(plane, origin))],
  [
    'sketchParametricFunction',
    (plane, origin) =>
      sketchParametricFunction((t) => [2 * Math.cos(t), 2 * Math.sin(t)], at(plane, origin), {
        pointsCount: 32,
        stop: 2 * Math.PI,
      }),
  ],
];

const extrudeOne = (sketch: ReturnType<PlaceSketch>): Shape3D => {
  try {
    return sketch.extrude(1);
  } finally {
    if (sketch instanceof CompoundSketch) sketch.delete();
  }
};

const expectSameBounds = (actual: Shape3D, expected: Shape3D): void => {
  const a = getBounds(actual);
  const e = getBounds(expected);
  for (const key of Object.keys(e) as (keyof typeof e)[]) {
    expect(a[key], key).toBeCloseTo(e[key], 4);
  }
};

describe('resolvePlane with a Plane object and an origin', () => {
  const plane = createPlane([1, 2, 3], [0, 1, 0], [1, 0, 0]);

  it('moves the plane along its normal for a number', () => {
    expect(unwrap(resolvePlane(plane, 5))).toEqual({ ...plane, origin: [6, 2, 3] });
    expect(makePlane(plane, 5)).toEqual({ ...plane, origin: [6, 2, 3] });
  });

  it('puts the plane at a point', () => {
    expect(unwrap(resolvePlane(plane, [7, 8, 9]))).toEqual({ ...plane, origin: [7, 8, 9] });
    expect(makePlane(plane, [7, 8, 9])).toEqual({ ...plane, origin: [7, 8, 9] });
  });
});

describe('a sketch on a Plane object with an origin', () => {
  const plane = createPlane([1, 2, 3], [0, 1, 0], [1, 0, 0]);

  it.each(SKETCHES)('%s moves along the plane normal for a number', (_name, place) => {
    using expected = extrudeOne(place(translatePlane(plane, [5, 0, 0])));
    using actual = extrudeOne(place(plane, 5));

    expectSameBounds(actual, expected);
  });

  it.each(SKETCHES)('%s starts at a point', (_name, place) => {
    using expected = extrudeOne(place({ ...plane, origin: [7, 8, 9] }));
    using actual = extrudeOne(place(plane, [7, 8, 9]));

    expectSameBounds(actual, expected);
  });

  it.each(SKETCHES)('%s agrees with the plane name', (_name, place) => {
    using expected = extrudeOne(place('XZ', 5));
    using actual = extrudeOne(place(makePlane('XZ'), 5));

    expectSameBounds(actual, expected);
  });

  it('gives the same sweep when the profile takes the plane and the origin', () => {
    const spine = () => sketchCircle(10, { origin: 20 });
    const profile = drawRectangle(2, 2);

    using withOrigin = spine().sweepSketch((plane, origin) => profile.sketchOnPlane(plane, origin));
    using planeOnly = spine().sweepSketch((plane) => profile.sketchOnPlane(plane));

    expectSameBounds(withOrigin, planeOnly);
    expect(unwrap(measureVolume(withOrigin))).toBeCloseTo(unwrap(measureVolume(planeOnly)), 3);
  });
});
