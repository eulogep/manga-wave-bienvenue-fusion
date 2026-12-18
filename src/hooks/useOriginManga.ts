import { useQuery } from '@tanstack/react-query';
import {
    searchOriginManga,
    getPopularOriginManga,
    getOriginMangaDetail,
} from '@/integrations/originmanga/client';
import { getPopularMangasOrigines } from '@/integrations/mangasorigines/client';

export function usePopularOriginManga() {
    return useQuery({
        queryKey: ['originmanga', 'popular'],
        queryFn: () => getPopularOriginManga(),
        staleTime: 10 * 60 * 1000,
    });
}

/** French trending works: OriginManga first, Mangas Kaï when it is unreachable. */
export function usePopularFrenchManga() {
    return useQuery({
        queryKey: ['french-popular'],
        queryFn: async () => {
            const origin = await getPopularOriginManga().catch(() => []);
            if (origin.length > 0) return origin.map((item) => ({ ...item, source: 'originmanga' as const }));
            const kai = await getPopularMangasOrigines();
            return kai.map((item) => ({ ...item, source: 'mangasorigines' as const }));
        },
        staleTime: 10 * 60 * 1000,
    });
}

export function useOriginMangaSearch(query: string, page = 1) {
    return useQuery({
        queryKey: ['originmanga', 'search', query, page],
        queryFn: () => searchOriginManga(query, page),
        enabled: query.trim().length >= 2,
        staleTime: 5 * 60 * 1000,
    });
}

export function useOriginMangaDetail(mangaId: string | undefined) {
    return useQuery({
        queryKey: ['originmanga', 'detail', mangaId],
        queryFn: () => getOriginMangaDetail(mangaId!),
        enabled: Boolean(mangaId),
        staleTime: 5 * 60 * 1000,
    });
}
