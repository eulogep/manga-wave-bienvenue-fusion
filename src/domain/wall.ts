import type { SearchWork } from './canonicalSearch.ts';
import { MOODS, type MoodKey } from './mangaMood.ts';
import { isPublicCover, mix } from './kiosque.ts';
import { findSoundWord } from './soundWords.ts';

/**
 * A reader's wall: covers and sound words pinned by hand. Positions are percentages of the
 * wall, so one wall looks the same on a phone, on a desktop and in the exported picture.
 * Array order is stacking order.
 */
export type WallPaper = MoodKey | 'nuit';
export type WallFormat = 'paysage' | 'portrait';
type Placed = { key: string; x: number; y: number; size: number; tilt: number };
export type WallItem = Placed & ({ kind: 'cover'; id: number } | { kind: 'sound'; word: string });
export type Wall = { paper: WallPaper; format: WallFormat; lights: boolean; items: WallItem[] };

export const WALL_LIMIT = 40;
export const SIZE = { min: 8, max: 60 };
export const TILT_MAX = 45;
export const WALL_RATIO: Record<WallFormat, number> = { paysage: 3 / 2, portrait: 4 / 5 };
export const NIGHT = '#1d1b21';
export const wallColor = (paper: WallPaper) => (paper === 'nuit' ? NIGHT : MOODS[paper].paper);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10 || 0;

/** Keeps the centre on the wall, so nothing can be lost past an edge. */
export function settle<T extends Placed>(item: T): T {
  return {
    ...item,
    x: round(clamp(item.x, 0, 100)), y: round(clamp(item.y, 0, 100)),
    size: round(clamp(item.size, SIZE.min, SIZE.max)), tilt: round(clamp(item.tilt, -TILT_MAX, TILT_MAX)),
  };
}

let serial = 0;
export const nextKey = () => `i${(serial += 1)}`;

export const emptyWall = (format: WallFormat = 'paysage'): Wall => ({ paper: 'nuit', format, lights: true, items: [] });

/** A first wall that already looks lived-in: two loose rows of covers and two sound words. */
export function starterWall(works: readonly SearchWork[], format: WallFormat): Wall {
  const columns = format === 'paysage' ? 4 : 3;
  const rows = format === 'paysage' ? 2 : 3;
  const covers = works.filter(isPublicCover).slice(0, columns * rows);
  const items: WallItem[] = covers.map((work, index) => {
    const wobble = (salt: number) => (mix(work.id * 7 + salt) % 100) / 100 - 0.5;
    return settle({
      key: nextKey(), kind: 'cover', id: work.id,
      x: ((index % columns) + 0.5) * (100 / columns) + wobble(1) * 5,
      y: (format === 'paysage' ? 29 : 21) + Math.floor(index / columns) * (format === 'paysage' ? 45 : 30) + wobble(2) * 5,
      size: (format === 'paysage' ? 18 : 25) + wobble(3) * 4,
      tilt: wobble(4) * 14,
    });
  });
  if (covers.length) {
    items.push(settle({ key: nextKey(), kind: 'sound', word: 'coeur', x: format === 'paysage' ? 26 : 34, y: 54, size: format === 'paysage' ? 24 : 34, tilt: -9 }));
    items.push(settle({ key: nextKey(), kind: 'sound', word: 'choc', x: format === 'paysage' ? 77 : 70, y: format === 'paysage' ? 51 : 84, size: format === 'paysage' ? 22 : 32, tilt: 8 }));
  }
  return { ...emptyWall(format), items };
}

/* ── Sharing: the whole wall fits in the link, nothing is stored on a server. ── */

const PAPERS: readonly WallPaper[] = ['nuit', ...(Object.keys(MOODS) as MoodKey[])];

export function encodeWall(wall: Wall): string {
  const head = ['1', wall.paper, wall.format, wall.lights ? '1' : '0'].join('_');
  return [head, ...wall.items.map((item) => [
    item.kind === 'cover' ? `c${item.id}` : `s${item.word}`,
    ...[item.x, item.y, item.size, item.tilt].map((value) => Math.round(value * 10)),
  ].join('_'))].join('~');
}

/** Links come from anyone: unknown or damaged pieces are dropped, never trusted. */
export function decodeWall(value: string | null | undefined): Wall | null {
  if (!value || value.length > 4000) return null;
  const [head, ...pieces] = value.split('~');
  const [version, paper, format, lights] = head.split('_');
  if (version !== '1' || !PAPERS.includes(paper as WallPaper) || (format !== 'paysage' && format !== 'portrait')) return null;
  const items = pieces.slice(0, WALL_LIMIT).flatMap((piece): WallItem[] => {
    const [ref = '', ...rest] = piece.split('_');
    if (rest.length !== 4 || !rest.every((part) => /^-?\d{1,4}$/.test(part))) return [];
    const [x, y, size, tilt] = rest.map((part) => Number(part) / 10);
    const placed = { key: nextKey(), x, y, size, tilt };
    if (/^c\d{1,9}$/.test(ref) && Number(ref.slice(1)) > 0) return [settle({ ...placed, kind: 'cover', id: Number(ref.slice(1)) })];
    if (ref[0] === 's' && findSoundWord(ref.slice(1))) return [settle({ ...placed, kind: 'sound', word: ref.slice(1) })];
    return [];
  });
  return { paper: paper as WallPaper, format, lights: lights === '1', items };
}
