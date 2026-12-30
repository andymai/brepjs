/* eslint-disable @typescript-eslint/no-non-null-assertion -- test array indexing */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initKernel } from './setup.js';
import { shouldSkipSuite, skipIfDiverges } from './helpers/kernelDivergences.js';
import {
  box,
  colorFaces,
  cylinder,
  drawRoundedRectangle,
  findFacesByTag,
  getFaceColor,
  isSolid,
  isValid,
  getFaces,
  getBounds,
  measureVolume,
  normalAt,
  isOk,
  isErr,
  unwrap,
  unwrapErr,
  draft,
  tagFaces,
  vecDot,
} from '@/index.js';
import { getDisposalStats } from '@/core/disposal.js';
import { getKernel } from '@/kernel/index.js';
import type { KernelShape } from '@/kernel/types.js';
import type { Face, Solid } from '@/core/shapeTypes.js';
import type { ValidSolid } from '@/core/validityTypes.js';
import { faceFinder } from '@/query/finderFns.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

/**
 * Helper: find faces of a box whose outward normal is parallel to a given axis.
 */
function findFacesByNormal(solid: Solid, axis: 'X' | 'Y'): Face[] {
  const finder = faceFinder().parallelTo(axis === 'X' ? [1, 0, 0] : [0, 1, 0]);
  return finder.findAll(solid);
}

describe('draft', () => {
  // ------------------------------------------------------------------
  // Kernel-independent validation tests (no kernel draft call needed)
  // ------------------------------------------------------------------

  describe('validation', () => {
    it('returns error for zero angle', () => {
      const b = box(10, 10, 10);
      const faces = getFaces(b);
      const result = draft(b, [faces[0]!], {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: 0,
      });
      expect(isErr(result)).toBe(true);
      expect(unwrapErr(result).code).toBe('DRAFT_INVALID_ANGLE');
    });

    it('returns error for angle >= 90', () => {
      const b = box(10, 10, 10);
      const faces = getFaces(b);
      const result = draft(b, [faces[0]!], {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: 90,
      });
      expect(isErr(result)).toBe(true);
      expect(unwrapErr(result).code).toBe('DRAFT_INVALID_ANGLE');
    });

    it('returns error for empty faces array', () => {
      const b = box(10, 10, 10);
      const result = draft(b, [], {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: 5,
      });
      expect(isErr(result)).toBe(true);
      expect(unwrapErr(result).code).toBe('DRAFT_NO_FACES');
    });

    it.each([90, -95, NaN])('returns error when the callback returns %d for one face', (bad) => {
      const b = box(10, 10, 10);
      const faces = [...findFacesByNormal(b, 'X'), ...findFacesByNormal(b, 'Y')];
      const result = draft(b, faces, {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: (f) => (f === faces[0] ? bad : 5),
      });
      expect(unwrapErr(result).code).toBe('DRAFT_INVALID_ANGLE');
    });

    it('returns error when callback returns null for all faces', () => {
      const b = box(10, 10, 10);
      const faces = getFaces(b);
      const result = draft(b, faces, {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: () => null,
      });
      expect(isErr(result)).toBe(true);
      expect(unwrapErr(result).code).toBe('DRAFT_NO_FACES');
    });
  });

  // ------------------------------------------------------------------
  // Operational tests — brepkit only (OCCT needs WASM rebuild)
  // ------------------------------------------------------------------

  describe('brepkit operations', () => {
    it.skipIf(shouldSkipSuite('draftFns.brepkitUniform'))(
      'applies uniform draft to side faces of a box',
      () => {
        const b = box(10, 10, 10);
        const sideFaces = findFacesByNormal(b, 'X');
        expect(sideFaces.length).toBeGreaterThan(0);

        const result = draft(b, sideFaces, {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: 5,
        });

        expect(isOk(result)).toBe(true);
        const solid = unwrap(result);
        expect(isSolid(solid)).toBe(true);
        const vol = unwrap(measureVolume(solid));
        expect(vol).toBeGreaterThan(0);
      }
    );

    it.skipIf(shouldSkipSuite('draftFns.brepkitCallback'))(
      'applies uniform-angle callback draft',
      () => {
        const b = box(10, 10, 10);
        const sideFaces = findFacesByNormal(b, 'X');

        // Callback that returns the same angle for all faces (supported by brepkit)
        const result = draft(b, sideFaces, {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: () => 5,
        });

        expect(isOk(result)).toBe(true);
        const solid = unwrap(result);
        expect(isSolid(solid)).toBe(true);
      }
    );

    it.skipIf(shouldSkipSuite('draftFns.brepkitCallback'))(
      'leaves a face as it is when the callback returns 0 or null for it',
      () => {
        const b = box(10, 10, 10);
        const faces = [...findFacesByNormal(b, 'X'), ...findFacesByNormal(b, 'Y')];
        const volume = (skip: 0 | null): number => {
          const angle = (f: Face): number | null => (f === faces[0] ? skip : 5);
          const drafted = draft(b, faces, {
            pullDirection: [0, 0, 1],
            neutralPlane: [0, 0, 0],
            angle,
          });
          return unwrap(measureVolume(unwrap(drafted)));
        };
        expect(volume(0)).toBeCloseTo(volume(null), 6);
        expect(volume(0)).not.toBeCloseTo(1000, 0);
      }
    );

    it.skipIf(shouldSkipSuite('draftFns.brepkitMultiAngle'))(
      'rejects multi-angle callback draft',
      () => {
        const b = box(10, 10, 10);
        const xFaces = findFacesByNormal(b, 'X');
        const yFaces = findFacesByNormal(b, 'Y');
        const allSideFaces = [...xFaces, ...yFaces];

        // Brepkit does not support multiple distinct angles in a single draft call
        const result = draft(b, allSideFaces, {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: (face) => {
            if (xFaces.includes(face)) return 5;
            if (yFaces.includes(face)) return 3;
            return null;
          },
        });

        expect(isErr(result)).toBe(true);
        expect(unwrapErr(result).message).toMatch(/multiple distinct angles/);
      }
    );

    it.skipIf(shouldSkipSuite('draftFns.brepkitFinderFn'))(
      'works with FinderFn face selection',
      () => {
        const b = box(10, 10, 10);
        const result = draft(b, (f) => f.parallelTo([1, 0, 0]), {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: 3,
        });
        expect(isOk(result)).toBe(true);
      }
    );

    it.skipIf(shouldSkipSuite('draftFns.brepkitNegativeAngle'))(
      'accepts negative angle (taper inward)',
      () => {
        const b = box(10, 10, 10);
        const sideFaces = findFacesByNormal(b, 'X');
        const result = draft(b, sideFaces, {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: -5,
        });
        expect(isOk(result)).toBe(true);
      }
    );
  });

  // ------------------------------------------------------------------
  // Neutral plane and several faces in one draft. A face pivots about the
  // line where it meets the neutral plane, so a 10 mm cube whose sides draft
  // by α keeps a (10 - 2·z·tan α) square section at height z above it.
  // ------------------------------------------------------------------

  describe('metadata', () => {
    const upright = (face: Face) => Math.abs(normalAt(face)[2]) < 0.5;
    const taper = (part: ValidSolid, faces: Face[]) =>
      unwrap(draft(part, faces, { pullDirection: [0, 0, 1], neutralPlane: [0, 0, 0], angle: 5 }));

    it('keeps the tag and the color of a tilted face', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.neutralPlane');
      using part = box(10, 10, 10);
      const side = findFacesByNormal(part, 'X').slice(0, 1);
      const neighbour = findFacesByNormal(part, 'Y').slice(0, 1);
      tagFaces(part, side, 'drafted');
      tagFaces(part, neighbour, 'neighbour');
      colorFaces(part, side, '#ff0000');
      using result = taper(part, side);

      const drafted = findFacesByTag(result, 'drafted');
      expect(drafted).toHaveLength(1);
      expect(Math.abs(normalAt(drafted[0] as Face)[2])).toBeCloseTo(Math.sin(Math.PI / 36), 6);
      expect(getFaces(result).filter((f) => getFaceColor(result, f))).toHaveLength(1);
      expect(getFaceColor(result, drafted[0]!)).toBeDefined();
      expect(findFacesByTag(result, 'neighbour')).toHaveLength(1);
    });

    it('keeps the tag of each side when all sides tilt', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.neutralPlane');
      using part = box(10, 10, 10);
      const sides = getFaces(part).filter(upright);
      sides.forEach((face, i) => tagFaces(part, [face], `side ${i}`));
      using result = taper(part, sides);
      sides.forEach((face, i) => {
        const [tilted, ...others] = findFacesByTag(result, `side ${i}`);
        expect(others).toHaveLength(0);
        expect(vecDot(normalAt(tilted as Face), normalAt(face))).toBeCloseTo(
          Math.cos(Math.PI / 36),
          6
        );
      });
    });

    it('keeps the tag of the round side of a cylinder', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.neutralPlane');
      using part = cylinder(5, 10);
      const round = getFaces(part).filter(upright);
      tagFaces(part, round, 'round');
      using result = taper(part, round);
      expect(findFacesByTag(result, 'round')).toHaveLength(1);
    });
  });

  describe('neutral plane and several faces', () => {
    const tan = (deg: number) => Math.tan((deg * Math.PI) / 180);

    it('pivots about a neutral plane off z = 0', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.neutralPlane');
      using raised = box(10, 10, 10, { at: [5, 5, 105] });
      const side = faceFinder()
        .parallelTo([1, 0, 0])
        .when((f) => getBounds(f).xMin > 5)
        .findAll(raised);
      using drafted = unwrap(
        draft(raised, side, { pullDirection: [0, 0, 1], neutralPlane: [0, 0, 100], angle: 5 })
      );
      expect(unwrap(measureVolume(drafted))).toBeCloseTo(1000 - 500 * tan(5), 6);
    });

    it('drafts every side of a box in one operation', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.neutralPlane');
      using b = box(10, 10, 10);
      const sides = [...findFacesByNormal(b, 'X'), ...findFacesByNormal(b, 'Y')];
      using drafted = unwrap(
        draft(b, sides, { pullDirection: [0, 0, 1], neutralPlane: [0, 0, 0], angle: 5 })
      );
      const t = tan(5);
      expect(unwrap(measureVolume(drafted))).toBeCloseTo(1000 - 2000 * t + (4000 / 3) * t * t, 6);
    });

    it('drafts each face at its own angle', (ctx) => {
      skipIfDiverges(ctx, 'draftFns.perFaceAngles');
      using b = box(10, 10, 10);
      const xFaces = findFacesByNormal(b, 'X');
      const yFaces = findFacesByNormal(b, 'Y');
      using drafted = unwrap(
        draft(b, [...xFaces, ...yFaces], {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: (face) => (xFaces.includes(face) ? 5 : 3),
        })
      );
      // ∫ (10 - 2z·tan 5°)(10 - 2z·tan 3°) dz over 0..10
      const [a, c] = [tan(5), tan(3)];
      expect(unwrap(measureVolume(drafted))).toBeCloseTo(
        1000 - 1000 * (a + c) + (4000 / 3) * a * c,
        6
      );
    });
  });

  // ------------------------------------------------------------------
  // Tangent sides tilt together. At a height of 15, a tilt of 4 degrees moves
  // a side by 1.05, which is wider than a corner radius of 1.
  // ------------------------------------------------------------------

  describe.skipIf(shouldSkipSuite('draftFns.roundedCorners'))('rounded corners', () => {
    const roundedPlate = (cornerRadius: number) => {
      using profile = drawRoundedRectangle(22, 16, cornerRadius);
      return profile.sketchOnPlane('XY', 0).extrude(15) as ValidSolid;
    };
    const draftOneSide = (plate: ValidSolid) =>
      draft(plate, [getFaces(plate)[0]!], {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: 4,
      });

    it('returns an error when the tilt is wider than the corner radius', () => {
      using plate = roundedPlate(1);
      const error = unwrapErr(draftOneSide(plate));
      expect(error.code).toBe('DRAFT_FAILED');
      expect(error.message).toMatch(/smaller angle or a larger corner radius/);
    });

    it('disposes the result that is not valid', () => {
      using plate = roundedPlate(1);
      // The first draft fills the topology cache of the plate.
      draftOneSide(plate);
      const liveHandles = getDisposalStats().liveHandles;
      expect(isErr(draftOneSide(plate))).toBe(true);
      expect(getDisposalStats().liveHandles).toBe(liveHandles);
    });

    it('drafts a corner that is wider than the tilt', () => {
      using plate = roundedPlate(2);
      using drafted = unwrap(draftOneSide(plate));
      expect(isSolid(drafted)).toBe(true);
      expect(isValid(drafted)).toBe(true);
      expect(unwrap(measureVolume(drafted))).toBeCloseTo(4674.9, 1);
    });
  });

  // ------------------------------------------------------------------
  // The kernel can hand back a valid shape that is not one solid. No input is
  // known to cause it, so these tests replace the shape of the kernel result
  // and keep its face history.
  // ------------------------------------------------------------------

  describe.skipIf(shouldSkipSuite('draftFns.replacedResult'))(
    'a kernel result of another type',
    () => {
      const TILT = { pullDirection: [0, 0, 1], neutralPlane: [0, 0, 0], angle: 5 } as const;

      const draftWithResult = (
        solid: ValidSolid,
        faces: Face[],
        replace: (drafted: KernelShape) => KernelShape
      ) => {
        const kernel = getKernel();
        const original = kernel.draftWithHistory.bind(kernel);
        const spy = vi.spyOn(kernel, 'draftWithHistory').mockImplementation((...args) => {
          const { shape, evolution } = original(...args);
          const replaced = replace(shape);
          expect(kernel.isValid(replaced)).toBe(true);
          if (replaced !== shape) kernel.dispose(shape);
          return { shape: replaced, evolution };
        });
        try {
          return draft(solid, faces, TILT);
        } finally {
          spy.mockRestore();
        }
      };
      const firstOf = (shape: KernelShape, type: 'shell' | 'face') => {
        const kernel = getKernel();
        const [first, ...others] = kernel.iterShapes(shape, type);
        for (const other of others) kernel.dispose(other);
        return first!;
      };

      it.each(['a shell', 'a compound of two solids'])('returns an error for %s', (kind) => {
        using b = box(10, 10, 10);
        using other = box(10, 10, 10, { at: [50, 0, 0] });
        const sides = findFacesByNormal(b, 'X');
        const run = () =>
          draftWithResult(b, sides, (drafted) =>
            kind === 'a shell'
              ? firstOf(drafted, 'shell')
              : getKernel().makeCompound([drafted, other.wrapped])
          );
        const error = unwrapErr(run());
        expect(error.code).toBe('DRAFT_FAILED');
        expect(error.message).toMatch(/not one solid/);
        expect(error.message).not.toMatch(/corner radius/);

        const liveHandles = getDisposalStats().liveHandles;
        expect(isErr(run())).toBe(true);
        expect(getDisposalStats().liveHandles).toBe(liveHandles);
      });

      it('keeps DRAFT_NOT_3D for a face', () => {
        using b = box(10, 10, 10);
        const result = draftWithResult(b, findFacesByNormal(b, 'X'), (drafted) =>
          firstOf(drafted, 'face')
        );
        expect(unwrapErr(result).code).toBe('DRAFT_NOT_3D');
      });

      it.each(['bare', 'in a compound'])('keeps tags and colors on one solid, %s', (kind) => {
        using b = box(10, 10, 10);
        const [side] = findFacesByNormal(b, 'X');
        // The draft trims this face, so its tag and color need the face history.
        const [neighbour] = findFacesByNormal(b, 'Y');
        tagFaces(b, [neighbour!], 'neighbour');
        colorFaces(b, [neighbour!], '#ff0000');

        using drafted = unwrap(
          draftWithResult(b, [side!], (shape) =>
            kind === 'bare' ? shape : getKernel().makeCompound([shape])
          )
        );
        expect(isSolid(drafted)).toBe(true);
        expect(unwrap(measureVolume(drafted))).toBeCloseTo(
          1000 - 500 * Math.tan((5 * Math.PI) / 180),
          6
        );
        const tagged = findFacesByTag(drafted, 'neighbour');
        expect(tagged).toHaveLength(1);
        expect(getFaceColor(drafted, tagged[0]!)).toEqual([1, 0, 0, 1]);
      });
    }
  );

  it('disposes the result when the validity check throws', () => {
    using b = box(10, 10, 10);
    const sides = findFacesByNormal(b, 'X');
    const isValidSpy = vi.spyOn(getKernel(), 'isValid').mockImplementation(() => {
      throw new Error('check stopped');
    });
    const liveHandles = getDisposalStats().liveHandles;
    try {
      const result = draft(b, sides, {
        pullDirection: [0, 0, 1],
        neutralPlane: [0, 0, 0],
        angle: 5,
      });
      expect(unwrapErr(result)).toMatchObject({
        code: 'DRAFT_FAILED',
        message: 'Draft operation failed: check stopped',
      });
      expect(getDisposalStats().liveHandles).toBe(liveHandles);
    } finally {
      isValidSpy.mockRestore();
    }
  });

  // ------------------------------------------------------------------
  // OCCT tests — skip until WASM is rebuilt with BRepOffsetAPI_DraftAngle
  // ------------------------------------------------------------------

  describe('OCCT operations', () => {
    it.skipIf(shouldSkipSuite('draftFns.occtDraft'))(
      'applies uniform draft to side faces of a box',
      (ctx) => {
        const b = box(10, 10, 10);
        const sideFaces = findFacesByNormal(b, 'X');

        const result = draft(b, sideFaces, {
          pullDirection: [0, 0, 1],
          neutralPlane: [0, 0, 0],
          angle: 5,
        });

        // Will fail until WASM is rebuilt — skip gracefully if BRepOffsetAPI_DraftAngle missing
        if (
          isErr(result) &&
          unwrapErr(result).message.includes('not available in this WASM build')
        ) {
          ctx.skip();
          return;
        }

        expect(isOk(result)).toBe(true);
        const solid = unwrap(result);
        expect(isSolid(solid)).toBe(true);
        const vol = unwrap(measureVolume(solid));
        expect(vol).toBeGreaterThan(0);
        expect(vol).not.toBeCloseTo(1000, 0);
      }
    );
  });
});
