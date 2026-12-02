import { describe, it, expect, beforeAll } from 'vitest';
import { init, unwrap } from 'brepjs';
import { BimDocument } from 'brepjs-bim';
import { authoring } from 'brepjs-bim/authoring';
import { importBim, type BimNs } from '@/session/bim.js';
import type { ImportedModelLike } from '@/session/buildIfc.js';
import { CHECKS, validateFamilies, validateIfc, type CheckName } from '@/session/validate.js';

const issue = (code: string, entity?: object | number | string) => ({
  code,
  severity: 'error' as const,
  message: code,
  ...(entity !== undefined ? { entity } : {}),
});

const loaded = await importBim(process.cwd(), 'BIM test dependency missing');
if (!loaded.ok) throw new Error(loaded.message);
const bim = loaded.bim;

/** A brepjs-bim stand-in: two document references, written to IFC as express ids 101 and 102. */
function fakeBim(): BimNs {
  const first = {},
    second = {};
  const guids = new Map([
    [first, 'G1'],
    [second, 'G2'],
  ]);
  const imported = {
    elements: [
      { expressId: 101, guid: 'G1' },
      { expressId: 102, guid: 'G2' },
    ],
  } as unknown as ImportedModelLike;
  return {
    familiesToBim: () => ({
      ok: true,
      value: {
        model: {
          getElement: (id: object) => ({ guid: guids.get(id) ?? '' }),
          [Symbol.dispose]: () => {},
        },
        idByKeyPath: new Map([
          ['ground/a', first],
          ['ground/b', second],
        ]),
      },
    }),
    toIfc: () => Promise.resolve({ ok: true, value: new Uint8Array([1]) }),
    fromIfc: () => Promise.resolve({ ok: true, value: imported }),
    disposeImportedModel: () => {},
    checkReferentialIntegrity: () => ({ issues: [issue('DANGLING', second)] }),
    checkSchema: () => Promise.resolve({ issues: [issue('SCHEMA', 101), issue('MODEL_LEVEL')] }),
    checkRoundTrip: () => Promise.resolve({ issues: [issue('COUNTS', 999)] }),
    checkGherkinRules: () => Promise.resolve([]),
    checkGeometryValidity: (_s: unknown, entity?: string) => ({
      issues: entity === 'ground/b' ? [issue('ZERO_VOLUME', 'ground/b [1]')] : [],
    }),
    toIfcValidated: () => Promise.reject(new Error('unused')),
  } as unknown as BimNs;
}

describe('families validation', () => {
  beforeAll(async () => {
    await init();
  });

  it.each([
    { checks: ['integrity'], ran: ['integrity'], skipped: [] },
    { checks: ['integrity', 'schema'], ran: ['integrity'], skipped: ['schema'] },
    {
      checks: [...CHECKS],
      ran: ['integrity', 'geometry'],
      skipped: ['schema', 'roundtrip', 'gherkin'],
    },
    { checks: ['schema'], ran: [], skipped: ['schema'] },
  ] satisfies { checks: CheckName[]; ran: CheckName[]; skipped: CheckName[] }[])(
    'preserves completed checks for an uncontained wall with $checks selected',
    async ({ checks, ran, skipped }) => {
      const model = new BimDocument();
      unwrap(model.init({ name: 'Validation' }));
      const wall = unwrap(
        authoring(model).addWall({
          length: 5000,
          height: 3000,
          thickness: 200,
          materialName: 'Brick',
          origin: [0, 0, 0],
          axisX: [1, 0, 0],
          axisZ: [0, 0, 1],
        })
      );
      const projected: BimNs = {
        ...bim,
        familiesToBim: () => ({
          ok: true as const,
          value: { model, idByKeyPath: new Map([['ground/wall', wall]]) },
        }),
      };
      const result = await validateFamilies(projected, {}, {}, new Map(), new Set(checks));
      expect(result.ok).toBe(skipped.length === 0);
      if (!result.ok) {
        expect(result.partial?.writerDiagnostics).toContainEqual(
          expect.objectContaining({
            code: 'ELEMENT_NOT_CONTAINED',
            id: 'ground/wall',
          })
        );
      }
      const report = result.ok ? result : result.partial;
      expect(report?.ran).toEqual(ran);
      expect(report?.skipped.map((entry) => entry.check)).toEqual(skipped);
      expect(report?.findings).toEqual(
        checks.includes('integrity')
          ? [
              expect.objectContaining({
                check: 'integrity',
                code: 'ELEMENT_NOT_CONTAINED',
                severity: 'error',
                id: 'ground/wall',
              }),
            ]
          : []
      );
    }
  );

  it('keeps post-save diagnostics separate from the checks requested on the bytes', async () => {
    const rejected = {
      ...fakeBim(),
      toIfc: () =>
        Promise.resolve({
          ok: false as const,
          error: {
            code: 'IFC_VALIDATION_FAILED',
            message: 'Rejected IFC',
            cause: [issue('DUPLICATE_GUID', 101)],
          },
        }),
    };
    const result = await validateFamilies(rejected, {}, {}, new Map(), new Set(['roundtrip']));
    expect(result).toMatchObject({
      ok: false,
      partial: {
        findings: [],
        ran: [],
        skipped: [{ check: 'roundtrip', reason: 'the IFC writer failed: Rejected IFC' }],
        writerDiagnostics: [
          { code: 'IFC_VALIDATION_FAILED' },
          { code: 'DUPLICATE_GUID', severity: 'error', id: '#101' },
        ],
      },
    });
  });

  it('names local ids and express ids by key path, and leaves unknown entities as written', async () => {
    const out = await validateFamilies(
      fakeBim(),
      {},
      {},
      new Map([
        ['ground/a', {}],
        ['ground/b', {}],
      ]),
      new Set(['integrity', 'schema', 'roundtrip', 'gherkin', 'geometry'])
    );
    if (!out.ok) throw new Error(out.error);
    expect(out.ran).toEqual(['integrity', 'schema', 'roundtrip', 'gherkin', 'geometry']);
    expect(out.findings.map((f) => [f.check, f.code, f.id])).toEqual([
      ['integrity', 'DANGLING', 'ground/b'],
      ['schema', 'SCHEMA', 'ground/a'],
      ['schema', 'MODEL_LEVEL', undefined],
      ['roundtrip', 'COUNTS', '#999'],
      ['geometry', 'ZERO_VOLUME', 'ground/b'],
    ]);
  });
});

describe('IFC validation', () => {
  it('reports an element whose body the importer could not rebuild', async () => {
    const model = {
      elements: [
        { expressId: 101, guid: 'G1', geometry: { solids: [] } },
        { expressId: 102, guid: 'G2', geometry: { solids: [{}] } },
      ],
      diagnostics: {
        issues: [
          { ...issue('BODY_RECONSTRUCTION_NONE', 101), severity: 'warning' as const },
          { ...issue('UNRELATED_IMPORT_NOTE', 102), severity: 'info' as const },
        ],
      },
    } as unknown as ImportedModelLike;
    const out = await validateIfc(
      fakeBim(),
      new Uint8Array([1]),
      model,
      new Map([
        [101, 'G1'],
        [102, 'G2'],
      ]),
      new Set(['geometry'])
    );
    if (!out.ok) throw new Error(out.error);
    expect(out.findings.map((f) => [f.check, f.code, f.severity, f.id])).toEqual([
      ['geometry', 'BODY_RECONSTRUCTION_NONE', 'warning', 'G1'],
    ]);
  });
});
