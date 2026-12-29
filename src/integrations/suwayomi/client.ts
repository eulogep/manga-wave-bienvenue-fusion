import {
  extractorFetch,
  type ExtractedChapter,
  type ExtractedManga,
  type ExtractedSearchResult,
} from '@/integrations/common/extractorClient';

export type SuwayomiSearchResult = ExtractedSearchResult;
export type SuwayomiDetail = ExtractedManga & { chapters: ExtractedChapter[] };

export type SuwayomiSourcesStatus = {
  configured: boolean;
  langs: string[];
  sources: Array<{
    id: string;
    name: string;
    lang: string;
    isNsfw?: boolean;
    supportsLatest?: boolean;
  }>;
};

export async function getSuwayomiSourcesStatus(): Promise<SuwayomiSourcesStatus> {
  try {
    return await extractorFetch<SuwayomiSourcesStatus>('/suwayomi/sources');
  } catch {
    return { configured: false, langs: [], sources: [] };
  }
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
