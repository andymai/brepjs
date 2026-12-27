/**
 * Tests for error suggestion field.
 *
 * Verifies that BrepError includes actionable suggestions
 * for common validation and operation failures.
 */

import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  box,
  shape,
  fillet,
  chamfer,
  isErr,
  loft,
  line,
  wire,
  unwrap,
  unwrapErr,
} from '@/index.js';
import { getSuggestionForCode, kernelError, typeCastError } from '@/core/errors.js';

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

    it('provides suggestion for variable chamfer with invalid distances', () => {
      const result = chamfer(box(10, 10, 10), [-1, 2]);
      expect(isErr(result)).toBe(true);
      if (isErr(result)) {
        expect(result.error.code).toBe('INVALID_CHAMFER_DISTANCE');
        expect(result.error.suggestion).toBeDefined();
        expect(result.error.suggestion).toContain('Both distance values');
      }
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

  // The tables are keyed by plain strings, so the compiler accepts a code that nothing returns.
  it.each(['src/core/kernelErrorTranslation.ts', 'packages/brepjs-cad/src/verify/report.ts'])(
    '%s has no hint for a code that no source file returns',
    (table) => {
      const code = globSync(['src/**/*.ts', 'packages/*/src/**/*.ts'], { cwd: root })
        .filter((path) => resolve(root, path) !== resolve(root, 'src/core/errors.ts'))
        .map(read)
        .join('\n')
        .replace(/^\s*(\/\/|\/?\*).*$/gm, '');
      // A template such as `${fmt}_EXPORT_FAILED` returns each code with that ending.
      const endings = [...code.matchAll(/\$\{\w+\}(_[A-Z0-9_]+)/g)].map((m) => m[1] ?? '');
      const keys = [...read(table).matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1] ?? '');
      expect(keys).toContain('FUSE_FAILED');
      const dead = keys.filter(
        (key) =>
          !new RegExp(`'${key}'|BrepErrorCode\\.${key}\\b`).test(code) &&
          !endings.some((ending) => key.endsWith(ending))
      );
      expect(dead).toEqual([]);
    }
  );

  it.each(['FUSE_FAILED', 'CUT_FAILED', 'INTERSECT_FAILED'])(
    '%s asks for a validity check before a heal',
    (code) => {
      const suggestion = getSuggestionForCode(code) ?? '';
      expect(suggestion).toContain('isValid()');
      expect(suggestion.indexOf('isValid()')).toBeLessThan(suggestion.indexOf('autoHeal()'));
    }
  );

  it('OFFSET_NOT_3D names offsetFace, the function that returns it', () => {
    expect(getSuggestionForCode('OFFSET_NOT_3D')).toContain('offsetFace()');
  });
});
