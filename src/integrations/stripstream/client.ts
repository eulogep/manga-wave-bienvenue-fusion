import {
  extractorFetch,
  type ExtractedChapter,
  type ExtractedManga,
  type ExtractedSearchResult,
} from '@/integrations/common/extractorClient';

export type StripstreamSearchResult = ExtractedSearchResult;
export type StripstreamDetail = ExtractedManga & { chapters: ExtractedChapter[] };

export async function searchStripstream(query: string, page = 1): Promise<StripstreamSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/search/stripstream?q=${encodeURIComponent(query)}&page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[Stripstream] search error:', error);
    return [];
  }
}

export async function getPopularStripstream(page = 1): Promise<StripstreamSearchResult[]> {
  try {
    const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
      `/popular/stripstream?page=${page}`,
    );
    return data.results || [];
  } catch (error) {
    console.warn('[Stripstream] popular error:', error);
    return [];
  }
}

export async function getStripstreamDetail(seriesId: string): Promise<StripstreamDetail> {
  const data = await extractorFetch<{ manga: ExtractedManga }>(
    `/detail/stripstream/${encodeURIComponent(seriesId)}`,
  );
  return data.manga;
}

export async function getStripstreamPages(bookId: string): Promise<string[]> {
  const data = await extractorFetch<{ images: string[] }>(
    `/pages/stripstream/${encodeURIComponent(bookId)}`,
  );
  return data.images || [];
}
