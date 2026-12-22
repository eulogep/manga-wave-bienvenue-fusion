import { normalizeQuery, type SearchWork } from './canonicalSearch.ts';
import { MOODS, moodForGenres, type MangaMood, type MoodKey } from './mangaMood.ts';

/**
 * The weekly issue: composed from the catalogue by rule, never by hand, and the same for
 * every reader. An issue only uses works that were in the catalogue when its week began,
 * so an issue does not change once it is out and back issues stay readable.
 */
const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Monday of issue 1: the first full week after the catalogue opened. */
const FIRST_ISSUE = Date.UTC(2026, 7, 31);
const MOOD_ORDER: readonly MoodKey[] = ['choc', 'coeur', 'frisson', 'merveille', 'rire', 'calme'];
/** Sushi-Scan left this domain: its images no longer answer. */
const DEAD_COVERS = /^https?:\/\/sushiscan\.fr\//;
const PRIVATE_GENRES = new Set(['Smut', 'Mature', 'Ecchi', 'Harem']);

export type IssueStory = { work: SearchWork; mood: MangaMood };
export type Issue = { number: number; start: Date; mood: MangaMood; cover: IssueStory; stories: IssueStory[] };

/** Issue on sale on the reader's own calendar day: it changes on Monday, wherever they live. */
export function currentIssueNumber(now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.floor((today - FIRST_ISSUE) / WEEK) + 1);
}

export const issueStart = (number: number) => new Date(FIRST_ISSUE + (number - 1) * WEEK);

/** A past or current issue number; anything else falls back to the current issue. */
export function parseIssueNumber(value: string | null | undefined, current: number): number {
  const number = /^\d{1,5}$/.test(value || '') ? Number(value) : NaN;
  return number >= 1 && number <= current ? number : current;
}

export function issueDateLabel(start: Date): string {
  const label = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(start);
  return `semaine du ${label.replace(/^1 /, '1er ')}`;
}

/**
 * Fit to be shown to anyone, on a page nobody asked to filter. A work with no genre at all is
 * left out: nothing tells whether it is explicit, and its mood would be a guess.
 */
export const isPublicCover = (work: SearchWork) => Boolean(work.cover_image && !DEAD_COVERS.test(work.cover_image) && work.title.trim())
  && work.genre.length > 0
  && work.content_rating !== 'erotica' && work.content_rating !== 'suggestive'
  && !work.genre.some((genre) => PRIVATE_GENRES.has(genre));

/** Small, stable integer hash: shuffles ids the same way on every device. */
export function mix(value: number): number {
  let hash = value | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * One entry per title. Sources re-import the same series under a new address, and the images of
 * the older copies stop answering: the latest copy is the one still alive.
 */
export function latestCopies(works: readonly SearchWork[]): SearchWork[] {
  const byTitle = new Map<string, SearchWork>();
  for (const work of works) {
    const title = normalizeQuery(work.title) || String(work.id);
    const known = byTitle.get(title);
    if (!known || work.id > known.id) byTitle.set(title, work);
  }
  return [...byTitle.values()];
}

export function composeIssue(catalog: readonly SearchWork[], number: number): Issue | null {
  const start = issueStart(number);
  const pools = new Map<MoodKey, SearchWork[]>();
  const eligible = latestCopies(catalog.filter((work) => isPublicCover(work) && Date.parse(work.created_at) < start.getTime()));
  for (const work of eligible) {
    const mood = moodForGenres(work.genre).key;
    pools.set(mood, [...(pools.get(mood) || []), work]);
  }
  const lead = (number - 1) % MOOD_ORDER.length;
  const stories: IssueStory[] = [];
  for (let step = 0; step < MOOD_ORDER.length; step += 1) {
    const mood = MOOD_ORDER[(lead + step) % MOOD_ORDER.length];
    const pool = (pools.get(mood) || []).sort((left, right) => mix(left.id) - mix(right.id) || left.id - right.id);
    // Walking the shuffled pool brings every work to the front page before any repeats.
    if (pool.length) stories.push({ work: pool[(number - 1) % pool.length], mood: MOODS[mood] });
  }
  if (!stories.length) return null;
  return { number, start, mood: stories[0].mood, cover: stories[0], stories: stories.slice(1) };
}
