import { useEffect, useState } from 'react';
import { NEW_YEAR, nextTick, parsePreview } from '@/domain/newYear';

/** The device clock is trusted unless it is off by more than this: the server date is only precise to a second. */
const TOLERANCE = 5_000;
const EVENT = 'mw-season-clock';

const previewed = typeof window === 'undefined' ? null : parsePreview(new URLSearchParams(window.location.search).get('apercu'));
let shift = previewed === null ? 0 : previewed - Date.now();
let synced = previewed !== null;

/** True when the page shows another date, asked for with `?apercu=2026-12-31T23:59:30`. */
export const isPreview = previewed !== null;
export const seasonNow = () => Date.now() + shift;

/** Compares the device with our own server once per visit, so a wrong clock does not miss midnight. */
export async function syncSeasonClock() {
  if (synced) return;
  synced = true;
  try {
    const sent = Date.now();
    const response = await fetch('/robots.txt', { method: 'HEAD', cache: 'no-store' });
    const date = Date.parse(response.headers.get('date') || '');
    const gap = date + 500 - (sent + Date.now()) / 2;
    if (Number.isFinite(gap) && Math.abs(gap) > TOLERANCE) { shift = gap; window.dispatchEvent(new Event(EVENT)); }
  } catch { /* offline: the device clock will do */ }
}

/**
 * The current time, refreshed on whole steps before midnight. Always read again from the
 * clock, never counted down: a sleeping laptop or a background tab wakes up on the right second.
 * `step` returns null once there is nothing left to wait for.
 */
export function useSeasonNow(step: (now: number) => number | null, clock: () => number = seasonNow): number {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const time = clock();
      setNow(time);
      window.clearTimeout(timer);
      const every = step(time);
      if (every !== null) timer = window.setTimeout(tick, Math.min(nextTick(time, every), 3_600_000) + 4);
    };
    const wake = () => { if (!document.hidden) tick(); };
    tick();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake); window.addEventListener('focus', wake); window.addEventListener(EVENT, tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake); window.removeEventListener('focus', wake); window.removeEventListener(EVENT, tick);
    };
  }, [step, clock]);
  return now;
}

/** Every second until midnight, then only when the season closes. */
export const everySecond = (now: number) => (now < NEW_YEAR.turns ? 1000 : now < NEW_YEAR.closes ? 60_000 : null);
/** Every minute, then every second for the last two minutes. */
export const everyMinute = (now: number) => (now < NEW_YEAR.turns && NEW_YEAR.turns - now <= 121_000 ? 1000 : now < NEW_YEAR.closes ? 60_000 : null);
