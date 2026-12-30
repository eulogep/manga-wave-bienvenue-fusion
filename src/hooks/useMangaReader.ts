import { useQuery } from '@tanstack/react-query';
import {
  getSource,
  searchAllSources,
  sourceList,
  type SourceChapter,
  type SourceType,
} from '@/integrations/sources';
import { getExtractorHealth } from '@/integrations/common/extractorClient';
import type { ExtractorSourceHealth } from '@/integrations/common/extractorClient';
import { rankSources, type SourceScoreBreakdown } from '@/domain/sourceResolution';
import { findEquivalentChapter, normalizeLogicalChapterNumber } from '@/domain/chapterMatching';
import { collectAnswers, shouldRetryPages, sourceTitleKey, titlesToSearch } from '@/domain/sourceFallback';
import { supabase } from '@/integrations/supabase/client';
import { loadOfflineChapterUrls } from '@/lib/offlineChapters';

export type ChapterSourceAlternative = {
  source: SourceType;
  sourceName: string;
  mangaId: string;
  mangaTitle: string;
  chapter: SourceChapter | null;
  language: string;
  available: boolean;
  lastSuccessfulRequest: string | null;
  sourceScore: number;
  scoreBreakdown: SourceScoreBreakdown;
  matchConfidence: number;
  matchReason: 'exact_number' | 'compatible_decimal' | 'no_match';
};

const ALTERNATIVE_TIME_LIMIT_MS = 12_000;
const GRACE_SAME_LANGUAGE_MS = 1_000;
const GRACE_OTHER_LANGUAGE_MS = 5_000;

type KnownWork = { titles: string[]; idBySource: Map<string, string> };

/** What our catalogue knows about the work being read: its other titles and its address on each source. */
async function loadKnownWork(sourceId: string, mangaId: string | undefined): Promise<KnownWork> {
  const unknown: KnownWork = { titles: [], idBySource: new Map() };
  if (!mangaId) return unknown;
  try {
    const mapping = sourceId === 'mangadex'
      ? await supabase.from('mangas').select('id').eq('mangadex_id', mangaId).limit(1)
      : await supabase.from('manga_source_mappings').select('id:manga_id').eq('source_id', sourceId).eq('source_manga_id', mangaId).limit(1);
    const canonicalId = mapping.data?.[0]?.id;
    if (!canonicalId) return unknown;
    const [work, mappings] = await Promise.all([
      supabase.from('mangas').select('title, aliases, mangadex_id').eq('id', canonicalId).maybeSingle(),
      supabase.from('manga_source_mappings').select('source_id, source_manga_id').eq('manga_id', canonicalId).eq('available', true),
    ]);
    const idBySource = new Map((mappings.data || []).map((row): [string, string] => [row.source_id, row.source_manga_id]));
    if (work.data?.mangadex_id) idBySource.set('mangadex', work.data.mangadex_id);
    return { titles: work.data ? [work.data.title, ...(work.data.aliases || [])] : [], idBySource };
  } catch {
    return unknown;
  }
}

export function useUniversalChapterPages(sourceId: SourceType | string, chapterId: string | undefined) {
  return useQuery({
    queryKey: ['reader', 'pages', sourceId, chapterId],
    queryFn: async () => {
      if (!chapterId) return [];
      const offlinePages = await loadOfflineChapterUrls(String(sourceId), chapterId);
      if (offlinePages && offlinePages.length > 0) {
        return offlinePages;
      }
      const source = getSource(sourceId);
      if (!source) throw new Error(`Source non reconnue : ${sourceId}`);
      const pages = await source.getPageUrls(chapterId);
      if (pages.length === 0) {
        throw new Error(`La source ${source.displayName} n'a retourné aucune page pour ce chapitre.`);
      }
      return pages;
    },
    enabled: Boolean(sourceId && chapterId),
    // Downloaded chapters live in IndexedDB: the lookup must run without a connection.
    networkMode: 'always',
    staleTime: 60 * 60 * 1000,
    retry: (failureCount, error: Error) => shouldRetryPages(failureCount, error),
  });
}

export function useUniversalMangaDetail(sourceId: SourceType | string, mangaId: string | undefined) {
  return useQuery({
    queryKey: ['source', sourceId, 'detail', mangaId],
    queryFn: async () => {
      if (!mangaId) throw new Error('ID manga requis');
      const source = getSource(sourceId);
      if (!source) throw new Error(`Source non reconnue : ${sourceId}`);
      return source.getMangaDetails(mangaId);
    },
    enabled: Boolean(sourceId && mangaId),
    staleTime: 5 * 60 * 1000,
  });
}

export function useUniversalMangaChapters(
  sourceId: SourceType | string,
  mangaId: string | undefined,
  options?: { language?: string; offset?: number; limit?: number },
) {
  return useQuery({
    queryKey: ['source', sourceId, 'chapters', mangaId, options?.language, options?.offset],
    queryFn: async () => {
      if (!mangaId) return [];
      const source = getSource(sourceId);
      if (!source) throw new Error(`Source non reconnue : ${sourceId}`);
      return source.getChapters(mangaId, options);
    },
    enabled: Boolean(sourceId && mangaId),
    staleTime: 5 * 60 * 1000,
  });
}

export function useMultiSourceSearch(
  query: string,
  page = 1,
  selectedSources?: SourceType[],
) {
  return useQuery({
    queryKey: ['sources', 'search', query, page, selectedSources],
    queryFn: () => searchAllSources(query, page, selectedSources),
    enabled: query.trim().length >= 2,
    staleTime: 5 * 60 * 1000,
  });
}

export function useChapterSourceAlternatives(
  mangaTitle: string | undefined,
  chapterNumber: string | undefined,
  currentSource: SourceType | string,
  preferredLanguage: string,
  enabled: boolean,
  mangaId?: string,
  triedSources: string[] = [],
) {
  return useQuery({
    queryKey: ['reader', 'alternatives', mangaTitle, chapterNumber, currentSource, mangaId, triedSources.join(',')],
    queryFn: async (): Promise<ChapterSourceAlternative[]> => {
      if (!mangaTitle) return [];
      const wantedChapter = normalizeLogicalChapterNumber(chapterNumber);
      if (!wantedChapter) return [];
      const [health, known] = await Promise.all([
        getExtractorHealth().catch((): ExtractorSourceHealth[] => []),
        loadKnownWork(String(currentSource), mangaId),
      ]);
      const acceptedTitles = new Set([mangaTitle, ...known.titles].map(sourceTitleKey).filter(Boolean));
      const searchTitles = titlesToSearch([known.titles[0], mangaTitle, ...known.titles.slice(1)]);
      const healthBySource = new Map<string, ExtractorSourceHealth>(
        health.map((item): [string, ExtractorSourceHealth] => [item.sourceId, item]),
      );
      const candidates = sourceList.filter(
        (candidate) => candidate.id !== currentSource
          && candidate.supportsSearch
          && candidate.supportsChapters
          && candidate.hasDirectPages,
      ).sort((left, right) => {
        const leftHealth = healthBySource.get(left.id);
        const rightHealth = healthBySource.get(right.id);
        if (leftHealth?.circuit === 'open' && rightHealth?.circuit !== 'open') return 1;
        if (rightHealth?.circuit === 'open' && leftHealth?.circuit !== 'open') return -1;
        return (rightHealth?.score ?? 100) - (leftHealth?.score ?? 100);
      });

      const resolved = await collectAnswers(candidates.map(async (candidate) => {
        const knownId = known.idBySource.get(candidate.id);
        let manga = knownId ? { id: knownId, title: known.titles[0] || mangaTitle } : undefined;

        // Source switching is allowed only for a strong manga identity. A weak
        // contains/first-result match can silently cross into another work.
        for (const title of manga ? [] : searchTitles) {
          manga = (await candidate.search(title, 1)).find((item) => item.source === candidate.id && acceptedTitles.has(sourceTitleKey(item.title)));
          if (manga) break;
        }
        if (!manga) return null;
        const chapters = await candidate.getChapters(manga.id, { language: preferredLanguage, limit: 500 });
        const chapterMatch = findEquivalentChapter(wantedChapter, chapters);
        const chapter = chapterMatch?.chapter || null;

        return {
          source: candidate.id,
          sourceName: candidate.displayName,
          sourceLanguage: chapter?.language || candidate.lang,
          mangaId: manga.id,
          mangaTitle: manga.title,
          chapter,
          chapterCount: chapters.length,
          matchConfidence: chapterMatch?.confidence ?? 0,
          matchReason: chapterMatch?.reason ?? 'no_match' as const,
        };
      }), ALTERNATIVE_TIME_LIMIT_MS, ({ source, chapter, sourceLanguage }) => {
        // A source that already failed can't be the next one: it must not cut the wait short.
        if (!chapter || triedSources.includes(source)) return null;
        const sameLanguage = sourceLanguage.toLowerCase().split(/[-_]/)[0] === preferredLanguage.toLowerCase().split(/[-_]/)[0];
        return sameLanguage ? GRACE_SAME_LANGUAGE_MS : GRACE_OTHER_LANGUAGE_MS;
      });
      const maximumChapterCount = Math.max(0, ...resolved.map((item) => item.chapterCount));
      const ranked = rankSources(resolved.map((item) => {
        const sourceHealth = healthBySource.get(item.source);
        return {
          sourceId: item.source,
          available: Boolean(item.chapter),
          circuit: sourceHealth?.circuit || 'closed',
          language: item.sourceLanguage,
          preferredLanguage,
          averageLatencyMs: sourceHealth?.averageLatencyMs ?? null,
          requestCount: sourceHealth?.requestCount ?? 0,
          failureCount: sourceHealth?.failureCount ?? 0,
          chapterCount: item.chapterCount,
          maximumChapterCount,
          imageQualityScore: null,
          lastSuccessfulRequest: sourceHealth?.lastSuccessAt ?? null,
        };
      }), new Date(), { strictPreferredLanguageFirst: true });
      const scoreBySource = new Map(ranked.map((item, index) => [item.sourceId, { item, rankIndex: index }]));

      return resolved.map(({ sourceLanguage: _sourceLanguage, chapterCount: _chapterCount, ...alternative }) => {
        const rankedEntry = scoreBySource.get(alternative.source);
        const sourceRanking = rankedEntry?.item;
        return {
          ...alternative,
          language: _sourceLanguage,
          available: Boolean(alternative.chapter),
          lastSuccessfulRequest: sourceRanking?.lastSuccessfulRequest ?? null,
          sourceScore: sourceRanking?.sourceScore ?? 0,
          scoreBreakdown: sourceRanking?.breakdown ?? {
            availability: 0,
            latency: 0,
            language: 0,
            chapterCoverage: 0,
            imageQuality: 0,
            errorRate: 0,
            freshness: 0,
          },
          matchConfidence: alternative.matchConfidence,
          matchReason: alternative.matchReason,
        };
      }).sort((left, right) => {
        const leftRank = scoreBySource.get(left.source)?.rankIndex ?? Number.MAX_SAFE_INTEGER;
        const rightRank = scoreBySource.get(right.source)?.rankIndex ?? Number.MAX_SAFE_INTEGER;
        return leftRank - rightRank;
      });
    },
    enabled: enabled && Boolean(mangaTitle?.trim()) && Boolean(normalizeLogicalChapterNumber(chapterNumber)),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}
