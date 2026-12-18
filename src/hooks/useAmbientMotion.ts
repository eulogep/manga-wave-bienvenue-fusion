import { useCallback, useEffect, useState } from 'react';

const KEY = 'mw-ambient-motion';
const EVENT = 'mw-ambient-motion-changed';
const QUERY = '(prefers-reduced-motion: reduce)';

const wanted = () => {
  try { return window.localStorage.getItem(KEY) !== 'off'; } catch { return true; }
};

/** One switch for every animated backdrop, remembered on this device; the system setting always wins. */
export function useAmbientMotion() {
  const [on, setOn] = useState(wanted);
  const [reduced, setReduced] = useState(() => window.matchMedia(QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const syncMedia = () => setReduced(media.matches);
    const sync = (event: Event) => setOn(event instanceof CustomEvent ? Boolean(event.detail) : wanted());
    media.addEventListener('change', syncMedia);
    window.addEventListener(EVENT, sync); window.addEventListener('storage', sync);
    return () => {
      media.removeEventListener('change', syncMedia);
      window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !on;
    try { window.localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* applies to this visit only */ }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }, [on]);

  return { moving: on && !reduced, reduced, toggle };
}
