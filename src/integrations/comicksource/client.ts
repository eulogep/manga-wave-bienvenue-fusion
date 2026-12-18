import {
  extractorFetch,
  type ExtractedChapter,
  type ExtractedManga,
  type ExtractedSearchResult,
} from '@/integrations/common/extractorClient';

export type ComickSourceApiSearchResult = ExtractedSearchResult;

export type ComickSourceApiDetail = ExtractedManga & {
  chapters: ExtractedChapter[];
};

export async function searchComickSourceApi(query: string, page = 1): Promise<ComickSourceApiSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/search/comicksource?q=${encodeURIComponent(query)}&page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[ComickSourceAPI] search error:', error);
    return [];
  }
}

export async function getPopularComickSourceApi(page = 1): Promise<ComickSourceApiSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/popular/comicksource?page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[ComickSourceAPI] popular error:', error);
    return [];
  }
}

export async function getComickSourceApiDetail(mangaId: string): Promise<ComickSourceApiDetail> {
  const data = await extractorFetch<{ manga: ExtractedManga }>(
    `/detail/comicksource/${encodeURIComponent(mangaId)}`,
  );
  return data.manga;
}

export async function getComickSourceApiPages(chapterId: string): Promise<string[]> {
  const data = await extractorFetch<{ images: string[] }>(
    `/pages/comicksource/${encodeURIComponent(chapterId)}`,
  );
  return data.images || [];
}
