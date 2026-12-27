import { describe, it, expect } from 'vitest';
import {
  buildHints,
  emptyReport,
  hintFor,
  pushError,
  serializeReport,
  VALIDITY_FAILURE_CODE,
  type VerifyReport,
} from '@/verify/report.js';
import { classifyKernelMessage } from '@/verify/runPart.js';

type SerializedReport = VerifyReport & { ok: boolean };

describe('VerifyReport', () => {
  it('serializes a report to stable JSON with ok=true', () => {
    const r = emptyReport();
    r.shapeType = 'Solid';
    r.checks.push({ name: 'isValidSolid', passed: true });
    r.measurements.volume = 1000;
    const json = JSON.parse(serializeReport(r)) as SerializedReport;
    expect(json.ok).toBe(true);
    expect(json.measurements.volume).toBe(1000);
    expect(json.checks[0]).toEqual({ name: 'isValidSolid', passed: true });
  });

  it('ok is false when any check failed', () => {
    const r = emptyReport();
    r.checks.push({ name: 'isValidSolid', passed: false, detail: 'BRepCheck failed' });
    expect((JSON.parse(serializeReport(r)) as SerializedReport).ok).toBe(false);
  });

  it('ok is false when there are errors', () => {
    const r = emptyReport();
    r.errors.push('part threw');
    expect((JSON.parse(serializeReport(r)) as SerializedReport).ok).toBe(false);
  });

  it('serializes hints into the stdout JSON contract', () => {
    const r = emptyReport();
    pushError(r, { message: 'exportSTEP: kernel crashed', code: 'STEP_EXPORT_CRASHED' });
    r.hints = buildHints(r);
    const json = JSON.parse(serializeReport(r)) as SerializedReport;
    expect(Array.isArray(json.hints)).toBe(true);
    expect(json.hints[0]?.code).toBe('STEP_EXPORT_CRASHED');
  });
});

describe('hints', () => {
  it('produces an actionable STEP_EXPORT_CRASHED hint (export-crash path)', () => {
    const hint = hintFor({ message: 'exportSTEP: boom', code: 'STEP_EXPORT_CRASHED' });
    expect(hint).not.toBeNull();
    expect(hint?.code).toBe('STEP_EXPORT_CRASHED');
    expect(hint?.fix.length).toBeGreaterThan(0);
    expect(hint?.nextStep.length).toBeGreaterThan(0);
  });

  it('fires for each table key with a non-empty fix and next step', () => {
    const codes = [
      'FILLET_NO_EDGES',
      'INVALID_FILLET_RADIUS',
      'FILLET_NOT_3D',
      'STEP_EXPORT_CRASHED',
      'LOFT_FAILED',
      'EXTRUDE_VECTOR_IN_PLANE',
      'INTERSECT_FAILED',
      VALIDITY_FAILURE_CODE,
    ];
    for (const code of codes) {
      const hint = hintFor({ message: `${code}: x`, code });
      expect(hint, code).not.toBeNull();
      expect(hint?.fix, code).not.toBe('');
      expect(hint?.nextStep, code).not.toBe('');
    }
  });

  it('gives EXTRUDE_ZERO_VECTOR a specific hint, not the generic fallback', () => {
    // The sketch `.extrude(0)` path raises EXTRUDE_ZERO_VECTOR. The verify-heal cycle found it had
    // no HINT_TABLE entry, so it got the useless "No specific fix available" fallback. This guards
    // the heal: a real, extrude-specific fix.
    const hint = hintFor({
      message: 'EXTRUDE_ZERO_VECTOR: extrude: extrusion vector has zero length',
      code: 'EXTRUDE_ZERO_VECTOR',
    });
    expect(hint?.fix).not.toMatch(/No specific fix available/);
    expect(hint?.fix).toMatch(/extrude/i);
  });

  it('classifyKernelMessage maps the codeless makeLineEdge crash to DEGENERATE_EDGE', () => {
    expect(classifyKernelMessage('part threw: makeLineEdge: construction failed')).toBe(
      'DEGENERATE_EDGE'
    );
    expect(classifyKernelMessage('part threw: some unrelated kernel error')).toBeUndefined();
  });

  it('gives DEGENERATE_EDGE a dedupe hint (codeless makeLineEdge crash)', () => {
    // A polygon with coincident consecutive points throws `makeLineEdge: construction failed` with
    // no structured code; the verify-heal cycle classifies it to DEGENERATE_EDGE so the author gets
    // an actionable dedupe fix instead of a raw kernel string. Guards that heal.
    const hint = hintFor({
      message: 'part threw: makeLineEdge: construction failed',
      code: 'DEGENERATE_EDGE',
    });
    expect(hint?.fix).not.toMatch(/No specific fix available/);
    expect(hint?.fix).toMatch(/coincident|dedupe|duplicate/i);
  });

  it.each(['INVALID_FILLET_RADIUS', 'INVALID_CHAMFER_DISTANCE', 'INVALID_THICKNESS'])(
    'asks for a positive value, not a smaller one, for %s',
    (code) => {
      const hint = hintFor({ message: 'x', code });
      expect(hint?.nextStep).toMatch(/> 0/);
      expect(`${hint?.fix} ${hint?.nextStep}`).not.toMatch(/reduce|lower|small|less than/i);
    }
  );

  it('gives the pair rule of the validator and the stricter one of the kernels', () => {
    const hint = hintFor({ message: 'x', code: 'INVALID_FILLET_RADIUS' });
    expect(hint?.nextStep).toMatch(/In a pair, no value can be negative and one must be > 0\./);
    expect(hint?.nextStep).toMatch(/On occt-wasm and brepkit, both must be > 0/);
  });

  it('names a value that is not finite for a shell wall and for sheet metal', () => {
    const hint = hintFor({ message: 'x', code: 'INVALID_THICKNESS' });
    expect(hint?.fix).toMatch(/`shell` wall or of the sheet-metal part is .*not a finite/);
  });

  it.each(['INVALID_FILLET_RADIUS', 'INVALID_CHAMFER_DISTANCE'])(
    'names a value that is not finite for %s',
    (code) => {
      expect(hintFor({ message: 'x', code })?.fix).toMatch(/not a finite number/);
    }
  );

  it('has one hint for a value that an operation refuses, and not for a bad result', () => {
    for (const code of [
      'EXTRUDE_INVALID_VECTOR',
      'PATTERN_INVALID_AXIS',
      'THREAD_INVALID_HEIGHT',
    ]) {
      expect(hintFor({ message: 'x', code })?.nextStep).toMatch(/`NaN`.*division by zero/);
    }
    const result = hintFor({ message: 'x', code: 'OFFSET_INVALID_RESULT' });
    expect(result?.nextStep).not.toMatch(/NaN/);
  });

  it('covers a callback that mixes the two chamfer distance forms', () => {
    const hint = hintFor({ message: 'x', code: 'INVALID_CHAMFER_DISTANCE' });
    expect(hint?.nextStep).toMatch(/mixed callback.*separate calls/);
  });

  it.each(['FILLET_NO_EDGES', 'CHAMFER_NO_EDGES'])(
    'covers a callback that keeps no edge for %s',
    (code) => {
      expect(hintFor({ message: 'x', code })?.nextStep).toMatch(/callback/);
    }
  );

  it.each(['FUSE_FAILED', 'CUT_FAILED', 'INTERSECT_FAILED'])(
    'asks for a validity check and does not blame a missing overlap for %s',
    (code) => {
      const hint = hintFor({ message: 'x', code });
      expect(hint?.fix).toMatch(/not the usual reason/);
      expect(hint?.nextStep).toMatch(/isValid returns false/);
    }
  );

  it.each([
    ['SHELL_RESULT_NOT_3D', /kernel gave a shell result/, /isValid on the solid.*thickness/],
    ['OFFSET_RESULT_NOT_3D', /kernel gave an offset result/, /isValid on the solid.*distance/],
    ['OFFSET_NOT_3D', /kernel gave an offsetFace result/, /isValid on the face.*distance/],
  ])('gives %s the hint of the function that returns it', (code, fix, nextStep) => {
    const hint = hintFor({ message: 'x', code });
    expect(hint?.fix).toMatch(fix);
    expect(hint?.nextStep).toMatch(nextStep);
    expect(`${hint?.fix} ${hint?.nextStep}`).not.toMatch(/input must be|build the solid|reorder/i);
  });

  it('covers an operation that refuses its input with VALIDATION_FAILED', () => {
    const hint = hintFor({ message: 'part returned Err: resize: x', code: 'VALIDATION_FAILED' });
    expect(hint?.fix).toMatch(/an operation refused its input/);
    expect(hint?.nextStep).toMatch(/refused input, correct the input that the message describes/);
    expect(hint?.nextStep).toMatch(
      /resize, set one dimension and use auto: true, or .*same factor/
    );
  });

  it('falls back to the public BrepError.suggestion for unknown codes', () => {
    const hint = hintFor({
      message: 'something: failed',
      code: 'SOME_UNKNOWN_CODE',
      suggestion: 'try the public suggestion',
    });
    expect(hint?.fix).toBe('try the public suggestion');
    expect(hint?.nextStep.length).toBeGreaterThan(0);
  });

  it('emits no hint when an error carries no code', () => {
    expect(hintFor({ message: 'part threw: boom' })).toBeNull();
  });

  it('deduplicates identical code+message hints', () => {
    const r = emptyReport();
    pushError(r, { message: 'exportSTEP: boom', code: 'STEP_EXPORT_CRASHED' });
    pushError(r, { message: 'exportSTEP: boom', code: 'STEP_EXPORT_CRASHED' });
    expect(buildHints(r)).toHaveLength(1);
  });
});
