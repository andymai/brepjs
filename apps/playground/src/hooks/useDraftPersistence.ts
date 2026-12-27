import { useEffect } from 'react';
import { usePlaygroundStore } from '../stores/playgroundStore';
import { DEFAULT_CODE } from '../lib/constants';
import { decodeShare, hasShareParams } from '../lib/urlCodec';

// v2 carries `{ code, hasUserEdit }`; v1 was a bare string.
const DRAFT_KEY = 'brepjs-playground-draft-v2';
const LEGACY_DRAFT_KEY = 'brepjs-playground-draft';
const DEBOUNCE_MS = 500;

interface Draft {
  code: string;
  hasUserEdit: boolean;
}

function saveDraft(draft: Draft): void {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

function readDraft(): Draft | null {
  try {
    const legacy = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacy && legacy !== DEFAULT_CODE && !localStorage.getItem(DRAFT_KEY)) {
      const draft = { code: legacy, hasUserEdit: true };
      try {
        saveDraft(draft);
        localStorage.removeItem(LEGACY_DRAFT_KEY);
      } catch {
        // The storage is full: the old key stays the only copy.
      }
      return draft;
    }
    localStorage.removeItem(LEGACY_DRAFT_KEY);

    const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Partial<Draft>;
    if (typeof parsed.code !== 'string') return null;
    return { code: parsed.code, hasUserEdit: !!parsed.hasUserEdit };
  } catch {
    return null;
  }
}

function writeDraft(code: string): void {
  try {
    saveDraft({ code, hasUserEdit: code !== DEFAULT_CODE });
  } catch {
    // best-effort: localStorage can throw under quota or privacy settings.
  }
}

function restoreDraft(): void {
  if (hasShareParams(new URL(window.location.href))) return;

  const draft = readDraft();
  if (!draft) return;
  // `hasUserEdit:false` means the draft was the default at save time, so a
  // newer DEFAULT_CODE shipping in this build should win — restoring would
  // pin the user to a stale (and possibly broken) example.
  if (!draft.hasUserEdit) return;
  if (draft.code === DEFAULT_CODE) return;
  usePlaygroundStore.getState().setCode(draft.code);
}

/**
 * Persists the editor code to localStorage so an accidental tab close doesn't
 * lose unrun work. At the start, restores the draft only when the URL has no
 * share params — share links always win because they were chosen explicitly.
 *
 * Start it before useUrlState settles the URL: the code of a share link is not
 * the user's own work, so it must not replace their draft until they edit it.
 */
export function startDraftPersistence(): () => void {
  restoreDraft();

  const sharedCode = decodeShare(new URL(window.location.href))?.code;
  let hasEdit = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = usePlaygroundStore.subscribe(({ code }, previous) => {
    if (code === previous.code) return;
    clearTimeout(timer);
    if (code === sharedCode && !hasEdit) return;
    hasEdit = true;
    timer = setTimeout(() => {
      writeDraft(code);
    }, DEBOUNCE_MS);
  });

  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

export function useDraftPersistence() {
  useEffect(startDraftPersistence, []);
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(LEGACY_DRAFT_KEY);
  } catch {
    // best-effort
  }
}
