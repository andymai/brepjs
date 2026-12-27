import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { initKernel } from '../../../tests/setup.js';
import {
  intersect,
  cylinder,
  sphere,
  box,
  cut,
  cutAll,
  fuse,
  rotate,
  translate,
  simplify,
  fillet,
  unwrap,
  isValidSolid,
  measureVolume,
  getBounds,
  getEdges,
  getFaces,
  getSurfaceType,
  curveStartPoint,
  curveEndPoint,
  drawEllipse,
  bsplineApprox,
  curvePointAt,
  extrude,
  face,
  line,
  wireLoop,
  polygon,
  drawPolysides,
  drawRectangle,
  DisposalScope,
} from 'brepjs';
import type { Solid, Face, Result, Vec3 } from 'brepjs';
import * as author from '../src/authorFns.js';
import * as unfolder from '../src/unfoldFns.js';
import * as foreign from '../src/foreignUnfoldFns.js';
import { disposePattern } from '../src/internal.js';
import * as cutouts from '../src/cutoutFns.js';
import * as contour from '../src/contourFlangeFns.js';
import * as jogs from '../src/jogFns.js';
import { fromSolid } from '../src/facade.js';
import type { AuthorSpec } from '../src/authorFns.js';
import type { SheetMetalPart, SheetMetalWarning, UnfoldResult } from '../src/types.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const { fitCylinder } = foreign;
const cleanups: (() => void)[] = [];

/** The same function, but {@link afterEach} frees what it returns. */
function owned<A extends unknown[], T>(make: (...args: A) => Result<T>, free: (value: T) => void) {
  return (...args: A): Result<T> => {
    const result = make(...args);
    if (result.ok) {
      cleanups.push(() => {
        free(result.value);
      });
    }
    return result;
  };
}

const freeUnfold = ({ pattern }: UnfoldResult): void => {
  disposePattern(pattern);
};
const freePart = ({ solid }: SheetMetalPart): void => {
  solid?.[Symbol.dispose]();
};
const unfold = owned(unfolder.unfold, freeUnfold);
const unfoldForeignSolid = owned(foreign.unfoldForeignSolid, freeUnfold);
const authorPart = owned(author.authorPart, freePart);
const authorContourFlange = owned(contour.authorContourFlange, freePart);
const addCutouts = owned(cutouts.addCutouts, freePart);
const addPolygonCutout = owned(cutouts.addPolygonCutout, freePart);
const jog = owned(jogs.jog, freePart);

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const rule = { innerRadius: 2, kFactor: 0.5 };

function cylindricalFace(solid: Solid): Face | undefined {
  for (const f of getFaces<'3D'>(solid)) {
    const t = getSurfaceType(f);
    if (t.ok && t.value === 'CYLINDRE') return f;
  }
  return undefined;
}

/**
 * The wall is a coaxial cylinder pair a thickness apart joining the cup's base to its
 * flange, but its axis runs along both flats' normals, so it has no straight bend line.
 */
function flangedCup(): Solid {
  using wallOuter = cylinder(10, 9);
  using wallInner = cylinder(9, 9, { at: [0, 0, 1] });
  using cup = unwrap(cut(wallOuter, wallInner));
  using flangeDisc = cylinder(15, 1, { at: [0, 0, 9] });
  using flangeHole = cylinder(9, 1, { at: [0, 0, 9] });
  using flange = unwrap(cut(flangeDisc, flangeHole));
  return unwrap(fuse(cup, flange));
}

/** The warnings, without the one that says that the outline is only a rectangle. */
function faults(result: UnfoldResult): SheetMetalWarning[] {
  return result.warnings.filter((warning) => warning.code !== 'DEVELOPMENT_APPROXIMATE');
}

describe('fitCylinder — accuracy vs a known primitive', () => {
  it('recovers radius and axis of an axis-aligned cylinder to high precision', () => {
    const cyl = cylinder(5, 20, { at: [1, 2, 3], axis: [0, 0, 1] });
    const face = cylindricalFace(cyl);
    expect(face).toBeDefined();
    if (face === undefined) return;

    const fit = fitCylinder(face);
    expect(fit).not.toBeNull();
    if (fit === null) return;

    expect(fit.radius).toBeCloseTo(5, 6);
    expect(Math.abs(fit.axisDir[2])).toBeCloseTo(1, 6);
    expect(fit.axisDir[0]).toBeCloseTo(0, 6);
    expect(fit.axisDir[1]).toBeCloseTo(0, 6);
    expect(fit.residual).toBeLessThan(1e-6);
  });

  it('recovers a tilted cylinder axis direction', () => {
    const axis: [number, number, number] = [1, 1, 1];
    const cyl = cylinder(3, 15, { at: [0, 0, 0], axis });
    const face = cylindricalFace(cyl);
    expect(face).toBeDefined();
    if (face === undefined) return;

    const fit = fitCylinder(face);
    expect(fit).not.toBeNull();
    if (fit === null) return;

    expect(fit.radius).toBeCloseTo(3, 5);
    const inv = 1 / Math.sqrt(3);
    // Axis direction up to sign.
    const aligned = Math.abs(fit.axisDir[0] * inv + fit.axisDir[1] * inv + fit.axisDir[2] * inv);
    expect(aligned).toBeCloseTo(1, 5);
  });

  it.each([1.5, 4])('recovers a radius-%s cylinder placed far from the origin', (radius) => {
    using cyl = cylinder(radius, 6, { at: [620, 637, 1022], axis: [0, 1, 0] });
    const face = cylindricalFace(cyl);
    expect(face).toBeDefined();
    if (face === undefined) return;

    const fit = fitCylinder(face);
    expect(fit).not.toBeNull();
    if (fit === null) return;

    expect(fit.radius).toBeCloseTo(radius, 6);
    expect(Math.abs(fit.axisDir[1])).toBeCloseTo(1, 6);
    expect(fit.residual).toBeLessThan(1e-6);
    expect(fit.axisOrigin[0]).toBeCloseTo(620, 6);
    expect(fit.axisOrigin[2]).toBeCloseTo(1022, 6);
  });

  it('returns null for a non-cylindrical (spherical) face', () => {
    const sph = sphere(4, { at: [0, 0, 0] });
    for (const f of getFaces<'3D'>(sph)) {
      expect(fitCylinder(f)).toBeNull();
    }
  });
});

describe('unfoldForeignSolid — author→solid→foreign-unfold oracle (reads only the solid)', () => {
  type Variant = 'as authored' | 'with merged side faces' | 'placed far from the origin';

  function prepare(solid: Solid, variant: Variant): Solid | null {
    switch (variant) {
      case 'as authored':
        return null;
      // Fusion and Onshape exports carry one side face per side of the whole bent
      // profile; simplify() merges the authored per-panel side faces the same way.
      case 'with merged side faces':
        return unwrap(simplify(solid));
      // Parts in an assembly export keep their assembly placement, often a metre out.
      case 'placed far from the origin':
        return translate(solid, [600, 600, 1000]);
    }
  }

  function oracle(
    name: string,
    spec: AuthorSpec,
    expectedBends: number,
    expectedFlats: number,
    variant: Variant = 'as authored'
  ): void {
    const part = authorPart(spec);
    expect(part.ok, `${name}: author`).toBe(true);
    if (!part.ok) return;
    const authored = unfold(part.value);
    expect(authored.ok, `${name}: authored unfold`).toBe(true);
    if (!authored.ok) return;
    const solid = part.value.solid;
    expect(solid).toBeDefined();
    if (solid === undefined) return;
    using prepared = prepare(solid, variant);

    // The foreign path receives ONLY the solid — never part.bends / part.flanges.
    const foreign = unfoldForeignSolid(prepared ?? solid, { kFactor: 0.5 });
    expect(foreign.ok, `${name}: foreign unfold`).toBe(true);
    if (!foreign.ok) return;
    expect(faults(foreign.value), `${name}: foreign warnings`).toEqual([]);

    // Developed area matches (both at K=0.5 mid-surface).
    expect(foreign.value.pattern.developedArea).toBeCloseTo(
      authored.value.pattern.developedArea,
      2
    );
    // Bend count matches.
    expect(foreign.value.report.bends.length).toBe(expectedBends);
    expect(authored.value.report.bends.length).toBe(expectedBends);
    // Flat count matches (#bend lines == #non-root flats == #bends here).
    expect(foreign.value.pattern.bendLines.length).toBe(expectedFlats - 1);
    // Total flat bbox matches as a set of extents (axis labelling is arbitrary in a
    // foreign unfold), so compare the sorted (max, min) pair.
    const sortPair = (p: readonly [number, number]): [number, number] =>
      p[0] >= p[1] ? [p[0], p[1]] : [p[1], p[0]];
    const a = sortPair(authored.value.report.totalFlatSize);
    const f = sortPair(foreign.value.report.totalFlatSize);
    expect(f[0]).toBeCloseTo(a[0], 2);
    expect(f[1]).toBeCloseTo(a[1], 2);
    // Every detected bend is 90° with the authored inner radius.
    for (const b of foreign.value.report.bends) {
      expect(b.angleDeg).toBeCloseTo(90, 1);
      expect(b.radius).toBeCloseTo(2, 3);
    }
  }

  it('single 90° bend (one flat + one flange)', () => {
    oracle(
      'single',
      {
        thickness: 1,
        base: { length: 30, width: 10 },
        flanges: [{ id: 'f1', length: 20, angleDeg: 90, rule }],
      },
      1,
      2
    );
  });

  it('L-bracket (two perpendicular flanges)', () => {
    oracle(
      'L',
      {
        thickness: 1,
        base: { length: 40, width: 40 },
        flanges: [
          { id: 'fx', length: 18, angleDeg: 90, rule, side: 'xmax' },
          { id: 'fy', length: 18, angleDeg: 90, rule, side: 'ymax' },
        ],
      },
      2,
      3
    );
  });

  it('U-channel (chain of two opposite flanges)', () => {
    oracle(
      'U',
      {
        thickness: 1,
        base: { length: 60, width: 30 },
        flanges: [
          { id: 'left', length: 18, angleDeg: 90, rule, side: 'xmin' },
          { id: 'right', length: 18, angleDeg: 90, rule, side: 'xmax' },
        ],
      },
      2,
      3
    );
  });

  describe.each([1, 1.5, 2, 3])('at thickness %s (inner radius 2)', (thickness) => {
    describe.each<Variant>(['as authored', 'with merged side faces', 'placed far from the origin'])(
      '%s',
      (variant) => {
        it('single bend', () => {
          oracle(
            `single@${thickness}`,
            {
              thickness,
              base: { length: 40, width: 40 },
              flanges: [{ id: 'f', length: 18, angleDeg: 90, rule, side: 'xmax' }],
            },
            1,
            2,
            variant
          );
        });

        it('L-bracket', () => {
          oracle(
            `L@${thickness}`,
            {
              thickness,
              base: { length: 40, width: 40 },
              flanges: [
                { id: 'fx', length: 18, angleDeg: 90, rule, side: 'xmax' },
                { id: 'fy', length: 18, angleDeg: 90, rule, side: 'ymax' },
              ],
            },
            2,
            3,
            variant
          );
        });

        it('U-channel', () => {
          oracle(
            `U@${thickness}`,
            {
              thickness,
              base: { length: 60, width: 30 },
              flanges: [
                { id: 'left', length: 18, angleDeg: 90, rule, side: 'xmin' },
                { id: 'right', length: 18, angleDeg: 90, rule, side: 'xmax' },
              ],
            },
            2,
            3,
            variant
          );
        });

        it('4-sided tray', () => {
          oracle(
            `tray@${thickness}`,
            {
              thickness,
              base: { length: 50, width: 40 },
              flanges: [
                { id: 'xn', length: 12, angleDeg: 90, rule, side: 'xmin' },
                { id: 'xp', length: 12, angleDeg: 90, rule, side: 'xmax' },
                { id: 'yn', length: 12, angleDeg: 90, rule, side: 'ymin' },
                { id: 'yp', length: 12, angleDeg: 90, rule, side: 'ymax' },
              ],
            },
            4,
            5,
            variant
          );
        });
      }
    );
  });
});

describe('unfoldForeignSolid — rounded corners on parallel walls', () => {
  it('keeps same-axis corner rounds on opposite walls from pairing into a bend', () => {
    const thickness = 1.6;
    const cornerRadius = 3;
    const part = authorPart({
      thickness,
      base: { length: 60, width: 30 },
      flanges: [
        { id: 'left', length: 18, angleDeg: 90, rule, side: 'xmin' },
        { id: 'right', length: 18, angleDeg: 90, rule, side: 'xmax' },
      ],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const authored = unwrap(unfold(part.value));
    const solid = part.value.solid;
    if (solid === undefined || !isValidSolid(solid)) throw new Error('authored solid is not valid');

    // The short edges through the sheet at each wall's two top corners. Rounding
    // them leaves two corner cylinders on one axis line, one on each wall.
    const top = getBounds(solid).zMax;
    const corners = getEdges(solid).filter((e) => {
      const p = curveStartPoint(e);
      const q = curveEndPoint(e);
      return (
        Math.abs(Math.abs(p[0] - q[0]) - thickness) < 1e-6 &&
        Math.abs(p[1] - q[1]) < 1e-6 &&
        Math.abs(p[2] - top) < 1e-6 &&
        Math.abs(q[2] - top) < 1e-6
      );
    });
    expect(corners).toHaveLength(4);
    using rounded = unwrap(fillet(solid, corners, cornerRadius));

    const result = unfoldForeignSolid(rounded, { kFactor: 0.5 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.bends).toHaveLength(2);
    for (const b of result.value.report.bends) {
      expect(b.angleDeg).toBeCloseTo(90, 1);
      expect(b.radius).toBeCloseTo(2, 3);
    }
    const [aLong, aShort] = [...authored.report.totalFlatSize].sort((p, q) => q - p);
    const [fLong, fShort] = [...result.value.report.totalFlatSize].sort((p, q) => q - p);
    expect(fLong).toBeCloseTo(aLong ?? 0, 2);
    expect(fShort).toBeCloseTo(aShort ?? 0, 2);
    const cornerLoss = cornerRadius ** 2 * (1 - Math.PI / 4);
    expect(result.value.pattern.developedArea).toBeCloseTo(
      authored.pattern.developedArea - 4 * cornerLoss,
      2
    );
  });
});

describe('unfoldForeignSolid — thickness detection', () => {
  it('detects the sheet thickness and reproduces a thicker part', () => {
    const part = authorPart({
      thickness: 2,
      base: { length: 40, width: 20 },
      flanges: [{ id: 'f1', length: 15, angleDeg: 90, rule: { innerRadius: 3, kFactor: 0.5 } }],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const authored = unfold(part.value);
    const foreign = unfoldForeignSolid(part.value.solid as Solid, { kFactor: 0.5 });
    expect(foreign.ok).toBe(true);
    if (!foreign.ok || !authored.ok) return;
    expect(foreign.value.pattern.developedArea).toBeCloseTo(
      authored.value.pattern.developedArea,
      2
    );
  });
});

describe('unfoldForeignSolid — cylinders through the sheet', () => {
  it('reads a part with a round hole and an obround slot without a warning', () => {
    using scope = new DisposalScope();
    const plain = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 80, width: 50 },
        flanges: [
          { id: 'a', length: 20, angleDeg: 90, rule, side: 'xmax' },
          { id: 'b', length: 20, angleDeg: 90, rule, side: 'ymax' },
        ],
      })
    );
    scope.register(plain.solid as Solid);
    const cut = unwrap(
      addCutouts(plain, [
        { kind: 'hole', region: 'base', x: 20, y: 20, diameter: 6 },
        { kind: 'hole', region: 'a', x: 25, y: 10, diameter: 5 },
        { kind: 'slot', region: 'b', x: 40, y: 10, length: 12, width: 4, round: true },
      ])
    );
    const solid = scope.register(cut.solid as Solid);

    const foreign = unwrap(unfoldForeignSolid(solid, { kFactor: rule.kFactor }));
    expect(faults(foreign)).toEqual([]);
    expect(foreign.pattern.bendLines).toHaveLength(2);
    // The foreign reader takes the area from the faces, which now carry true circles.
    const removed = Math.PI * 9 + Math.PI * 6.25 + (8 * 4 + Math.PI * 4);
    const whole = unwrap(unfoldForeignSolid(plain.solid as Solid, { kFactor: rule.kFactor }));
    expect(whole.pattern.developedArea - foreign.pattern.developedArea).toBeCloseTo(removed, 3);
  });
});

describe('unfoldForeignSolid — a panel with a large opening', () => {
  const size = 100;
  const spec: AuthorSpec = {
    thickness: 1,
    base: { length: size, width: size },
    flanges: [{ id: 'f', length: size, angleDeg: 90, rule, side: 'xmax' }],
  };

  function square(margin: number): [number, number][] {
    const far = size - margin;
    return [
      [margin, margin],
      [far, margin],
      [far, far],
      [margin, far],
    ];
  }

  function expectSameAsAuthored(part: SheetMetalPart): UnfoldResult {
    const authored = unwrap(unfold(part));
    const foreign = unwrap(unfoldForeignSolid(part.solid as Solid, { kFactor: rule.kFactor }));
    expect(faults(foreign)).toEqual([]);
    expect(foreign.report.bends).toHaveLength(authored.report.bends.length);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 6);
    const ascending = (p: readonly [number, number]) => [...p].sort((a, b) => a - b);
    const [short, long] = ascending(foreign.report.totalFlatSize);
    const [authoredShort, authoredLong] = ascending(authored.report.totalFlatSize);
    expect(short).toBeCloseTo(authoredShort ?? 0, 6);
    expect(long).toBeCloseTo(authoredLong ?? 0, 6);
    return foreign;
  }

  describe.each([1, 2])('at thickness %s', (thickness) => {
    it.each([12, 5, 3])('keeps a base that is a frame %s wide', (margin) => {
      const part = unwrap(authorPart({ ...spec, thickness }));
      const foreign = expectSameAsAuthored(unwrap(addPolygonCutout(part, 'base', square(margin))));

      const opening = (size - 2 * margin) ** 2;
      const strip = (Math.PI / 2) * (rule.innerRadius + rule.kFactor * thickness) * size;
      expect(foreign.pattern.developedArea).toBeCloseTo(2 * size ** 2 - opening + strip, 6);
      expect(foreign.report.bends).toHaveLength(1);
    });

    it('keeps a flange that is a frame', () => {
      const part = unwrap(authorPart({ ...spec, thickness }));
      expectSameAsAuthored(unwrap(addPolygonCutout(part, 'f', square(5))));
    });

    it('keeps two frames that share a bend', () => {
      const part = unwrap(authorPart({ ...spec, thickness }));
      const base = unwrap(addPolygonCutout(part, 'base', square(5)));
      expectSameAsAuthored(unwrap(addPolygonCutout(base, 'f', square(3))));
    });
  });

  it('keeps a flat ring', () => {
    using disc = cylinder(50, 1);
    using hole = cylinder(45, 1);
    using ring = unwrap(cut(disc, hole));
    const foreign = unwrap(unfoldForeignSolid(ring, { kFactor: rule.kFactor }));
    expect(faults(foreign)).toEqual([]);
    expect(foreign.pattern.developedArea).toBeCloseTo(Math.PI * (50 ** 2 - 45 ** 2), 6);
    expect(foreign.report.totalFlatSize[0]).toBeCloseTo(100, 6);
    expect(foreign.report.totalFlatSize[1]).toBeCloseTo(100, 6);
  });

  it('says when the part does not fill the outline', () => {
    using disc = cylinder(50, 1);
    using hole = cylinder(45, 1);
    using ring = unwrap(cut(disc, hole));
    using plate = box(100, 100, 1);
    const warningsOf = (solid: Solid) => unwrap(unfoldForeignSolid(solid)).warnings;
    expect(warningsOf(ring)).toEqual([
      {
        code: 'DEVELOPMENT_APPROXIMATE',
        message: expect.stringMatching(
          /100\.0×100\.0 rectangle .* 8507\.7 of its 10000\.0 area is not sheet/
        ) as string,
      },
    ]);
    expect(warningsOf(plate)).toEqual([]);
  });

  it.each([
    [5, '78.5'],
    [0.245, '0.2'],
  ])('says that a hole of radius %s in a large plate is not in the outline', (radius, area) => {
    using plate = box(1000, 1000, 1);
    using drill = cylinder(radius, 3, { at: [300, 200, -1] });
    using drilled = unwrap(cut(plate, drill)) as Solid;
    const { warnings } = unwrap(unfoldForeignSolid(drilled));
    expect(warnings.map((w) => w.code)).toEqual(['DEVELOPMENT_APPROXIMATE']);
    expect(warnings[0]?.message).toContain(`${area} of its 1000000.0 area`);
  });
});

describe('unfoldForeignSolid — flat size', () => {
  const sizeOf = (solid: Solid) => {
    const { totalFlatSize } = unwrap(unfoldForeignSolid(solid, { kFactor: 0.5 })).report;
    return [...totalFlatSize].sort((a, b) => b - a);
  };

  it('develops a flange on the edge of a large opening into the opening', () => {
    using scope = new DisposalScope();
    const own = <T extends Solid>(solid: T): T => scope.register(solid);
    const plate = own(box(100, 100, 1, { at: [50, 50, 0.5] }));
    const opening = own(box(94, 94, 3, { at: [50, 50, 0.5] }));
    const outer = own(cylinder(2, 60, { at: [3, 20, 2], axis: [0, 1, 0] }));
    const inner = own(cylinder(1, 60, { at: [3, 20, 2], axis: [0, 1, 0] }));
    const quarter = own(box(2, 60, 2, { at: [4, 50, 1] }));
    const bend = own(unwrap(intersect(own(unwrap(cut(outer, inner))), quarter)));
    const wall = own(box(1, 60, 8, { at: [4.5, 50, 6] }));
    const frame = own(unwrap(cut(plate, opening)));
    const part = own(unwrap(fuse(own(unwrap(fuse(frame, bend))), wall)));

    const result = unwrap(unfoldForeignSolid(part, { kFactor: 0.5 }));
    expect(faults(result)).toEqual([]);
    expect(result.report.bends).toHaveLength(1);
    expect(result.report.totalFlatSize.map((size) => Math.round(size * 1e6) / 1e6)).toEqual([
      100, 100,
    ]);
  });

  it.each([0, 20, 45, 90])('does not depend on a plane axis that is turned by %s°', (angle) => {
    using plate = drawRectangle(60, 40).rotate(-angle).sketchOnPlane('XY').extrude(2) as Solid;
    using turned = rotate(plate, angle);
    const [long, short] = sizeOf(turned);
    expect(long).toBeCloseTo(60, 6);
    expect(short).toBeCloseTo(40, 6);
  });

  it('reaches the end of a curved outline between two samples', () => {
    using plate = drawEllipse(50, 30).rotate(17).sketchOnPlane('XY').extrude(1) as Solid;
    const angle = (17 * Math.PI) / 180;
    const reach = (a: number, b: number) =>
      2 * Math.hypot(a * Math.cos(angle), b * Math.sin(angle));
    const [long, short] = sizeOf(plate);
    expect(long).toBeCloseTo(reach(50, 30), 6);
    expect(short).toBeCloseTo(reach(30, 50), 6);
  });

  it('finds the higher of two bumps when its top is between the samples', () => {
    const step = 1 / 24;
    const bump = (x: number, at: number, height: number) =>
      height * Math.exp(-(((x - at) / 0.02) ** 2));
    const points = Array.from({ length: 193 }, (_, i): Vec3 => {
      const x = i / 192;
      return [100 * x, 20 + bump(x, 6 * step, 5) + bump(x, 17.5 * step, 6), 0];
    });
    using scope = new DisposalScope();
    const top = scope.register(unwrap(bsplineApprox(points)));
    const sides = [
      line([100, 20, 0], [100, 0, 0]),
      line([100, 0, 0], [0, 0, 0]),
      line([0, 0, 0], [0, 20, 0]),
    ].map((edge) => scope.register(edge));
    const outline = scope.register(unwrap(wireLoop([top, ...sides])));
    const base = scope.register(unwrap(face(outline)));
    const plate = scope.register(unwrap(extrude(base, [0, 0, 1])));
    const highest = Math.max(
      ...Array.from({ length: 20001 }, (_, i) => curvePointAt(top, i / 20000)[1])
    );
    expect(sizeOf(plate)[1]).toBeCloseTo(highest, 4);
  });

  it.each([0, 3, 7, 97, 187])('measures a round blank with its seam at %d°', (angle) => {
    using blank = cylinder(50, 1);
    using turned = rotate(blank, angle);
    const [long, short] = sizeOf(turned);
    expect(long).toBeCloseTo(100, 6);
    expect(short).toBeCloseTo(100, 6);
  });
});

describe('unfoldForeignSolid — flanges along a part of an edge', () => {
  const partWith = (flanges: AuthorSpec['flanges']) =>
    unwrap(authorPart({ thickness: 1, base: { length: 60, width: 40 }, flanges }));
  const half = { length: 12, width: 20, angleDeg: 90, rule, side: 'xmax' } as const;

  /** Distances from the ends of the bend line to the sides of the outline that it points at. */
  function endMargins({ pattern }: UnfoldResult): number[] {
    const outline = getBounds(pattern.outline);
    const [bendLine] = pattern.bendLines;
    if (bendLine === undefined) throw new Error('the pattern has no bend line');
    const bend = getBounds(bendLine.line);
    const alongY = bend.yMax - bend.yMin > bend.xMax - bend.xMin;
    const margins = alongY
      ? [bend.yMin - outline.yMin, outline.yMax - bend.yMax]
      : [bend.xMin - outline.xMin, outline.xMax - bend.xMax];
    return margins.sort((a, b) => a - b);
  }

  it.each([0, 5, 20])('puts the bend line of a flange at offset %s in its place', (offset) => {
    const part = partWith([{ ...half, id: 'f', offset }]);
    const authored = unwrap(unfold(part));
    const foreign = unwrap(unfoldForeignSolid(part.solid as Solid, { kFactor: rule.kFactor }));
    const [near, far] = endMargins(foreign);
    const [authoredNear, authoredFar] = endMargins(authored);
    expect(near).toBeCloseTo(authoredNear ?? NaN, 4);
    expect(far).toBeCloseTo(authoredFar ?? NaN, 4);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 4);
  });

  it('reads two flanges end to end as one bend', () => {
    const part = partWith([
      { ...half, id: 'a', offset: 0 },
      { ...half, id: 'b', offset: 20 },
    ]);
    const authored = unwrap(unfold(part));
    const foreign = unwrap(unfoldForeignSolid(part.solid as Solid, { kFactor: rule.kFactor }));
    expect(foreign.warnings).toEqual([]);
    expect(foreign.report.bends).toHaveLength(1);
    expect(endMargins(foreign)[1]).toBeCloseTo(0, 4);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 4);
  });

  it('does not count the gap in a bend with a notch', () => {
    const { solid } = partWith([{ ...half, id: 'f', width: 40 }]);
    using whole = solid as Solid;
    using notch = box(12, 6, 12, { at: [60, 20, 3] });
    using notched = unwrap(cut(whole, notch));
    const result = unwrap(unfoldForeignSolid(notched, { kFactor: 0.5 }));
    expect(faults(result)).toEqual([]);
    expect(result.report.bends).toHaveLength(1);
    expect(endMargins(result)[1]).toBeCloseTo(0, 4);
    // At K = 0.5 the neutral surface is the mid-surface, so the area is the volume over the thickness.
    expect(result.pattern.developedArea).toBeCloseTo(unwrap(measureVolume(notched)), 4);
  });
});

describe('unfoldForeignSolid — a panel in coplanar pieces', () => {
  const flat = () =>
    unwrap(authorPart({ thickness: 1, base: { length: 60, width: 40 }, flanges: [] }));

  function expectSameAsAuthored(part: SheetMetalPart): void {
    const authored = unwrap(unfold(part));
    const foreign = unwrap(unfoldForeignSolid(part.solid as Solid, { kFactor: rule.kFactor }));
    const outline = getBounds(authored.pattern.outline);
    const authoredSize = [outline.xMax - outline.xMin, outline.yMax - outline.yMin];
    const byLength = (sizes: number[]) => [...sizes].sort((a, b) => a - b);

    expect(faults(foreign)).toEqual([]);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 6);
    expect(foreign.report.bends).toHaveLength(authored.pattern.bendLines.length);
    const foreignSize = byLength(foreign.report.totalFlatSize);
    byLength(authoredSize).forEach((side, i) => {
      expect(foreignSize[i]).toBeCloseTo(side, 6);
    });
  }

  it.each(['xmin', 'ymax'] as const)('joins the lead of a jog on %s to the base', (side) => {
    expectSameAsAuthored(
      unwrap(jog(flat(), { region: 'base', side, position: 8, offsetHeight: 20, rule }))
    );
  });

  it('joins the first line of a contour flange to the base', () => {
    expectSameAsAuthored(
      unwrap(
        authorContourFlange(flat(), {
          id: 'step',
          side: 'xmax',
          rule,
          profile: [
            { kind: 'line', length: 10 },
            { kind: 'arc', radius: 2, angleDeg: 90, direction: 'up' },
            { kind: 'line', length: 20 },
            { kind: 'arc', radius: 2, angleDeg: 90, direction: 'down' },
            { kind: 'line', length: 15 },
          ],
        })
      )
    );
  });

  it('gives a bend between the pieces and a flange its two flats', () => {
    using left = box(30, 40, 1, { at: [15, 20, 0.5] });
    using right = box(30, 40, 1, { at: [45, 20, 0.5] });
    const { solid: bracket } = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'ymax' }],
      })
    );
    using whole = bracket as Solid;
    using cutter = box(60, 40, 1, { at: [30, 20, 0.5] });
    using flangeOnly = unwrap(cut(whole, cutter));
    using withLeft = unwrap(fuse(flangeOnly, left));
    using split = unwrap(fuse(withLeft, right));

    const expected = unwrap(unfoldForeignSolid(whole, { kFactor: rule.kFactor }));
    const result = unwrap(unfoldForeignSolid(split, { kFactor: rule.kFactor }));
    expect(faults(result)).toEqual([]);
    expect(result.report.bends).toHaveLength(1);
    expect(result.pattern.developedArea).toBeCloseTo(expected.pattern.developedArea, 6);
  });

  it('joins a panel that has a seam on one side only', () => {
    using lower = box(60, 40, 0.5, { at: [30, 20, 0.25] });
    using left = box(30, 40, 0.5, { at: [15, 20, 0.75] });
    using right = box(30, 40, 0.5, { at: [45, 20, 0.75] });
    using half = unwrap(fuse(lower, left));
    using panel = unwrap(fuse(half, right)) as Solid;
    const result = unwrap(unfoldForeignSolid(panel, { kFactor: 0.5 }));
    expect(result.warnings).toEqual([]);
    expect(result.pattern.developedArea).toBeCloseTo(2400, 6);
    expect(result.report.totalFlatSize.map((side) => Math.round(side))).toEqual(
      expect.arrayContaining([60, 40])
    );
  });

  it('adds the angles of a bend with a seam through both sides', () => {
    using scope = new DisposalScope();
    const { solid } = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'ymax' }],
      })
    );
    const whole = scope.register(solid as Solid);
    const { axisOrigin } = fitCylinder(cylindricalFace(whole) as Face) ?? {};
    const [, y, z] = axisOrigin ?? [0, 0, 0];
    const corner = scope.register(
      unwrap(
        polygon([
          [-10, y, z],
          [-10, y + 4, z - 4],
          [-10, y + 4, z],
        ])
      )
    );
    const wedge = scope.register(unwrap(extrude(corner, [80, 0, 0])));
    const half = scope.register(unwrap(intersect(whole, wedge)));
    const rest = scope.register(unwrap(cut(whole, wedge)));
    const split = scope.register<Solid>(unwrap(fuse(rest, half)));

    const expected = unwrap(unfoldForeignSolid(whole, { kFactor: rule.kFactor }));
    const result = unwrap(unfoldForeignSolid(split, { kFactor: rule.kFactor }));
    expect(getFaces(split).length).toBeGreaterThan(getFaces(whole).length);
    expect(faults(result)).toEqual([]);
    expect(result.report.bends.map(({ angleDeg }) => angleDeg)).toEqual([expect.closeTo(90, 6)]);
    expect(result.pattern.developedArea).toBeCloseTo(expected.pattern.developedArea, 6);
  });

  it('does not count an angle twice when the seam runs across the bend', () => {
    using scope = new DisposalScope();
    const { solid } = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'ymax' }],
      })
    );
    const whole = scope.register(solid as Solid);
    const { axisOrigin } = fitCylinder(cylindricalFace(whole) as Face) ?? {};
    const [, y, z] = axisOrigin ?? [0, 0, 0];
    const outer = rule.innerRadius + 1;
    const corner = scope.register(
      unwrap(
        polygon([
          [-2, y, z - 4],
          [62, y + outer, z - 4],
          [62, y + outer + 2, z - 4],
          [-2, y + outer + 2, z - 4],
        ])
      )
    );
    const wedge = scope.register(unwrap(extrude(corner, [0, 0, 4])));
    const half = scope.register(unwrap(intersect(whole, wedge)));
    const rest = scope.register(unwrap(cut(whole, wedge)));
    const split = scope.register<Solid>(unwrap(fuse(rest, half)));
    const cylinders = getFaces<'3D'>(split).filter((f) => unwrap(getSurfaceType(f)) === 'CYLINDRE');
    expect(cylinders).toHaveLength(4);

    const result = unwrap(unfoldForeignSolid(split, { kFactor: rule.kFactor }));
    expect(faults(result)).toEqual([]);
    expect(result.report.bends.map(({ angleDeg }) => angleDeg)).toEqual([expect.closeTo(90, 6)]);
  });

  it.each(['outer', 'inner'] as const)('joins a bend that has a seam on its %s side', (seamed) => {
    using scope = new DisposalScope();
    const { solid } = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'ymax' }],
      })
    );
    const whole = scope.register(solid as Solid);
    const { axisOrigin } = fitCylinder(cylindricalFace(whole) as Face) ?? {};
    const [, y, z] = axisOrigin ?? [0, 0, 0];
    const middle = scope.register(cylinder(2.5, 80, { at: [-10, y, z], axis: [1, 0, 0] }));
    const half = (x: number): Solid => {
      const corner = scope.register(box(30, 3, 3, { at: [x, y + 1.5, z - 1.5] }));
      const bend = scope.register(unwrap(intersect(whole, corner)));
      const apply = seamed === 'outer' ? cut : intersect;
      return scope.register(unwrap(apply<Solid>(bend, middle)));
    };
    const [left, right] = [half(15), half(45)];
    const rest = scope.register(unwrap(cutAll(whole, [left, right])));
    const withLeft = scope.register(unwrap(fuse(rest, left)));
    const split = scope.register(unwrap(fuse<Solid>(withLeft, right)));
    const cylinders = getFaces<'3D'>(split).filter((f) => unwrap(getSurfaceType(f)) === 'CYLINDRE');
    expect(cylinders).toHaveLength(3);

    const expected = unwrap(unfoldForeignSolid(whole, { kFactor: rule.kFactor }));
    const result = unwrap(unfoldForeignSolid(split, { kFactor: rule.kFactor }));
    expect(faults(result)).toEqual([]);
    expect(result.report.bends).toHaveLength(1);
    expect(result.pattern.developedArea).toBeCloseTo(expected.pattern.developedArea, 6);
  });

  it('keeps a panel that a rib divides on one side', () => {
    using base = box(60, 40, 1, { at: [30, 20, 0.5] });
    using rib = box(4, 40, 4, { at: [30, 20, 3] });
    using ribbed = unwrap(fuse(base, rib)) as Solid;
    const result = unwrap(unfoldForeignSolid(ribbed, { kFactor: 0.5 }));
    const [fault, ...others] = faults(result);
    expect(others).toEqual([]);
    expect(fault?.message).toContain('% of the material of the part');
    expect(result.pattern.developedArea).toBeCloseTo((60 * 40 + 56 * 40) / 2, 6);
  });
});

describe('unfoldForeignSolid — developed area of a partial layout', () => {
  it('does not read the web between two slots as the sheet', () => {
    const part = unwrap(
      authorPart({
        thickness: 2,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'xmax' }],
      })
    );
    const slotted = unwrap(
      addCutouts(
        part,
        [17, 20.5, 24].map((y) => ({
          kind: 'slot',
          region: 'base',
          x: 30,
          y,
          length: 20,
          width: 2.5,
        }))
      )
    );
    const authored = unwrap(unfold(slotted));
    const foreign = unwrap(unfoldForeignSolid(slotted.solid as Solid, { kFactor: rule.kFactor }));
    expect(faults(foreign)).toEqual([]);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 6);
  });

  it('counts only the root when a bend axis crosses the flats', () => {
    using hat = flangedCup();
    const result = unwrap(unfoldForeignSolid(hat, { kFactor: 0.5 }));
    expect(result.report.bends).toHaveLength(0);
    expect(result.report.totalFlatSize[0]).toBeCloseTo(30, 6);
    // The annular flange (outer radius 15) is the only flat in the layout.
    const [outerSide, innerSide] = [10, 9].map((r) => Math.PI * (15 ** 2 - r ** 2));
    expect(result.pattern.developedArea).toBeCloseTo(((outerSide ?? 0) + (innerSide ?? 0)) / 2, 4);
  });

  it('leaves out a panel that no bend reaches, and says so', () => {
    using floor = box(40, 30, 1);
    using wall = box(1, 30, 20, { at: [0.5, 15, 11] });
    using corner = unwrap(fuse(floor, wall));
    const result = unwrap(unfoldForeignSolid(corner, { kFactor: 0.5 }));
    // The floor is 40 × 30 below and 39 × 30 above, where the wall stands on it.
    expect(result.pattern.developedArea).toBeCloseTo((1200 + 1170) / 2, 6);
    expect(faults(result).map((warning) => warning.code)).toEqual(['DETECTION_INCOMPLETE']);
    expect(faults(result)[0]?.message).toMatch(/left out of the layout/);
  });

  it('does not call the bend of a left-out group a seam', () => {
    using plate = box(100, 100, 1);
    const { solid } = unwrap(
      authorPart({
        thickness: 1,
        base: { length: 40, width: 30 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'ymax' }],
      })
    );
    using bracket = solid as Solid;
    using upright = rotate(bracket, 90, { axis: [1, 0, 0] });
    using standing = translate(upright, [20, 50, 1]);
    using welded = unwrap(fuse(plate, standing));

    const result = unwrap(unfoldForeignSolid(welded, { kFactor: rule.kFactor }));
    expect(result.report.bends).toHaveLength(0);
    expect(faults(result).map((warning) => warning.message)).toEqual([
      expect.stringMatching(/^no bend joins flat-\d+ .* left out of the layout/),
      expect.stringMatching(/^no bend joins flat-\d+ .* left out of the layout/),
    ]);
  });

  it.each([1, 3])('does not read a 1 wide slot as the sheet at thickness %s', (thickness) => {
    const part = unwrap(
      authorPart({
        thickness,
        base: { length: 60, width: 40 },
        flanges: [{ id: 'f', length: 20, angleDeg: 90, rule, side: 'xmax' }],
      })
    );
    const slotted = unwrap(
      addCutouts(part, [{ kind: 'slot', region: 'base', x: 30, y: 20, length: 20, width: 1 }])
    );
    const authored = unwrap(unfold(slotted));
    const foreign = unwrap(unfoldForeignSolid(slotted.solid as Solid, { kFactor: rule.kFactor }));
    expect(faults(foreign)).toEqual([]);
    expect(foreign.pattern.developedArea).toBeCloseTo(authored.pattern.developedArea, 6);
  });
});

describe('unfoldForeignSolid — a short closed profile', () => {
  it.each([5, 3])('reads the sheet and not the end cap of a tube %s long', (length) => {
    using scope = new DisposalScope();
    const prism = (radius: number, corner: number) => {
      const sharp = scope.register(
        drawPolysides(radius, 6).sketchOnPlane('XY').extrude(length) as Solid
      );
      const corners = getEdges(sharp).filter(
        (edge) => Math.abs(curveStartPoint(edge)[2] - curveEndPoint(edge)[2]) > 1
      );
      return scope.register(unwrap(fillet(sharp, corners, corner)));
    };
    const outer = prism(104, 3);
    const inner = prism(104 - 1 / Math.cos(Math.PI / 6), 2);
    const tube = scope.register(unwrap(cut(outer, inner)));
    const flat = 104 - 2 * 3 * Math.tan(Math.PI / 6);
    const bend = (Math.PI / 3) * 2.5;
    const result = unwrap(unfoldForeignSolid(tube, { kFactor: 0.5 }));
    const [long, short] = [...result.report.totalFlatSize].sort((a, b) => b - a);
    expect(short).toBeCloseTo(length, 6);
    expect(long).toBeCloseTo(6 * flat + 5 * bend, 6);
    expect(faults(result).map((w) => w.code)).toEqual(['SEAM_CUT']);
  });

  function frameWithThinBars(depth: number): UnfoldResult {
    using block = box(100, 100, depth);
    using opening = box(98, 98, 10, { at: [50, 50, 0] });
    using frame = unwrap(cut(block, opening));
    return unwrap(unfoldForeignSolid(frame, { kFactor: 0.5 }));
  }

  it.each([1, 2])('reads a frame with bars 1 wide at thickness %s', (thickness) => {
    const result = frameWithThinBars(thickness);
    expect(result.pattern.developedArea).toBeCloseTo(396, 6);
    expect(faults(result)).toEqual([]);
  });

  it('says that the other bars of a deep frame are not in the pattern', () => {
    const messages = faults(frameWithThinBars(5)).map((w) => w.message);
    expect(messages).toHaveLength(3);
    expect(messages.every((m) => m.includes('it is left out of the layout'))).toBe(true);
  });
});

describe('unfoldForeignSolid — a panel with more than one thickness', () => {
  it('says that one half of a plate is thicker', () => {
    using thin = box(30, 40, 1);
    using thick = box(30, 40, 1.5, { at: [45, 20, 0.75] });
    using plate = unwrap(fuse(thin, thick));
    const [fault, ...others] = faults(unwrap(unfoldForeignSolid(plate, { kFactor: 0.5 })));
    expect(others).toEqual([]);
    expect(fault?.message).toContain('1.500 thick in one part, and the sheet thickness is 1.000');
  });

  function plateWith(pad: number): UnfoldResult {
    using scope = new DisposalScope();
    const plate = scope.register(box(40, 30, 1));
    const block = scope.register(box(10, 10, pad, { at: [20, 15, 1 + pad / 2] }));
    const solid = scope.register(unwrap(fuse(plate, block)));
    return unwrap(unfoldForeignSolid(solid, { kFactor: 0.5 }));
  }

  it('does not take the thickness from many small pockets', () => {
    using scope = new DisposalScope();
    const plate = scope.register(box(40, 40, 1, { at: [20, 20, 0.5] }));
    const tools = [5, 15, 25].flatMap((x) =>
      [5, 15, 25].map((y) => scope.register(box(2, 2, 2, { at: [x, y, 1.2] })))
    );
    const pocketed = scope.register(unwrap(cutAll(plate, tools)));
    const { pattern } = unwrap(unfoldForeignSolid(pocketed));
    expect(pattern.developedArea).toBeGreaterThan(1580);
  });

  it('does not take the thickness from grooves that get most of the sample points', () => {
    using scope = new DisposalScope();
    const plate = scope.register(box(40, 30, 1, { at: [20, 15, 0.5] }));
    const tools = [5, 15, 25, 35].map((x) => scope.register(box(1, 40, 2, { at: [x, 15, 1.25] })));
    const grooved = scope.register(unwrap(cutAll(plate, tools)));
    const { pattern } = unwrap(unfoldForeignSolid(grooved));
    expect(pattern.developedArea).toBeGreaterThan(1130);
  });

  it('does not take the thickness from pockets that get all of the sample points', () => {
    using scope = new DisposalScope();
    const plate = scope.register(box(40, 40, 1, { at: [20, 20, 0.5] }));
    const rows = [5, 15, 25, 35];
    const centers = [...rows.flatMap((x) => rows.map((y) => [x, y] as const)), [20, 20] as const];
    const tools = centers.map(([x, y]) => scope.register(box(2, 2, 0.8, { at: [x, y, 0.6] })));
    const pocketed = scope.register(unwrap(cutAll(plate, tools)));
    const result = unwrap(unfoldForeignSolid(pocketed));
    expect(result.pattern.developedArea).toBeGreaterThan(1560);
    expect(faults(result).map(({ code }) => code)).toContain('DETECTION_INCOMPLETE');
  });

  it('takes the thickness that gives the most material when none gives all of it', () => {
    using scope = new DisposalScope();
    const block = scope.register(box(100, 100, 2, { at: [50, 50, 1] }));
    const opening = scope.register(box(98, 98, 4, { at: [50, 50, 1] }));
    const frame = scope.register(unwrap(cut(block, opening)));
    const upright = scope.register(box(0.5, 20, 10, { at: [0.5, 50, 7] }));
    const part = scope.register(unwrap(fuse(frame, upright)));
    const { report, warnings } = unwrap(unfoldForeignSolid(part));
    expect(report.totalFlatSize).toEqual([expect.closeTo(100, 6), expect.closeTo(100, 6)]);
    expect(warnings.map(({ code }) => code)).toContain('DETECTION_INCOMPLETE');
  });

  it.each([0.4, 0.75])('does not take the thickness from a pocket %d deep', (deep) => {
    using plate = box(40, 30, 1, { at: [20, 15, 0.5] });
    using tool = box(10, 10, deep, { at: [20, 15, 1 - deep / 2] });
    using pocketed = unwrap(cut(plate, tool)) as Solid;
    const result = unwrap(unfoldForeignSolid(pocketed, { kFactor: 0.5 }));
    expect(result.report.bends).toHaveLength(0);
    expect(result.pattern.developedArea).toBeGreaterThan(1140);
    expect(faults(result).map((warning) => warning.code)).toEqual(['DETECTION_INCOMPLETE']);
  });

  it('says that the pattern does not show a thin pad', () => {
    const [fault, ...others] = plateWith(0.4).warnings;
    expect(others).toEqual([]);
    expect(fault?.code).toBe('DETECTION_INCOMPLETE');
    expect(fault?.message).toContain('1.400 thick in one part, and the sheet thickness is 1.000');
  });
});

describe('unfoldForeignSolid — panel-sized faces at another thickness', () => {
  function onBase(wall: Solid): Solid {
    using base = box(140, 60, 1);
    using placed = translate(wall, [20, 20, 1]);
    return unwrap(fuse(base, placed));
  }

  function wallWarnings(solid: Solid): string[] {
    return unwrap(unfoldForeignSolid(solid, { kFactor: 0.5 }))
      .warnings.map((w) => w.message)
      .filter((m) => m.includes('panel-sized planar face'));
  }

  it('gives a slotted wall the same warning as a plain one', () => {
    using plain = box(100, 3, 40);
    using scope = new DisposalScope();
    const slots = Array.from({ length: 10 }, (_, i) =>
      scope.register(box(80, 5, 1, { at: [50, 1.5, 4 + 3.5 * i] }))
    );
    using slotted = unwrap(cutAll(plain, slots)) as Solid;
    using plainPart = onBase(plain);
    using slottedPart = onBase(slotted);

    const expected = wallWarnings(plainPart);
    expect(expected).toHaveLength(2);
    expect(expected[0]).toContain('(100.0×40.0)');
    expect(wallWarnings(slottedPart)).toEqual(expected);
  });

  it('gives a wall in narrow pieces the same warning as a plain one', () => {
    using scope = new DisposalScope();
    using plain = box(60, 3, 40);
    using plainPart = onBase(plain);
    const pieces = Array.from({ length: 30 }, (_, i) =>
      scope.register(box(2, 3, 40, { at: [21 + 2 * i, 21.5, 21] }))
    );
    const divided = pieces.reduce<Solid>(
      (part, piece) => scope.register(unwrap(fuse(part, piece, { simplify: false }))),
      scope.register(box(140, 60, 1, { at: [70, 30, 0.5] }))
    );
    const expected = wallWarnings(plainPart);
    expect(expected).toHaveLength(2);
    expect(wallWarnings(divided)).toEqual(expected);
  });

  it('warns about a frame whose bars are as thin as the sheet', () => {
    using block = box(100, 3, 100);
    using opening = box(98, 5, 98, { at: [50, 1.5, 50] });
    using frame = unwrap(cut(block, opening)) as Solid;
    using part = onBase(frame);
    const [fault, ...others] = faults(unwrap(unfoldForeignSolid(part, { kFactor: 0.5 })));
    expect(others).toEqual([]);
    expect(fault?.message).toContain('the pattern has 86.0% of the material of the part');
  });

  it('gives a wall with many narrow slots the same warning as a plain one', () => {
    using plain = box(100, 3, 40);
    using scope = new DisposalScope();
    const slots = Array.from({ length: 20 }, (_, i) =>
      scope.register(box(80, 5, 1, { at: [50, 1.5, 2 + 1.9 * i] }))
    );
    using slotted = unwrap(cutAll(plain, slots)) as Solid;
    using plainPart = onBase(plain);
    using slottedPart = onBase(slotted);
    expect(wallWarnings(slottedPart)).toEqual(wallWarnings(plainPart));
  });

  it('gives a wall that is almost all slots the same warning as a plain one', () => {
    using plain = box(100, 3, 40);
    using scope = new DisposalScope();
    const slots = Array.from({ length: 20 }, (_, i) =>
      scope.register(box(99, 5, 1.9, { at: [50, 1.5, 1 + 2 * i] }))
    );
    using slotted = unwrap(cutAll(plain, slots)) as Solid;
    using plainPart = onBase(plain);
    using slottedPart = onBase(slotted);
    expect(wallWarnings(slottedPart)).toEqual(wallWarnings(plainPart));
  });

  it('keeps the open ends of a closed tube quiet', () => {
    using outer = box(60, 60, 100);
    using inner = box(58, 58, 100, { at: [30, 30, 50] });
    using tube = unwrap(cut(outer, inner)) as Solid;
    expect(wallWarnings(tube)).toEqual([]);
  });

  it('keeps the open ends quiet when one has a hole drilled in it', () => {
    using outer = box(60, 60, 100);
    using inner = box(58, 58, 100, { at: [30, 30, 50] });
    using tube = unwrap(cut(outer, inner)) as Solid;
    using drill = cylinder(0.3, 2, { at: [30, 0.5, 98] });
    using drilled = unwrap(cut(tube, drill));
    expect(wallWarnings(drilled)).toEqual([]);
  });
});

describe('unfoldForeignSolid — a cylinder that does not go through the sheet', () => {
  it('keeps the warning for a boss on one face of a plate', () => {
    using scope = new DisposalScope();
    const plate = scope.register(box(40, 30, 1));
    const boss = scope.register(cylinder(1, 1, { at: [20, 15, 1], axis: [0, 0, 1] }));
    const solid = scope.register(unwrap(fuse(plate, boss)));

    const foreign = unfoldForeignSolid(solid, { kFactor: 0.5 });
    expect(foreign.ok).toBe(true);
    if (!foreign.ok) return;
    const codes = (foreign.value.warnings ?? []).map((w) => w.code);
    expect(codes).toContain('DETECTION_INCOMPLETE');
  });
});

describe('unfoldForeignSolid — bend-direction detection', () => {
  it('detects a down-fold flange as direction "down"', () => {
    const part = authorPart({
      thickness: 1,
      base: { length: 30, width: 12 },
      flanges: [{ id: 'f1', length: 16, angleDeg: 90, rule, direction: 'down' }],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const foreign = unfoldForeignSolid(part.value.solid as Solid, { kFactor: 0.5 });
    expect(foreign.ok).toBe(true);
    if (!foreign.ok) return;
    expect(foreign.value.report.bends).toHaveLength(1);
    expect(foreign.value.report.bends[0]?.direction).toBe('down');
  });

  it('detects an up-fold flange as direction "up"', () => {
    const part = authorPart({
      thickness: 1,
      base: { length: 30, width: 12 },
      flanges: [{ id: 'f1', length: 16, angleDeg: 90, rule, direction: 'up' }],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const foreign = unfoldForeignSolid(part.value.solid as Solid, { kFactor: 0.5 });
    expect(foreign.ok).toBe(true);
    if (!foreign.ok) return;
    expect(foreign.value.report.bends[0]?.direction).toBe('up');
  });
});

describe('unfoldForeignSolid — honest scope (no silently-wrong answer)', () => {
  it('unfolds a plain box to a single bend-free panel (no spurious geometry)', () => {
    const b = box(20, 20, 2);
    const result = unfoldForeignSolid(b, { kFactor: 0.5 });
    // A plain box pairs its top/bottom into a single flat and has no bends — a
    // single unfolded panel with no bends and no spurious geometry.
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.bends).toHaveLength(0);
    expect(result.value.pattern.bendLines).toHaveLength(0);
  });

  it('warns instead of throwing when a bend axis crosses its flats (a flanged cup)', () => {
    using hat = flangedCup();
    const result = unfoldForeignSolid(hat, { kFactor: 0.5 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.bends).toHaveLength(0);
    expect(
      result.value.warnings.some(
        (w) => w.code === 'DETECTION_INCOMPLETE' && w.message.includes('left out of the layout')
      )
    ).toBe(true);
  });

  it('warns about a narrow frame that no bend joins to the plate', () => {
    using plate = box(140, 140, 2);
    using panel = box(100, 2, 100, { at: [70, 70, 52] });
    using opening = box(94, 2, 94, { at: [70, 70, 52] });
    using frame = unwrap(cut(panel, opening));
    using part = unwrap(fuse(plate, frame)) as Solid;

    const result = unwrap(unfoldForeignSolid(part, { kFactor: 0.5 }));
    expect(faults(result).map((w) => w.message)).toEqual([
      expect.stringContaining('(100.0×100.0) to flat-0; it is left out of the layout'),
    ]);
  });

  it('errors clearly on a bare sphere (no planar panels)', () => {
    const sph = sphere(5, { at: [0, 0, 0] });
    const result = unfoldForeignSolid(sph, { kFactor: 0.5 });
    // A sphere has no planar panels: the unfold fails clearly rather than inventing
    // a flat pattern.
    expect(result.ok).toBe(false);
  });

  it('warns UNSUPPORTED_FACE (does not silently mis-unfold) on a non-cylindrical curved face', () => {
    // A normal bend part with a sphere fused on: SPHERE faces appear alongside the
    // planar panels and cylindrical bend. The unfold succeeds for the recognised
    // structure but flags each unrecognised face rather than mis-developing it.
    const part = authorPart({
      thickness: 1,
      base: { length: 40, width: 20 },
      flanges: [{ id: 'f1', length: 15, angleDeg: 90, rule }],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const dome = translate(sphere(3, { at: [0, 0, 0] }), [20, 10, 0.5]);
    const fused = fuse(part.value.solid as Solid, dome);
    expect(fused.ok).toBe(true);
    if (!fused.ok) return;

    const result = unfoldForeignSolid(fused.value, { kFactor: 0.5 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The dedicated code lets a caller dispatch programmatically (not parse messages).
    expect(result.value.warnings.some((w) => w.code === 'UNSUPPORTED_FACE')).toBe(true);
    // It's a supported-class limit, not a corrupt B-rep.
    expect(result.value.warnings.some((w) => w.code === 'INVALID_SOLID')).toBe(false);
  });
});

describe('fromSolid facade', () => {
  it('detects and unfolds via the fluent facade', () => {
    const part = authorPart({
      thickness: 1,
      base: { length: 30, width: 10 },
      flanges: [{ id: 'f1', length: 20, angleDeg: 90, rule }],
    });
    expect(part.ok).toBe(true);
    if (!part.ok) return;
    const result = fromSolid(part.value.solid as Solid)
      .kFactor(0.5)
      .unfold();
    expect(result.report.bends).toHaveLength(1);
    expect(result.pattern.developedArea).toBeGreaterThan(0);
  });
});
