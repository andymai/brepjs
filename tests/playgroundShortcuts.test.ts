import { describe, expect, it } from 'vitest';
import {
  findShortcut,
  SHORTCUTS,
  type ShortcutDef,
  type ShortcutKeyEvent,
} from '../apps/playground/src/lib/shortcuts.js';

const press = (key: string, held: Partial<ShortcutKeyEvent> = {}): ShortcutKeyEvent => ({
  key,
  code: '',
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...held,
});

const ALL = Object.values(SHORTCUTS);

describe('playground shortcuts', () => {
  it('finds a shortcut by its chord, with Ctrl or Cmd', () => {
    expect(findShortcut(press('Enter', { ctrlKey: true }), ALL, false)?.id).toBe('run');
    expect(findShortcut(press('Enter', { metaKey: true }), ALL, false)?.id).toBe('run');
    expect(findShortcut(press('Enter'), ALL, false)).toBeUndefined();
  });

  it('reads the physical key of a backslash chord that has Shift', () => {
    const event = press('|', { code: 'Backslash', ctrlKey: true, shiftKey: true });
    expect(findShortcut(event, ALL, false)?.id).toBe('toggleEditor');
  });

  it('leaves the layout chords to the editor while the user types', () => {
    const event = press('b', { ctrlKey: true });
    expect(findShortcut(event, ALL, false)?.id).toBe('toggleOutput');
    expect(findShortcut(event, ALL, true)).toBeUndefined();
  });

  it('goes on to the next shortcut when the first one on a chord is off in the editor', () => {
    const chord = { key: 'b', ctrl: true, shift: false };
    const shortcuts: ShortcutDef[] = [
      { ...chord, id: 'viewport', label: 'Viewport', inEditor: false },
      { ...chord, id: 'anywhere', label: 'Anywhere' },
    ];
    expect(findShortcut(press('b', { ctrlKey: true }), shortcuts, true)?.id).toBe('anywhere');
  });
});
