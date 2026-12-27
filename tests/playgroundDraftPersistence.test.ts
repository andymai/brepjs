import { compressToEncodedURIComponent } from 'lz-string';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HOOK_MODULE = '../apps/playground/src/hooks/useDraftPersistence.js';
const STORE_MODULE = '../apps/playground/src/stores/playgroundStore.js';
const DRAFT_KEY = 'brepjs-playground-draft-v2';
const LEGACY_DRAFT_KEY = 'brepjs-playground-draft';
const PLAYGROUND = 'https://brepjs.dev/playground/';

const storage = new Map<string, string>();
const page = { location: { href: PLAYGROUND } };
let stop: () => void = () => undefined;

function shareUrl(code: string): string {
  return `${PLAYGROUND}?code=${compressToEncodedURIComponent(code)}`;
}

function savedCode(): string | undefined {
  const raw = storage.get(DRAFT_KEY);
  return raw === undefined ? undefined : (JSON.parse(raw) as { code: string }).code;
}

async function editorStore(): Promise<{ getState(): { code: string; setCode(c: string): void } }> {
  return (await import(STORE_MODULE)).usePlaygroundStore;
}

async function openAt(href: string): Promise<(code: string) => void> {
  page.location.href = href;
  stop = (await import(HOOK_MODULE)).startDraftPersistence();
  const store = await editorStore();
  return (code) => {
    store.getState().setCode(code);
    vi.advanceTimersByTime(500);
  };
}

describe('playground draft persistence', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    storage.clear();
    vi.stubGlobal('window', page);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('saves the edits made after a run puts the code in the URL', async () => {
    const edit = await openAt(PLAYGROUND);
    edit('box(1)');
    page.location.href = shareUrl('box(1)');
    edit('box(2)');
    expect(savedCode()).toBe('box(2)');
  });

  it('keeps the draft when a share link loads its code', async () => {
    storage.set(DRAFT_KEY, JSON.stringify({ code: 'mine()', hasUserEdit: true }));
    const edit = await openAt(shareUrl('theirs()'));
    edit('theirs()');
    expect(savedCode()).toBe('mine()');
  });

  it('saves an edit of the code that a share link loaded', async () => {
    const edit = await openAt(shareUrl('theirs()'));
    edit('theirs()');
    edit('theirs().mirror()');
    expect(savedCode()).toBe('theirs().mirror()');
  });

  it('saves an undo back to the code that a share link loaded', async () => {
    const edit = await openAt(shareUrl('theirs()'));
    edit('theirs()');
    edit('theirs().mirror()');
    edit('theirs()');
    expect(savedCode()).toBe('theirs()');
  });

  it('restores a draft from the old format and saves it in the new one at once', async () => {
    storage.set(LEGACY_DRAFT_KEY, 'old()');
    await openAt(PLAYGROUND);
    stop();
    expect((await editorStore()).getState().code).toBe('old()');
    expect(savedCode()).toBe('old()');
    expect(storage.has(LEGACY_DRAFT_KEY)).toBe(false);
  });

  it('restores and keeps a draft in the old format when the storage is full', async () => {
    storage.set(LEGACY_DRAFT_KEY, 'old()');
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    await openAt(PLAYGROUND);
    expect((await editorStore()).getState().code).toBe('old()');
    expect(storage.get(LEGACY_DRAFT_KEY)).toBe('old()');
  });
});
