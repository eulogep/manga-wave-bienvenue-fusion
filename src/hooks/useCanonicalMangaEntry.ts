import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { resolveCanonicalDetail, type CanonicalDetailCandidate } from '@/domain/canonicalDetailResolution';
import { normalizeMangaTitle } from '@/domain/canonicalManga';
import { getSource, isValidSource, type SourceChapter, type SourceManga, type SourceType } from '@/integrations/sources';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useCanonicalSourceRanking } from '@/hooks/useSourceResolution';

type CanonicalMangaRow = Database['public']['Tables']['mangas']['Row'];
type CanonicalMappingRow = Database['public']['Tables']['manga_source_mappings']['Row'];

export type CanonicalDetailCatalog = {
  canonical_id: number;
  normalized_title: string;
  title: string;
  alternative_titles: string[];
  author: string | null;
  artist: string | null;
  type: string | null;
  status: string;
  cover: string | null;
  description: string | null;
  genres: string[];
  rating: number | null;
  content_rating: string | null;
  country_of_origin: string | null;
  metadata_source: string | null;
  metadata_confidence: string | null;
  metadata_updated_at: string | null;
  source_updated_at: string | null;
  mangadex_id: string | null;
  source_count: number;
  sources: CatalogSource[];
};

type CatalogSource = {
  provider?: string;
  external_id?: string;
  available?: boolean;
};

export type CanonicalEntryResolution = {
  source: SourceType;
  mangaId: string;
  manga: SourceManga;
  chapters: SourceChapter[];
  attemptedSources: string[];
};

const LIVE_FALLBACK_SOURCES: SourceType[] = ['mangasorigines', 'sushiscan', 'mangapill', 'mangakatana'];

const parseFallbackCandidates = (catalog: CanonicalDetailCatalog | null | undefined): CanonicalDetailCandidate[] => {
  if (!Array.isArray(catalog?.sources)) return [];
  return (catalog.sources as CatalogSource[]).flatMap((mapping, index) => {
    if (!mapping.provider || !mapping.external_id || !isValidSource(mapping.provider)) return [];
    return [{
      sourceId: mapping.provider,
      sourceMangaId: mapping.external_id,
      eligible: mapping.available !== false,
      sourceScore: Math.max(1, 50 - index),
    }];
  });
};

// "Solo Leveling" must not open "Solo Leveling: Ragnarok": only near-identical
// titles are accepted when no exact match exists.
const isNearTitle = (left: string, right: string): boolean => {
  const [short, long] = left.length <= right.length ? [left, right] : [right, left];
  return short.length >= 6 && long.includes(short) && short.length / long.length >= 0.85;
};

function buildSearchTitles(catalog: CanonicalDetailCatalog): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];
  const push = (raw: string | null | undefined) => {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed.length < 2) return;
    // Prefer Latin-script titles for FR/EN scrapers.
    if (!/[a-z]/i.test(trimmed)) return;
    const norm = normalizeMangaTitle(trimmed);
    // Short titles ("Nova") are shared by unrelated works: a title match proves nothing.
    if (!norm || norm.length < 6 || seen.has(norm)) return;
    seen.add(norm);
    titles.push(trimmed);
  };
  push(catalog.title);
  for (const alias of catalog.alternative_titles || []) {
    push(alias);
    if (titles.length >= 3) break;
  }
  return titles;
}

async function resolveViaLiveSearchFallback(
  catalog: CanonicalDetailCatalog,
  preferredLanguage: string,
  alreadyAttempted: string[],
): Promise<CanonicalEntryResolution | null> {
  const searchTitles = buildSearchTitles(catalog);
  if (searchTitles.length === 0) return null;
  const acceptedNormalized = new Set(searchTitles.map((value) => normalizeMangaTitle(value)));
  const attempted = [...alreadyAttempted];

  const matchFromSource = async (sourceId: SourceType): Promise<CanonicalEntryResolution | null> => {
    const adapter = getSource(sourceId);
    if (!adapter || !adapter.supportsSearch || !adapter.supportsChapters) return null;

    for (const queryTitle of searchTitles) {
      try {
        const results = await adapter.search(queryTitle, 1);
        const matched = results.find((entry) => acceptedNormalized.has(normalizeMangaTitle(entry.title)))
          || results.find((entry) => {
            const normEntry = normalizeMangaTitle(entry.title);
            return Array.from(acceptedNormalized).some(
              (target) => isNearTitle(normEntry, target),
            );
          });
        if (!matched) continue;
        const [manga, chapters] = await Promise.all([
          adapter.getMangaDetails(matched.id),
          adapter.getChapters(matched.id, { language: preferredLanguage, limit: 500 }),
        ]);
        if (chapters.length > 0) {
          return {
            source: sourceId,
            mangaId: matched.id,
            manga,
            chapters,
            attemptedSources: [...attempted, sourceId],
          };
        }
      } catch {
        // Ignore failing live fallback source and continue.
      }
    }
    return null;
  };

  const settled = await Promise.allSettled(
    LIVE_FALLBACK_SOURCES.map((sourceId) => matchFromSource(sourceId)),
  );
  // Respect FR-first order (LIVE_FALLBACK_SOURCES order) among resolved matches.
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled' && outcome.value) {
      return outcome.value;
    }
  }

  return null;
}

export function useCanonicalMangaEntry(canonicalRouteId: string | undefined, preferredLanguage = 'fr') {
  const numericId = canonicalRouteId && /^\d+$/.test(canonicalRouteId) ? Number(canonicalRouteId) : undefined;
  const catalogQuery = useQuery({
    queryKey: ['canonical-manga-detail', numericId],
    queryFn: async (): Promise<CanonicalDetailCatalog | null> => {
      if (numericId === undefined) return null;
      const [mangaResult, mappingsResult] = await Promise.all([
        supabase.from('mangas').select('*').eq('id', numericId).maybeSingle(),
        supabase.from('manga_source_mappings').select('*').eq('manga_id', numericId).order('source_id'),
      ]);
      if (mangaResult.error) throw mangaResult.error;
      if (mappingsResult.error) throw mappingsResult.error;
      const manga = mangaResult.data as CanonicalMangaRow | null;
      if (!manga) return null;
      const mappings = (mappingsResult.data || []) as CanonicalMappingRow[];
      const sources: CatalogSource[] = mappings.map((mapping) => ({
        provider: mapping.source_id,
        external_id: mapping.source_manga_id,
        available: mapping.available,
      }));
      const hasMangaDexMapping = sources.some((entry) => entry.provider === 'mangadex');
      if (manga.mangadex_id && !hasMangaDexMapping) {
        sources.push({
          provider: 'mangadex',
          external_id: manga.mangadex_id,
          available: true,
        });
      }
      return {
        canonical_id: manga.id,
        normalized_title: manga.normalized_title,
        title: manga.title,
        alternative_titles: manga.aliases || [],
        author: manga.author,
        artist: manga.artist,
        type: manga.manga_type,
        status: manga.status,
        cover: manga.cover_image,
        description: manga.description,
        genres: manga.genre || [],
        rating: manga.rating,
        content_rating: manga.content_rating,
        country_of_origin: manga.country_of_origin,
        metadata_source: manga.metadata_source,
        metadata_confidence: manga.metadata_confidence,
        metadata_updated_at: manga.metadata_updated_at,
        source_updated_at: manga.source_updated_at,
        mangadex_id: manga.mangadex_id,
        source_count: sources.filter((mapping) => mapping.available !== false).length,
        sources,
      };
    },
    enabled: numericId !== undefined,
    staleTime: 5 * 60_000,
  });
  const rankingQuery = useCanonicalSourceRanking(numericId, preferredLanguage);
  const rankedCandidates = useMemo<CanonicalDetailCandidate[]>(() => {
    const base: CanonicalDetailCandidate[] = rankingQuery.data?.length
      ? rankingQuery.data.flatMap((mapping) => (
          isValidSource(mapping.source_id)
            ? [{
                sourceId: mapping.source_id,
                sourceMangaId: mapping.source_manga_id,
                eligible: mapping.eligible,
                sourceScore: Number(mapping.source_score),
              }]
            : []
        ))
      : parseFallbackCandidates(catalogQuery.data);
    const hasMangaDex = base.some((candidate) => candidate.sourceId === 'mangadex');
    if (!hasMangaDex && catalogQuery.data?.mangadex_id) {
      base.push({
        sourceId: 'mangadex',
        sourceMangaId: catalogQuery.data.mangadex_id,
        eligible: true,
        sourceScore: 10,
      });
    }
    return base;
  }, [catalogQuery.data, rankingQuery.data]);

  const resolutionQuery = useQuery({
    queryKey: ['canonical-manga-resolution', numericId, preferredLanguage, rankedCandidates],
    queryFn: async (): Promise<CanonicalEntryResolution> => {
      const attemptedSources: string[] = [];
      let fallbackEmptyResult: CanonicalEntryResolution | null = null;

      if (rankedCandidates.length > 0) {
        try {
          const resolved = await resolveCanonicalDetail(rankedCandidates, async (candidate) => {
            const adapter = getSource(candidate.sourceId);
            if (!adapter) throw new Error('Source non reconnue');
            const manga = await adapter.getMangaDetails(candidate.sourceMangaId);
            let chapters = await adapter.getChapters(candidate.sourceMangaId, {
              language: preferredLanguage,
              limit: 500,
            });
            if (chapters.length === 0 && adapter.lang === 'multi' && preferredLanguage !== 'en') {
              chapters = await adapter.getChapters(candidate.sourceMangaId, {
                language: 'en',
                limit: 500,
              });
            }
            if (chapters.length === 0) {
              if (!fallbackEmptyResult) {
                fallbackEmptyResult = {
                  source: candidate.sourceId as SourceType,
                  mangaId: candidate.sourceMangaId,
                  manga,
                  chapters: [],
                  attemptedSources: [candidate.sourceId],
                };
              }
              throw new Error(`Aucun chapitre lisible sur ${adapter.displayName}`);
            }
            return { manga, chapters };
          });
          return {
            source: resolved.candidate.sourceId as SourceType,
            mangaId: resolved.candidate.sourceMangaId,
            manga: resolved.value.manga,
            chapters: resolved.value.chapters,
            attemptedSources: resolved.attemptedSources,
          };
        } catch {
          attemptedSources.push(...rankedCandidates.map((candidate) => candidate.sourceId));
        }
      }

      if (catalogQuery.data) {
        const liveFallback = await resolveViaLiveSearchFallback(
          catalogQuery.data,
          preferredLanguage,
          attemptedSources,
        );
        if (liveFallback) return liveFallback;
      }

      if (fallbackEmptyResult) return fallbackEmptyResult;

      throw new Error('Aucune édition compatible ne peut être chargée pour le moment.');
    },
    enabled: numericId !== undefined
      && !catalogQuery.isLoading
      && !rankingQuery.isLoading
      && Boolean(catalogQuery.data),
    staleTime: 5 * 60_000,
    retry: false,
  });

  return { numericId, catalogQuery, rankingQuery, resolutionQuery };
}
