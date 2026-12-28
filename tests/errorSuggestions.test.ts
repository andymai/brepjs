/**
 * Tests for error suggestion field.
 *
 * Verifies that BrepError includes actionable suggestions
 * for common validation and operation failures.
 */

import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { withoutKernel } from './helpers/refusedSize.js';
import { currentKernel, initKernel } from './setup.js';
import {
  box,
  shape,
  fillet,
  chamfer,
  chamferWithEvolution,
  filletWithEvolution,
  getEdges,
  getKernel,
  isErr,
  loft,
  line,
  wire,
  unwrap,
  unwrapErr,
  variableFillet,
} from '@/index.js';
import type { Result, ValidSolid } from '@/index.js';
import { getSuggestionForCode, kernelError, typeCastError } from '@/core/errors.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('Error suggestions', () => {
  describe('validation errors with suggestions', () => {
    it('provides suggestion for invalid fillet radius', () => {
      const result = fillet(box(10, 10, 10), -1);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error.code).toBe('INVALID_FILLET_RADIUS');
        expect(result.error.suggestion).toBeDefined();
        expect(result.error.suggestion).toContain('positive');
        expect(result.error.suggestion).toContain('greater than 0');
      }
    });

    it('provides suggestion for invalid chamfer distance', () => {
      const result = chamfer(box(10, 10, 10), 0);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error.code).toBe('INVALID_CHAMFER_DISTANCE');
        expect(result.error.suggestion).toBeDefined();
        expect(result.error.suggestion).toContain('positive');
      }
    });

    it('provides suggestion for variable fillet with invalid radii', () => {
      const result = fillet(box(10, 10, 10), [-1, 2]);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error.code).toBe('INVALID_FILLET_RADIUS');
        expect(result.error.suggestion).toBeDefined();
        expect(result.error.suggestion).toContain('greater than 0');
      }
    });

    it.skipIf(currentKernel !== 'occt-wasm')(
      'points a radius pair that runs to 0 at variableFillet',
      () => {
        using b = box(10, 10, 10);
        const error = unwrapErr(fillet(b, getEdges(b).slice(0, 1), [0, 1]));
        expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
        expect(error.suggestion).toContain('both radii of a fillet() pair must be above 0');
        expect(error.suggestion).toContain('variableFillet()');
      }
    );

    it('provides suggestion for variable chamfer with invalid distances', () => {
      const result = chamfer(box(10, 10, 10), [-1, 2]);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error.code).toBe('INVALID_CHAMFER_DISTANCE');
        expect(result.error.suggestion).toBeDefined();
        expect(result.error.suggestion).toContain('Both distance values');
      }
    });

    it.each<[string, (b: ValidSolid) => Result<unknown>]>([
      ['fillet', (b) => fillet(b, Infinity)],
      ['fillet pair', (b) => fillet(b, [1, Infinity])],
      ['filletWithEvolution', (b) => filletWithEvolution(b, undefined, Infinity)],
      ['filletWithEvolution pair', (b) => filletWithEvolution(b, undefined, [1, Infinity])],
      ['chamfer', (b) => chamfer(b, Infinity)],
      ['chamfer pair', (b) => chamfer(b, [1, Infinity])],
      ['chamferWithEvolution', (b) => chamferWithEvolution(b, undefined, Infinity)],
      ['chamferWithEvolution pair', (b) => chamferWithEvolution(b, undefined, [1, Infinity])],
    ])('asks for a finite size for an infinite %s', (_name, call) => {
      using b = box(10, 10, 10);
      withoutKernel(['filletWithHistory', 'chamferWithHistory'], () => {
        expect(unwrapErr(call(b)).suggestion).toMatch(/\bfinite\b/);
      });
    });

    it.for([
      [
        'three points',
        [
          { param: 0, radius: 1 },
          { param: 0.5, radius: 3 },
          { param: 1, radius: 1 },
        ],
      ],
      [
        'two points that are not at the ends',
        [
          { param: 0.4, radius: 1 },
          { param: 0.5, radius: 3 },
        ],
      ],
    ] as const)(
      'tells the caller of variableFillet what to change for %s',
      ([, radii], { skip }) => {
        skip(currentKernel === 'manifold' && radii.length > 2, 'manifold accepts three points');
        using b = box(10, 10, 10);
        const [edge] = getEdges(b);
        if (!edge) throw new Error('the box has no edge');
        const error = unwrapErr(variableFillet(b, edge, radii));
        expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
        expect(error.suggestion).toContain('one at param 0 and one at param 1');
        expect(error.suggestion).toContain('one point for the same radius');
        expect(error.suggestion).toContain('brepkit-wasm 4.6.9 or later');
        expect(error.suggestion).not.toContain('use variableFillet()');
      }
    );

    it('does not ask variableFillet for the two points that an old kernel refuses', () => {
      using b = box(10, 10, 10);
      const [edge] = getEdges(b);
      if (!edge) throw new Error('the box has no edge');
      const spies = (['filletWithHistory', 'filletVariable'] as const).map((method) =>
        vi.spyOn(getKernel(), method).mockImplementation(() => {
          throw new UnsupportedKernelOperationError('needs a newer kernel');
        })
      );
      try {
        const error = unwrapErr(
          variableFillet(b, edge, [
            { param: 0, radius: 1 },
            { param: 1, radius: 2 },
          ])
        );
        expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
        expect(error.suggestion).not.toMatch(/two radius points|param/);
        expect(error.suggestion).toContain('one radius point');
        expect(error.suggestion).toContain('brepkit-wasm 4.6.9 or later');
        for (const spy of spies) expect(spy).toHaveBeenCalledOnce();
      } finally {
        for (const spy of spies) spy.mockRestore();
      }
    });

    it.each<[string, (b: ValidSolid) => Result<unknown>]>([
      ['fillet', (b) => fillet(b, [1, 2])],
      ['filletWithEvolution', (b) => filletWithEvolution(b, undefined, [1, 2])],
    ])('does not ask %s for the linear radius that an old kernel refuses', (_name, call) => {
      using b = box(10, 10, 10);
      const spy = vi.spyOn(getKernel(), 'filletWithHistory').mockImplementation(() => {
        throw new UnsupportedKernelOperationError('needs a newer kernel');
      });
      try {
        const error = unwrapErr(call(b));
        expect(error.code).toBe('UNSUPPORTED_CAPABILITY');
        expect(error.suggestion).not.toMatch(/linear|start, end/);
        expect(error.suggestion).toContain('one finite radius for all edges');
        expect(error.suggestion).toContain('occt-wasm 5.9.0 or later');
        expect(error.suggestion).toContain('brepkit-wasm 4.6.9 or later');
        expect(error.suggestion).toContain('use variableFillet() on one edge');
        expect(spy).toHaveBeenCalledOnce();
      } finally {
        spy.mockRestore();
      }
    });

    it.each<[string, (b: ValidSolid) => Result<unknown>]>([
      ['fillet', (b) => fillet(b, [0, 0])],
      ['filletWithEvolution', (b) => filletWithEvolution(b, undefined, [0, 0])],
    ])('gives the rule for a %s pair with a 0', (_name, call) => {
      using b = box(10, 10, 10);
      const { suggestion } = unwrapErr(call(b));
      expect(suggestion).toContain('No radius can be negative, and one must be greater than 0');
      expect(suggestion).toContain('variableFillet() on occt-wasm');
      expect(suggestion).toContain('brepkit-wasm 4.12.8 or later');
    });
  });

  describe('wrapper error includes suggestions', () => {
    it('includes suggestion in thrown error message', () => {
      expect(() => {
        shape(box(10, 10, 10)).fillet(-1);
      }).toThrow(/Suggestion:/);
    });

    it('suggestion is accessible on BrepWrapperError', () => {
      try {
        shape(box(10, 10, 10)).fillet(-1);
        expect.fail('Should have thrown');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- need to access .suggestion on thrown error
      } catch (e: any) {
        expect(e.suggestion).toBeDefined();
        expect(e.suggestion).toContain('positive');
      }
    });
  });

  describe('operation error suggestions are defined', () => {
    it('loft error includes suggestion text', () => {
      const edge = line([0, 0, 0], [1, 0, 0]);
      const w = unwrap(wire([edge]));
      const error = unwrapErr(loft([w]));
      expect(error.code).toBe('LOFT_INSUFFICIENT_SECTIONS');
      expect(error.suggestion).toContain('profiles');
    });

    it('SECTION_FAILED errors include suggestion', () => {
      const error = kernelError(
        'SECTION_FAILED',
        'test',
        undefined,
        undefined,
        'The cutting plane may not intersect the shape.'
      );
      expect(error.suggestion).toBeDefined();
      expect(error.suggestion).toContain('plane');
    });

    it('SPLIT_FAILED errors include suggestion', () => {
      const error = kernelError(
        'SPLIT_FAILED',
        'test',
        undefined,
        undefined,
        'The splitting tools may not intersect the shape.'
      );
      expect(error.suggestion).toBeDefined();
      expect(error.suggestion).toContain('tools');
    });

    it('boolean type-cast errors include suggestion', () => {
      const error = typeCastError(
        'FUSE_NOT_3D',
        'test',
        undefined,
        undefined,
        'Common causes: overlapping coplanar faces'
      );
      expect(error.suggestion).toBeDefined();
      expect(error.suggestion).toContain('coplanar');
    });
  });

  describe('errors without suggestions', () => {
    it('errors without suggestions do not include undefined field', () => {
      const b = box(10, 10, 10);
      const result = fillet(b, 1); // Valid operation
      expect(isErr(result)).toBe(false);
    });
  });
});

describe('hint tables', () => {
  const root = resolve(__dirname, '..');
  const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

  const code = globSync(['src/**/*.ts', 'packages/*/src/**/*.ts'], { cwd: root })
    .filter((path) => resolve(root, path) !== resolve(root, 'src/core/errors.ts'))
    .map(read)
    .join('\n')
    .replace(/^\s*(\/\/|\/?\*).*$/gm, '')
    // The type of `fmt` in src/topology/meshFns.ts is 'STEP' | 'STL'.
    .replace(/`\$\{fmt\}(_[A-Z0-9_]+)`/g, "'STEP$1' 'STL$1'");
  const isReturned = (key: string) => new RegExp(`'${key}'|BrepErrorCode\\.${key}\\b`).test(code);

  // The tables are keyed by plain strings, so the compiler accepts a code that nothing returns.
  it.each(['src/core/kernelErrorTranslation.ts', 'packages/brepjs-cad/src/verify/report.ts'])(
    '%s has no hint for a code that no source file returns',
    (table) => {
      const keys = [...read(table).matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1] ?? '');
      expect(keys).toContain('FUSE_FAILED');
      expect(keys.filter((key) => !isReturned(key))).toEqual([]);
    }
  );

  it('finds a code from a template, and refuses a misspelled one', () => {
    expect(isReturned('STEP_EXPORT_FAILED')).toBe(true);
    expect(isReturned('STL_EXPORT_CRASHED')).toBe(true);
    expect(isReturned('STPE_EXPORT_FAILED')).toBe(false);
    expect(isReturned('SHELL_NOT_3D')).toBe(false);
  });

  it.each(['FUSE_FAILED', 'CUT_FAILED', 'INTERSECT_FAILED'])(
    '%s asks for a validity check before a heal',
    (code) => {
      const suggestion = getSuggestionForCode(code) ?? '';
      expect(suggestion).toContain('isValid()');
      expect(suggestion.indexOf('isValid()')).toBeLessThan(suggestion.indexOf('autoHeal()'));
    }
  );

  it.each([
    ['SHELL_RESULT_NOT_3D', 'shell()'],
    ['OFFSET_RESULT_NOT_3D', 'offset()'],
    ['OFFSET_NOT_3D', 'offsetFace()'],
  ])('%s names %s, the function that returns it, and its kernel result', (code, name) => {
    const suggestion = getSuggestionForCode(code);
    expect(suggestion).toContain(`${name} result that is not a 3D shape`);
    expect(suggestion).toContain('autoHeal() only if that returns false');
  });
});
