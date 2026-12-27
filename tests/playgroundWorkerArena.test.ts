import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getKernel } from '@/index.js';
import { currentKernel, initKernel } from './setup.js';

const WORKER_ENTRY = '../apps/playground/src/workers/cad.worker.js';

interface RawKernel {
  getShapeCount(): number;
}
interface RawModule {
  OcctKernel: new () => RawKernel;
}
interface WorkerMessage {
  type: string;
  id?: string;
  meshes?: { position: Float32Array }[];
  error?: string;
  ifc?: ArrayBuffer;
}

let workerKernel: RawKernel | undefined;
let sendToWorker: (data: object) => void;
let requestCount = 0;
const posted: WorkerMessage[] = [];

function shapeCount(): number {
  if (!workerKernel) throw new Error('the worker made no kernel');
  return workerKernel.getShapeCount();
}

function shapesAreReleased(): Promise<void> {
  return vi.waitFor(() => {
    expect(shapeCount()).toBe(0);
  });
}

function postCode(type: string, code: string): string {
  const id = `request-${++requestCount}`;
  sendToWorker({ type, id, code: `import * as b from 'brepjs/quick';\n${code}` });
  return id;
}

function answerTo(id: string): Promise<WorkerMessage> {
  return vi.waitFor(
    () => {
      const answer = posted.find((msg) => msg.id === id && msg.type !== 'eval-partial');
      if (!answer) throw new Error(`no answer to ${id}`);
      return answer;
    },
    { timeout: 20_000 }
  );
}

// Node cannot import a blob: URL, so each module source becomes a data: URL.
// The fragment makes every one a new module, as each blob: URL is.
function stubModuleBlobs(): void {
  const sources = new WeakMap<Blob, string>();
  let moduleCount = 0;
  class SourceBlob extends Blob {
    constructor(parts: ConstructorParameters<typeof Blob>[0], options?: { type?: string }) {
      super(parts, options);
      const text = [...(parts ?? [])].filter((part) => typeof part === 'string');
      sources.set(this, text.join(''));
    }
  }
  vi.stubGlobal('Blob', SourceBlob);
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const source = Buffer.from(sources.get(blob as Blob) ?? '').toString('base64');
    return `data:text/javascript;base64,${source}#${++moduleCount}`;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
}

function rawModule(): RawModule {
  const adapter = getKernel() as unknown as {
    retainedKernelOwner: { getRawModule(): RawModule };
  };
  return adapter.retainedKernelOwner.getRawModule();
}

describe.skipIf(currentKernel !== 'occt-wasm')('playground worker arena', () => {
  beforeAll(async () => {
    await initKernel();
    const occt = rawModule();
    const workerModule = Object.create(occt, {
      OcctKernel: {
        value: function () {
          workerKernel = new occt.OcctKernel();
          return workerKernel;
        },
      },
    }) as RawModule;

    stubModuleBlobs();
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('__testOcctModule', workerModule);
    vi.stubGlobal('__WASM_ASSET_HASHES__', {});
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('export default () => self.__testOcctModule;'))
    );
    vi.stubGlobal('postMessage', (msg: WorkerMessage) => posted.push(msg));
    vi.stubGlobal('addEventListener', (_type: string, listener: (e: object) => void) => {
      sendToWorker = (data) => {
        listener({ data });
      };
    });

    await import(WORKER_ENTRY);
    sendToWorker({ type: 'init' });
    await vi.waitFor(
      () => {
        expect(posted.map((msg) => msg.type)).toContain('init-done');
      },
      { timeout: 20_000 }
    );
  }, 30_000);

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    [
      'a shape and the shapes it was cut from',
      'const block = b.box(10, 10, 10);\nconst pin = b.cylinder(2, 20);\nexport default b.unwrap(b.cut(block, pin));',
      1,
    ],
    [
      'a list that shows one shape twice',
      'const block = b.box(10, 10, 10);\nexport default [b.color(block, "red"), block, b.sphere(3)];',
      3,
    ],
  ])('releases %s after a run', async (_name, code, meshCount) => {
    const answer = await answerTo(postCode('eval', code));
    expect(answer.type).toBe('eval-result');
    expect(answer.meshes).toHaveLength(meshCount);
    await shapesAreReleased();
  });

  it('releases the shapes of a run that throws', async () => {
    const code = 'export const block = b.box(10, 10, 10);\nthrow new Error("stop");';
    const answer = await answerTo(postCode('eval', code));
    expect(answer).toMatchObject({ type: 'eval-error', error: 'stop' });
    await shapesAreReleased();
  });

  it('releases the shapes of a cancelled run', async () => {
    const id = postCode('eval', 'export default b.box(10, 10, 11);');
    sendToWorker({ type: 'cancel', id });
    expect((await answerTo(id)).type).toBe('eval-cancelled');
    await shapesAreReleased();
  });

  it.each([
    ['export-stl', 'export-result'],
    ['export-step', 'export-step-result'],
  ])('releases the bodies and their compound after %s', async (request, result) => {
    const code = 'export default [b.box(10, 10, 10), b.sphere(3)];';
    expect((await answerTo(postCode(request, code))).type).toBe(result);
    await shapesAreReleased();
  });

  it('keeps the shapes until a deferred file is made', async () => {
    const code =
      'const block = b.box(2, 3, 4);\nconst ifc = async () => new Uint8Array([Math.round(b.unwrap(b.measureVolume(block)))]);\nexport default b.present(block, { ifc });';
    const answer = await answerTo(postCode('export-ifc', code));
    expect(answer.type).toBe('export-ifc-result');
    expect(new Uint8Array(answer.ifc ?? new ArrayBuffer(0))).toEqual(new Uint8Array([24]));
    await shapesAreReleased();
  });

  it('keeps the shapes of a run that is still open when another run ends', async () => {
    const slow = postCode(
      'eval',
      'const block = b.box(10, 10, 12);\nawait new Promise((done) => setTimeout(done, 200));\nexport default block;'
    );
    const fast = await answerTo(postCode('eval', 'export default b.box(5, 5, 5);'));
    expect(fast.meshes).toHaveLength(1);
    expect(shapeCount()).toBeGreaterThan(0);

    const answer = await answerTo(slow);
    expect(answer.type).toBe('eval-result');
    expect(answer.meshes?.[0]?.position.length).toBeGreaterThan(0);
    await shapesAreReleased();
  });
});
