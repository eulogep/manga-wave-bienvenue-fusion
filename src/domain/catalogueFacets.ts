import { genreLabel } from './genres.ts';

export type GenreFacet = {
  genre: string;
  label: string;
  count: number;
};

export type TypeFacet = {
  type: 'manga' | 'manhwa' | 'manhua';
  label: string;
  count: number;
};

/**
 * Curated list of popular manga/manhwa/webtoon tropes and genres inspired by
 * Mangas Kaï's high-signal filter bar. Only genres actually present in the
 * loaded catalogue are surfaced with their live count.
 */
export const CURATED_MICRO_GENRES = [
  'Action',
  'Fantasy',
  'Isekai',
  'Romance',
  'Adventure',
  'Drama',
  'Comedy',
  'Supernatural',
  'Martial Arts',
  'Mystery',
  'Psychological',
  'Sci-Fi',
  'Horror',
  'Historical',
  'Slice of Life',
  'Murim',
  'Regression',
  'Dark Fantasy',
  'Seinen',
  'Shonen',
] as const;

const TYPE_LABELS: Record<TypeFacet['type'], string> = {
  manga: 'Manga',
  manhwa: 'Manhwa',
  manhua: 'Manhua',
};

export function buildGenreFacets(
  works: ReadonlyArray<{ genre?: ReadonlyArray<string> | null }>,
): GenreFacet[] {
  const counts = new Map<string, number>();
  for (const work of works) {
    if (!work.genre) continue;
    const seenInWork = new Set<string>();
    for (const raw of work.genre) {
      const key = raw?.trim();
      if (!key || seenInWork.has(key)) continue;
      seenInWork.add(key);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([genre, count]) => ({
      genre,
      label: genreLabel(genre),
      count,
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'fr'));
}

export function buildTypeFacets(
  works: ReadonlyArray<{ manga_type?: string | null }>,
): TypeFacet[] {
  const counts: Record<TypeFacet['type'], number> = {
    manga: 0,
    manhwa: 0,
    manhua: 0,
  };
  for (const work of works) {
    const raw = (work.manga_type || '').trim().toLowerCase();
    if (raw === 'manga' || raw === 'manhwa' || raw === 'manhua') {
      counts[raw] += 1;
    }
  }
  return (['manga', 'manhwa', 'manhua'] as const).map((type) => ({
    type,
    label: TYPE_LABELS[type],
    count: counts[type],
  }));
}

/**
 * Returns the top micro-genres / tropes with live counts, prioritizing
 * CURATED_MICRO_GENRES (when present) followed by the highest-count remaining genres.
 */
export function buildTopMicroGenreFacets(
  works: ReadonlyArray<{ genre?: ReadonlyArray<string> | null }>,
  limit = 18,
): GenreFacet[] {
  const all = buildGenreFacets(works);
  if (limit <= 0) return [];
  const byKey = new Map(all.map((facet) => [facet.genre, facet]));
  const picked: GenreFacet[] = [];
  const used = new Set<string>();

  for (const curated of CURATED_MICRO_GENRES) {
    const facet = byKey.get(curated);
    if (facet && !used.has(facet.genre)) {
      picked.push(facet);
      used.add(facet.genre);
    }
    if (picked.length >= limit) return picked;
  }

  for (const facet of all) {
    if (used.has(facet.genre)) continue;
    picked.push(facet);
    used.add(facet.genre);
    if (picked.length >= limit) break;
  }

  return picked;
}
