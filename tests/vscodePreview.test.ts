import { basename } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const PREVIEW_MODULE = '../packages/brepjs-vscode/src/preview.js';
const CLI_MODULE = '../packages/brepjs-vscode/src/cli.js';

interface FakeWebview {
  posted: { type: string; glbUri?: string | null }[];
  receive(message: { type: string }): void;
}

const editor = vi.hoisted(() => ({ columns: [] as unknown[] }));

function fakeWebview(): FakeWebview {
  const posted: FakeWebview['posted'] = [];
  let listener: (message: { type: string }) => void = () => undefined;
  return Object.assign(
    {
      options: {},
      html: '',
      asWebviewUri: (uri: object) => uri,
      onDidReceiveMessage: (next: typeof listener) => {
        listener = next;
      },
      postMessage: (message: FakeWebview['posted'][number]) => posted.push(message),
    },
    {
      posted,
      receive: (message: { type: string }) => {
        listener(message);
      },
    }
  );
}

vi.mock('vscode', () => {
  const uri = (path: string, query = ''): object => ({
    with: (change: { query: string }) => uri(path, change.query),
    toString: () => `file://${path}${query && `?${query}`}`,
  });
  return {
    Uri: { file: uri, joinPath: (_base: object, ...parts: string[]) => uri(parts.join('/')) },
    ViewColumn: { Beside: -2 },
    window: {
      createWebviewPanel: () => {
        const webview = fakeWebview();
        editor.columns.push(webview);
        return { webview, onDidDispose: () => undefined };
      },
    },
  };
});

const REPORT = { ok: true, shapeType: 'Solid', checks: [], measurements: {}, errors: [] };

async function previewManager() {
  const { BrepPreviewManager } = await import(PREVIEW_MODULE);
  return new BrepPreviewManager({ extensionUri: {}, subscriptions: [] });
}

describe('vscode preview', () => {
  beforeEach(() => {
    editor.columns.length = 0;
  });

  it('shows the last result in a column that opens after the verify', async () => {
    const preview = await previewManager();
    preview.update('part.brep.ts', REPORT, '/tmp/part.glb');
    preview.openInColumn();
    const [column] = editor.columns as FakeWebview[];
    expect(column?.posted).toEqual([]);

    column?.receive({ type: 'ready' });
    expect(column?.posted).toHaveLength(1);
    expect(column?.posted[0]).toMatchObject({ type: 'update', filePath: 'part.brep.ts' });
  });

  it('shows a failed verify in a column that opens after it, not the last model', async () => {
    const preview = await previewManager();
    preview.update('part.brep.ts', REPORT, '/tmp/part.glb');
    preview.showLoading('part.brep.ts');
    preview.showError('syntax error', 'part.brep.ts');
    preview.openInColumn();
    const [column] = editor.columns as FakeWebview[];

    column?.receive({ type: 'ready' });
    expect(column?.posted).toEqual([
      { type: 'error', message: 'syntax error', filePath: 'part.brep.ts' },
    ]);
  });

  it('gives each result of a part its own model address', async () => {
    const preview = await previewManager();
    const webview = fakeWebview();
    preview.resolveWebviewView({ webview, onDidDispose: () => undefined });
    preview.update('part.brep.ts', REPORT, '/tmp/part.glb');
    preview.update('part.brep.ts', REPORT, '/tmp/part.glb');
    webview.receive({ type: 'ready' });

    const [first, second, replayed] = webview.posted.map((message) => message.glbUri);
    expect(first).toMatch(/^file:\/\/\/tmp\/part\.glb/);
    expect(second).not.toBe(first);
    expect(replayed).toBe(second);
  });

  it('gives each part its own model file with a short name', async () => {
    const { previewGlbPath } = await import(CLI_MODULE);
    const name = (part: string) => basename(previewGlbPath(part) as string);
    expect(name('/parts/a_b.brep.ts')).toBe(name('/parts/a_b.brep.ts'));
    expect(name('/parts/a_b.brep.ts')).not.toBe(name('/parts/a-b.brep.ts'));
    expect(name(`/${'long/'.repeat(100)}part.brep.ts`).length).toBeLessThan(100);
  });
});
