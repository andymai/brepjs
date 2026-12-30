import { readFileSync, readdirSync } from 'node:fs';
import { box, exportSTL, unwrap, unwrapErr } from 'brepjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConversionError,
  convertedEvent,
  failedEvent,
  reasonOf,
} from '../../../apps/mesh2solid/src/reasons.js';
import { FALLBACK_CATEGORIES } from '../src/fallbackFns.js';
import { loadMeshEngine, meshToSolid } from '../src/index.js';

const FILE = 'secret-bracket-4711.stl';

/** A box whose rebuilds both throw, so the report holds the thrown text. */
async function crashedBox() {
  using b = box(40, 30, 10);
  const stl = await unwrap(exportSTL(b, { binary: true })).arrayBuffer();
  const engine = await loadMeshEngine();
  const convert = engine.convert_tier1;
  vi.spyOn(engine, 'convert_tier1').mockImplementation((...args) => {
    const session = convert(...args);
    const broken = () => {
      throw new Error('Standard_NullObject 987');
    };
    return Object.assign(session, { nearest: broken, charts: broken });
  });
  return unwrap(await meshToSolid(stl, { fileName: FILE }));
}

afterEach(() => vi.restoreAllMocks());

describe('page events', () => {
  it('sends each category, an unknown one as other, and nothing of the text', async () => {
    const res = await crashedBox();
    res.shape[Symbol.dispose]();
    expect(res.report.tierReached).toBe(0);
    expect(res.report.tier1?.fallbackReason).toMatch(/Standard_NullObject 987/);

    const event = convertedEvent(res, false);

    expect(event).toEqual({
      tier: 0,
      mesh: 'cad',
      solid: true,
      triangles: 12,
      seconds: expect.any(Number) as number,
      sample: false,
      reason: 'crash',
      reason_freeform: 'crash',
    });

    const sent = (category: string) => {
      const tier1 = { fallbackCategory: { analytic: category, freeform: category } };
      const report = { ...res.report, tier1 } as unknown as typeof res.report;
      const { reason, reason_freeform } = convertedEvent({ report, solid: true }, false);
      return [reason, reason_freeform];
    };
    for (const c of FALLBACK_CATEGORIES) expect(sent(c)).toEqual([c, c]);
    expect(sent(`${FILE}: 12 edges`)).toEqual(['other', 'other']);
    expect(sent('constructor')).toEqual(['other', 'other']);
  });

  it('sends no reason for a rebuilt part', async () => {
    using b = box(40, 30, 10);
    const res = unwrap(await meshToSolid(unwrap(exportSTL(b)), { tier: 1 }));
    res.shape[Symbol.dispose]();
    expect(convertedEvent(res, true)).not.toHaveProperty('reason');
  });

  it('sends why a conversion failed without the file name or the message', async () => {
    const error = unwrapErr(await meshToSolid(new Uint8Array([1, 2, 3]), { fileName: FILE }));
    const thrown = new ConversionError(`${FILE}: ${error.message}`, reasonOf(error));
    expect(failedEvent(thrown, false)).toEqual({ sample: false, reason: 'unreadable-file' });
    expect(failedEvent(new Error(`${FILE} 987`), true)).toEqual({ sample: true, reason: 'other' });
    const cause = new WebAssembly.RuntimeError('unreachable');
    expect(reasonOf({ code: 'MESH_CONVERT_FAILED', cause })).toBe('crash');
  });

  it('has a reason for each error code of the package', () => {
    const src = new URL('../src/', import.meta.url);
    const text = readdirSync(src).map((f) => readFileSync(new URL(f, src), 'utf8'));
    const codes = text.join().match(/(?<=')MESH_[A-Z_]+(?=')/g) ?? [];
    // A bad option is a mistake in the page itself, which offers only good ones.
    const sent = new Set(codes.filter((c) => !c.startsWith('MESH_BAD_')));
    expect(sent.size).toBeGreaterThanOrEqual(5);
    for (const code of [...sent, 'STL_IMPORT_FAILED'])
      expect(reasonOf({ code }), code).not.toBe('other');
  });
});
