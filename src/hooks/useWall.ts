import { useCallback, useState } from 'react';
import { decodeWall, encodeWall, type Wall } from '@/domain/wall';

const KEY = 'mw-wall';
const UNDO_STEPS = 30;

export function readSavedWall(): Wall | null {
  try { return decodeWall(window.localStorage.getItem(KEY)); } catch { return null; }
}

/** The reader's own wall, kept on this device. `wall` stays null until there is one to show. */
export function useWall() {
  const [state, setState] = useState<{ wall: Wall | null; past: Wall[] }>(() => ({ wall: readSavedWall(), past: [] }));

  /** Shows a first wall without saving it: nothing is stored until the reader changes something. */
  const propose = useCallback((wall: Wall) => setState((now) => (now.wall ? now : { wall, past: [] })), []);

  const change = useCallback((update: (wall: Wall) => Wall, undoable = true) => setState((now) => {
    if (!now.wall) return now;
    const wall = update(now.wall);
    try { window.localStorage.setItem(KEY, encodeWall(wall)); } catch { /* private browsing: lasts for this visit */ }
    return { wall, past: undoable ? [...now.past, now.wall].slice(-UNDO_STEPS) : now.past };
  }), []);

  const undo = useCallback(() => setState((now) => {
    const wall = now.past[now.past.length - 1];
    if (!wall) return now;
    try { window.localStorage.setItem(KEY, encodeWall(wall)); } catch { /* private browsing */ }
    return { wall, past: now.past.slice(0, -1) };
  }), []);

  return { wall: state.wall, canUndo: state.past.length > 0, propose, change, undo };
}
