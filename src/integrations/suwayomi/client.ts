import {
  extractorFetch,
  type ExtractedChapter,
  type ExtractedManga,
  type ExtractedSearchResult,
} from '@/integrations/common/extractorClient';

export type SuwayomiSearchResult = ExtractedSearchResult;
export type SuwayomiDetail = ExtractedManga & { chapters: ExtractedChapter[] };

export type SuwayomiInstalledSource = {
  id: string;
  name: string;
  lang: string;
  isNsfw?: boolean;
  supportsLatest?: boolean;
  iconUrl?: string | null;
  iconProxyUrl?: string | null;
};

export type SuwayomiSourcesStatus = {
  configured: boolean;
  langs: string[];
  sources: SuwayomiInstalledSource[];
};

export type SuwayomiBrowseResponse = {
  sourceId: string;
  type: 'popular' | 'latest' | 'search';
  page: number;
  hasNextPage: boolean;
  results: ExtractedSearchResult[];
};

export async function getSuwayomiSourcesStatus(refresh = false): Promise<SuwayomiSourcesStatus> {
  try {
    return await extractorFetch<SuwayomiSourcesStatus>(
      `/suwayomi/sources${refresh ? '?refresh=1' : ''}`,
    );
  } catch {
    return { configured: false, langs: [], sources: [] };
  }
}

export async function browseSuwayomiSource(
  sourceId: string,
  options: { type?: 'popular' | 'latest' | 'search'; page?: number; query?: string } = {},
): Promise<SuwayomiBrowseResponse> {
  const params = new URLSearchParams();
  params.set('type', options.type || 'popular');
  params.set('page', String(Math.max(1, options.page || 1)));
  if (options.query?.trim()) {
    params.set('q', options.query.trim());
  }
  return extractorFetch<SuwayomiBrowseResponse>(
    `/suwayomi/source/${encodeURIComponent(sourceId)}/browse?${params}`,
  );
}

export async function searchSuwayomi(query: string, page = 1): Promise<SuwayomiSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/search/suwayomi?q=${encodeURIComponent(query)}&page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[Suwayomi] search error:', error);
    return [];
  }
}

export async function getPopularSuwayomi(page = 1): Promise<SuwayomiSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/popular/suwayomi?page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[Suwayomi] popular error:', error);
    return [];
  }
}

export async function getSuwayomiDetail(mangaId: string): Promise<SuwayomiDetail> {
  const data = await extractorFetch<{ manga: ExtractedManga }>(
    `/detail/suwayomi/${encodeURIComponent(mangaId)}`,
  );
  return data.manga;
}

export async function getSuwayomiPages(chapterId: string): Promise<string[]> {
  const data = await extractorFetch<{ images: string[] }>(
    `/pages/suwayomi/${encodeURIComponent(chapterId)}`,
  );
  return data.images || [];
}
