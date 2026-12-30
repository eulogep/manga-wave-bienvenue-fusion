import { normalizeMangaTitle } from './canonicalManga.ts';
import { SUWAYOMI_EXTENSION_IDS } from './suwayomiExtensions.ts';
import type { SourceSearchResult, SourceType } from '../integrations/sources/types.ts';

export const LIVE_FR_SOURCES: readonly SourceType[] = [
  'suwayomi',
  'stripstream',
  'mangasorigines',
  'scanvf',
  'sushiscan',
  'crunchyscan',
  'scantrad',
  'originmanga',
  'mangadex',
];

export const LIVE_ALL_SOURCES: readonly SourceType[] = [
  ...LIVE_FR_SOURCES,
  'mangapill',
  'mangakatana',
  'mangaread',
  'comicksource',
];

/** The extensions answer through 'suwayomi': they are ranked here but not asked a second time. */
const DISPLAY_ORDER: readonly SourceType[] = ['mangasorigines', ...SUWAYOMI_EXTENSION_IDS, ...LIVE_ALL_SOURCES];

const FRENCH_SOURCE_SET = new Set<SourceType>([...LIVE_FR_SOURCES, ...SUWAYOMI_EXTENSION_IDS]);

export type LiveSourceOffer = {
  source: SourceType;
  mangaId: string;
  url: string | null;
  isFrench: boolean;
};

export type GroupedLiveResult = {
  key: string;
  title: string;
  coverUrl: string | null;
  author: string | null;
  status: string | null;
  canonicalId: number | null;
  primarySource: SourceType;
  primaryMangaId: string;
  isFrenchPrimary: boolean;
  sources: LiveSourceOffer[];
};

export type CanonicalLookupWork = {
  id: number;
  title: string;
  aliases?: ReadonlyArray<string> | null;
};

export function isFrenchLiveSource(source: SourceType): boolean {
  return FRENCH_SOURCE_SET.has(source);
}

/**
 * Deduplicates live multi-source search results by normalized title, ranks
 * French sources first, and attaches the canonical Supabase id when matched.
 */
export function mergeLiveSearchResults(
  rawResults: ReadonlyArray<SourceSearchResult>,
  canonicalWorks: ReadonlyArray<CanonicalLookupWork> = [],
): GroupedLiveResult[] {
  const canonicalByTitle = new Map<string, number>();
  for (const work of canonicalWorks) {
    const mainKey = normalizeMangaTitle(work.title || '');
    if (mainKey && !canonicalByTitle.has(mainKey)) {
      canonicalByTitle.set(mainKey, work.id);
    }
    for (const alias of work.aliases || []) {
      const aliasKey = normalizeMangaTitle(alias || '');
      if (aliasKey && !canonicalByTitle.has(aliasKey)) {
        canonicalByTitle.set(aliasKey, work.id);
      }
    }
  }

  const groups = new Map<string, {
    key: string;
    title: string;
    coverUrl: string | null;
    author: string | null;
    status: string | null;
    canonicalId: number | null;
    offers: Map<string, LiveSourceOffer>;
  }>();

  for (const item of rawResults) {
    const cleanTitle = (item.title || '').trim();
    const key = normalizeMangaTitle(cleanTitle);
    if (!key || !item.id) continue;

    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        title: cleanTitle,
        coverUrl: item.coverUrl || null,
        author: item.author?.trim() || null,
        status: item.status?.trim() || null,
        canonicalId: canonicalByTitle.get(key) ?? null,
        offers: new Map(),
      };
      groups.set(key, group);
    } else {
      if (!group.coverUrl && item.coverUrl) group.coverUrl = item.coverUrl;
      if (!group.author && item.author?.trim()) group.author = item.author.trim();
      if (!group.status && item.status?.trim()) group.status = item.status.trim();
    }

    const offerKey = `${item.source}:${item.id}`;
    if (!group.offers.has(offerKey)) {
      group.offers.set(offerKey, {
        source: item.source,
        mangaId: item.id,
        url: item.url || null,
        isFrench: isFrenchLiveSource(item.source),
      });
    }
  }

  const ranked = Array.from(groups.values()).map((group): GroupedLiveResult => {
    const sourceList = Array.from(group.offers.values()).sort((left, right) => {
      if (left.isFrench !== right.isFrench) return left.isFrench ? -1 : 1;
      return DISPLAY_ORDER.indexOf(left.source) - DISPLAY_ORDER.indexOf(right.source);
    });
    const primary = sourceList[0];
    return {
      key: group.key,
      title: group.title,
      coverUrl: group.coverUrl,
      author: group.author,
      status: group.status,
      canonicalId: group.canonicalId,
      primarySource: primary.source,
      primaryMangaId: primary.mangaId,
      isFrenchPrimary: primary.isFrench,
      sources: sourceList,
    };
  });

  return ranked.sort((left, right) => {
    if (left.isFrenchPrimary !== right.isFrenchPrimary) return left.isFrenchPrimary ? -1 : 1;
    if (right.sources.length !== left.sources.length) return right.sources.length - left.sources.length;
    if (Boolean(left.coverUrl) !== Boolean(right.coverUrl)) return left.coverUrl ? -1 : 1;
    return left.title.localeCompare(right.title, 'fr');
  });
}
