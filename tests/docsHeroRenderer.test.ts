import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const RENDERER_MODULE = '../apps/docs/.vitepress/theme/components/codeCadRenderer.js';

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  WebGLRenderer: class {
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('three/addons/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    target = { set: vi.fn() };
    addEventListener = vi.fn();
    update = vi.fn();
    dispose = vi.fn();
  },
}));

const DATA = { program: '', bounds: { lo: [0, 0, 0], hi: [1, 1, 1] }, frames: [] };

const frames = new Map<number, (now: number) => void>();
let frameCount = 0;
let reportVisible: (isIntersecting: boolean) => void;
const disconnect = vi.fn();

function runFrame(): void {
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) frame(performance.now());
}

async function mountHero(): Promise<{ destroy(): void }> {
  const { mountCodeCad } = await import(RENDERER_MODULE);
  const canvas = { clientWidth: 100, clientHeight: 100 };
  return mountCodeCad(canvas, DATA, { dark: true, reduceMotion: false }) as { destroy(): void };
}

describe('docs hero renderer', () => {
  beforeEach(() => {
    frames.clear();
    disconnect.mockClear();
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    vi.stubGlobal('requestAnimationFrame', (frame: (now: number) => void) => {
      frames.set(++frameCount, frame);
      return frameCount;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          reportVisible = (isIntersecting) => {
            callback([{ isIntersecting }]);
          };
        }
        observe = () => {
          reportVisible(true);
        };
        disconnect = disconnect;
      }
    );
    reportVisible = () => undefined;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('draws only while the canvas is on screen', async () => {
    const hero = await mountHero();
    runFrame();
    expect(frames.size).toBe(1);

    reportVisible(false);
    expect(frames.size).toBe(0);

    reportVisible(true);
    runFrame();
    expect(frames.size).toBe(1);
    hero.destroy();
  });

  it('stops for good when it is destroyed', async () => {
    const hero = await mountHero();
    hero.destroy();
    expect(frames.size).toBe(0);
    expect(disconnect).toHaveBeenCalledTimes(1);

    reportVisible(true);
    expect(frames.size).toBe(0);
  });
});
