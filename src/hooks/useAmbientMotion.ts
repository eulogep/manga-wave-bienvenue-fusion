import { useCallback, useEffect, useState } from 'react';
import {
  preferenceFor,
  resolveAmbientTheme,
  type AmbientThemePreference,
} from '@/domain/seasonalTheme';

const KEY = 'mw-ambient-motion';
const EVENT = 'mw-ambient-motion-changed';
const QUERY = '(prefers-reduced-motion: reduce)';

const THEME_KEY = 'mw-ambient-theme';
const THEME_EVENT = 'mw-ambient-theme-changed';

const wanted = () => {
  try { return window.localStorage.getItem(KEY) !== 'off'; } catch { return true; }
};

const readThemePreference = (): AmbientThemePreference => {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (raw === 'christmas' || raw === 'default' || raw === 'auto') return raw;
  } catch {
    // Storage unavailable; fall back to seasonal auto mode.
  }
  return 'auto';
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

/** Seasonal ambient theme (defaults to Christmas automatically from Dec 1 to Jan 6). */
export function useAmbientTheme() {
  const [preference, setPreference] = useState<AmbientThemePreference>(readThemePreference);

  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof CustomEvent && (event.detail === 'auto' || event.detail === 'default' || event.detail === 'christmas')) {
        setPreference(event.detail);
      } else {
        setPreference(readThemePreference());
      }
    };
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const theme = resolveAmbientTheme(preference);

  const toggleTheme = useCallback(() => {
    const next = preferenceFor(theme === 'christmas' ? 'default' : 'christmas');
    try { window.localStorage.setItem(THEME_KEY, next); } catch { /* applies to this visit only */ }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  }, [theme]);

  return { preference, theme, toggleTheme };
}
