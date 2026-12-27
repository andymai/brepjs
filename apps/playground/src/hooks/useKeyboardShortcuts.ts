import { useEffect, useRef } from 'react';
import { findShortcut, type ShortcutDef } from '../lib/shortcuts';

type ShortcutActions = Record<string, () => void>;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  // Monaco renders a textarea inside `.monaco-editor`, but the focused element
  // can be an inner div with role="textbox" — cover both.
  return target.closest('.monaco-editor') !== null;
}

export function useKeyboardShortcuts(actions: ShortcutActions, shortcuts: ShortcutDef[]) {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const def = findShortcut(e, shortcutsRef.current, isEditableTarget(e.target));
      if (!def) return;
      e.preventDefault();
      const action = actionsRef.current[def.id] as (() => void) | undefined;
      if (action) action();
    };
    // Bubble phase, not capture: lets Monaco handle text-editing keys first
    // (e.g. Backspace, arrow keys) without our handler ever seeing them.
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('keydown', handler);
    };
  }, []);
}
