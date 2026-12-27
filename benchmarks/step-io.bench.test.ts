/**
 * STEP I/O benchmarks — measures import/export performance.
 *
 * Run: npx vitest run benchmarks/step-io.bench.test.ts --config vitest.bench.config.ts
 */
import { describe, it, beforeAll, afterAll } from 'vitest';
import { getKernel } from '../src/kernel/index.js';
import { initBothKernels, benchBoth } from './setup.js';
import { collectResults, printResults, type BenchResult } from './harness.js';

const ALL_RESULTS: BenchResult[] = [];

type Kernel = ReturnType<typeof getKernel>;

function makePerforatedPlate(k: Kernel) {
  let plate = k.makeBox(50, 50, 10);
  for (let x = -15; x <= 15; x += 10) {
    for (let y = -15; y <= 15; y += 10) {
      const cylinder = k.makeCylinder(3, 20);
      const hole = k.translate(cylinder, x, y, -5);
      const cut = k.cut(plate, hole);
      for (const used of [cylinder, hole, plate]) k.dispose(used);
      plate = cut;
    }
  }
  return plate;
}

function importAndDispose(k: Kernel, step: string | ArrayBuffer) {
  for (const shape of k.importSTEP(step)) k.dispose(shape);
}

beforeAll(async () => {
  await initBothKernels();
}, 30000);

describe('STEP Export', () => {
  const results: BenchResult[] = [];

  it('exportSTEP single box ×10', async () => {
    collectResults(
      results,
      await benchBoth('exportSTEP(box) ×10', () => {
        const k = getKernel();
        const box = k.makeBox(10, 10, 10);
        for (let i = 0; i < 10; i++) k.exportSTEP([box]);
        k.dispose(box);
      })
    );
  });

  it('exportSTEP complex model', async () => {
    collectResults(
      results,
      await benchBoth('exportSTEP(complex)', () => {
        const k = getKernel();
        const plate = makePerforatedPlate(k);
        k.exportSTEP([plate]);
        k.dispose(plate);
      })
    );
  });

  afterAll(() => {
    printResults(results);
    ALL_RESULTS.push(...results);
  });
});

describe('STEP Import', () => {
  const results: BenchResult[] = [];
  let simpleSTEP: string;
  let complexSTEP: string;

  beforeAll(() => {
    const k = getKernel();
    const box = k.makeBox(10, 10, 10);
    simpleSTEP = k.exportSTEP([box]);
    k.dispose(box);
    const plate = makePerforatedPlate(k);
    complexSTEP = k.exportSTEP([plate]);
    k.dispose(plate);
  });

  it('importSTEP simple ×10', async () => {
    collectResults(
      results,
      await benchBoth('importSTEP(simple) ×10', () => {
        const k = getKernel();
        for (let i = 0; i < 10; i++) importAndDispose(k, simpleSTEP);
      })
    );
  });

  it('importSTEP complex', async () => {
    collectResults(
      results,
      await benchBoth('importSTEP(complex)', () => {
        importAndDispose(getKernel(), complexSTEP);
      })
    );
  });

  afterAll(() => {
    printResults(results);
    ALL_RESULTS.push(...results);
  });
});

afterAll(() => {
  printResults(ALL_RESULTS);
});
