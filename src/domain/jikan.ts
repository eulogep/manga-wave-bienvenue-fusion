import { normalizeQuery } from './canonicalSearch.ts';

/**
 * Jikan (https://jikan.moe, github.com/jikan-me/jikan) is the open-source,
 * read-only REST API for MyAnimeList. This module holds the pure parts of
 * the integration — response normalisation, title matching, rate limiting —
 * so they can be tested without the network.
 */

export const JIKAN_API_BASE = 'https://api.jikan.moe/v4';
/** Jikan's public limits: 3 requests per second and 60 per minute. */
export const JIKAN_RATE_LIMITS = [
  { max: 3, windowMs: 1_000 },
  { max: 60, windowMs: 60_000 },
] as const;

type JikanNamed = { mal_id?: number; name?: string; type?: string; url?: string };

/** The subset of a Jikan v4 manga resource that Manga Wave reads. */
export type JikanMangaRaw = {
  mal_id: number;
  url?: string | null;
  images?: { jpg?: { image_url?: string | null; large_image_url?: string | null }; webp?: { image_url?: string | null; large_image_url?: string | null } };
  title?: string | null;
  title_english?: string | null;
  title_japanese?: string | null;
  title_synonyms?: string[] | null;
  titles?: Array<{ type?: string; title?: string }> | null;
  type?: string | null;
  chapters?: number | null;
  volumes?: number | null;
  status?: string | null;
  publishing?: boolean | null;
  published?: { from?: string | null; to?: string | null; string?: string | null } | null;
  score?: number | null;
  scored_by?: number | null;
  rank?: number | null;
  popularity?: number | null;
  members?: number | null;
  favorites?: number | null;
  synopsis?: string | null;
  authors?: JikanNamed[] | null;
  serializations?: JikanNamed[] | null;
  genres?: JikanNamed[] | null;
  themes?: JikanNamed[] | null;
  demographics?: JikanNamed[] | null;
};

export type JikanManga = {
  malId: number;
  url: string;
  title: string;
  titleEnglish: string | null;
  titleJapanese: string | null;
  allTitles: string[];
  coverUrl: string | null;
  type: string | null;
  chapters: number | null;
  volumes: number | null;
  status: JikanStatus;
  publishedLabel: string | null;
  year: number | null;
  score: number | null;
  scoredBy: number | null;
  rank: number | null;
  popularity: number | null;
  members: number | null;
  favorites: number | null;
  synopsis: string | null;
  authors: string[];
  serializations: string[];
  genres: string[];
  demographics: string[];
};

export type JikanStatus = 'publishing' | 'finished' | 'hiatus' | 'discontinued' | 'upcoming' | 'unknown';

export type JikanRecommendation = {
  malId: number;
  title: string;
  coverUrl: string | null;
  url: string;
  votes: number;
};

export type JikanRecommendationRaw = {
  entry?: { mal_id?: number; url?: string; title?: string; images?: JikanMangaRaw['images'] };
  votes?: number;
};

export const jikanTopFilters = ['bypopularity', 'publishing', 'favorite', 'upcoming'] as const;
export type JikanTopFilter = typeof jikanTopFilters[number];

export const jikanTopFilterLabels: Record<JikanTopFilter, string> = {
  bypopularity: 'Les plus populaires',
  publishing: 'En cours de publication',
  favorite: 'Les plus aimés',
  upcoming: 'À paraître',
};

const statusMap: Record<string, JikanStatus> = {
  publishing: 'publishing',
  finished: 'finished',
  'on hiatus': 'hiatus',
  discontinued: 'discontinued',
  'not yet published': 'upcoming',
};

export const jikanStatusLabels: Record<JikanStatus, string> = {
  publishing: 'En cours',
  finished: 'Terminé',
  hiatus: 'En pause',
  discontinued: 'Arrêté',
  upcoming: 'À paraître',
  unknown: 'Inconnu',
};

export const parseJikanStatus = (status: string | null | undefined): JikanStatus =>
  statusMap[(status || '').trim().toLowerCase()] || 'unknown';

/** MAL lists authors as "Oda, Eiichirou"; show them as "Eiichirou Oda". */
export const formatJikanPersonName = (name: string) => {
  const parts = name.split(',').map((part) => part.trim()).filter(Boolean);
  return parts.length === 2 ? `${parts[1]} ${parts[0]}` : name.trim();
};

const imageOf = (images: JikanMangaRaw['images']) =>
  images?.webp?.large_image_url || images?.jpg?.large_image_url || images?.jpg?.image_url || images?.webp?.image_url || null;

const names = (items: JikanNamed[] | null | undefined) =>
  (items || []).map((item) => item.name?.trim()).filter((name): name is string => Boolean(name));

const finiteOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export function normalizeJikanManga(raw: JikanMangaRaw): JikanManga {
  const title = raw.title?.trim() || raw.title_english?.trim() || 'Titre sans nom';
  const allTitles = [...new Set([
    title,
    raw.title_english,
    raw.title_japanese,
    ...(raw.title_synonyms || []),
    ...(raw.titles || []).map((entry) => entry.title),
  ].map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
  const from = raw.published?.from ? new Date(raw.published.from) : null;
  return {
    malId: raw.mal_id,
    url: raw.url || `https://myanimelist.net/manga/${raw.mal_id}`,
    title,
    titleEnglish: raw.title_english?.trim() || null,
    titleJapanese: raw.title_japanese?.trim() || null,
    allTitles,
    coverUrl: imageOf(raw.images),
    type: raw.type || null,
    chapters: finiteOrNull(raw.chapters),
    volumes: finiteOrNull(raw.volumes),
    status: parseJikanStatus(raw.status),
    publishedLabel: raw.published?.string?.trim() || null,
    year: from && !Number.isNaN(from.getTime()) ? from.getUTCFullYear() : null,
    score: finiteOrNull(raw.score),
    scoredBy: finiteOrNull(raw.scored_by),
    rank: finiteOrNull(raw.rank),
    popularity: finiteOrNull(raw.popularity),
    members: finiteOrNull(raw.members),
    favorites: finiteOrNull(raw.favorites),
    // MAL appends "[Written by MAL Rewrite]" style credits; drop them.
    synopsis: raw.synopsis?.replace(/\s*\[Written by [^\]]*\]\s*$/i, '').trim() || null,
    authors: names(raw.authors).map(formatJikanPersonName),
    serializations: names(raw.serializations),
    genres: [...names(raw.genres), ...names(raw.themes)],
    demographics: names(raw.demographics),
  };
}

export function normalizeJikanRecommendations(raw: JikanRecommendationRaw[], limit = 12): JikanRecommendation[] {
  const seen = new Set<number>();
  const result: JikanRecommendation[] = [];
  for (const item of raw) {
    const id = item.entry?.mal_id;
    if (!id || seen.has(id) || !item.entry?.title) continue;
    seen.add(id);
    result.push({
      malId: id,
      title: item.entry.title,
      coverUrl: imageOf(item.entry.images),
      url: item.entry.url || `https://myanimelist.net/manga/${id}`,
      votes: finiteOrNull(item.votes) || 0,
    });
  }
  return result.sort((a, b) => b.votes - a.votes).slice(0, limit);
}

/**
 * Picks the MyAnimeList entry that is the same work as a Manga Wave title.
 * Only an exact match of normalised titles counts, so a sequel, spin-off or
 * novel adaptation is never shown as the work itself. Among exact matches,
 * the most-followed entry wins (it is the main series, not a one-shot).
 */
export function pickJikanMatch(titles: string[], candidates: JikanManga[]): JikanManga | null {
  const wanted = new Set(titles.map(normalizeQuery).filter(Boolean));
  if (!wanted.size) return null;
  const matches = candidates.filter((candidate) => candidate.allTitles.some((title) => wanted.has(normalizeQuery(title))));
  if (!matches.length) return null;
  // Light novels share titles with their manga; prefer comic formats.
  const comicTypes = new Set(['manga', 'manhwa', 'manhua', 'one-shot', 'doujinshi', 'oel']);
  const rank = (entry: JikanManga) => [
    entry.type && comicTypes.has(entry.type.toLowerCase()) ? 1 : 0,
    entry.members || 0,
  ];
  return [...matches].sort((a, b) => {
    const [ta, ma] = rank(a), [tb, mb] = rank(b);
    return tb - ta || mb - ma || a.malId - b.malId;
  })[0];
}

/**
 * Finds the Manga Wave work for a MyAnimeList entry, by exact normalised title
 * or alias, so MAL lists can link straight to a readable page.
 */
export function findCatalogWorkForJikan<T extends { id: number; title: string; aliases: string[] }>(
  titles: string[],
  catalog: T[],
): T | null {
  const wanted = new Set(titles.map(normalizeQuery).filter(Boolean));
  if (!wanted.size) return null;
  return catalog.find((work) => [work.title, ...(work.aliases || [])].some((title) => wanted.has(normalizeQuery(title)))) || null;
}

/**
 * How long to wait before the next request so that every window in
 * JIKAN_RATE_LIMITS stays under its maximum. `history` holds the start times
 * of earlier requests, oldest first.
 */
export function jikanRequestDelay(history: number[], now: number, limits: ReadonlyArray<{ max: number; windowMs: number }> = JIKAN_RATE_LIMITS) {
  let delay = 0;
  for (const { max, windowMs } of limits) {
    const recent = history.filter((time) => time > now - windowMs);
    if (recent.length >= max) {
      const oldestThatMustExpire = recent[recent.length - max];
      delay = Math.max(delay, oldestThatMustExpire + windowMs - now);
    }
  }
  return delay;
}

export const formatCompactCount = (value: number | null) =>
  value === null ? null : new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
