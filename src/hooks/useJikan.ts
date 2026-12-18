import { useQuery } from '@tanstack/react-query';
import { pickJikanMatch, type JikanTopFilter } from '@/domain/jikan';
import {
  getJikanMangaRecommendations,
  getJikanTopManga,
  searchJikanManga,
} from '@/integrations/jikan/client';

const retryUnlessRateLimited = (failureCount: number, error: unknown) =>
  failureCount < 1 && !String(error).includes('(429)') && !String(error).includes('introuvable');

/**
 * The MyAnimeList entry for a Manga Wave work, found by exact title. Tries the
 * main title, then up to two aliases, and stops at the first exact match.
 * Resolves to null when MAL has no entry with that title.
 */
export function useJikanMatch(title: string | undefined, aliases: string[] = []) {
  const titles = [title, ...aliases].map((value) => value?.trim()).filter((value): value is string => Boolean(value));
  const queries = [...new Set(titles)].slice(0, 3);
  return useQuery({
    queryKey: ['jikan-match', titles],
    enabled: queries.length > 0,
    staleTime: 60 * 60_000,
    gcTime: 2 * 60 * 60_000,
    retry: retryUnlessRateLimited,
    queryFn: async () => {
      for (const query of queries) {
        const { items } = await searchJikanManga(query, { limit: 10 });
        const match = pickJikanMatch(titles, items);
        if (match) return match;
      }
      return null;
    },
  });
}

export function useJikanRecommendations(malId: number | undefined, limit = 12) {
  return useQuery({
    queryKey: ['jikan-recommendations', malId, limit],
    enabled: Boolean(malId),
    staleTime: 60 * 60_000,
    gcTime: 2 * 60 * 60_000,
    retry: retryUnlessRateLimited,
    queryFn: () => getJikanMangaRecommendations(malId!, limit),
  });
}

export function useJikanTopManga(filter: JikanTopFilter, limit = 24) {
  return useQuery({
    queryKey: ['jikan-top', filter, limit],
    staleTime: 60 * 60_000,
    gcTime: 2 * 60 * 60_000,
    retry: retryUnlessRateLimited,
    queryFn: () => getJikanTopManga(filter, { limit }),
  });
}
