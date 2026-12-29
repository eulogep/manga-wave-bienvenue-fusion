import {
  extractorFetch,
  type ExtractedManga,
  type ExtractedSearchResult,
} from '@/integrations/common/extractorClient';
import { SUWAYOMI_EXTENSION_SITES } from '@/domain/suwayomiExtensions';
import type { MangaSource, SourceType } from './types';

type ExtractorSourceConfig = {
  id: SourceType;
  name: string;
  displayName: string;
  baseUrl: string;
  lang: string;
};

/** A source read entirely through our own extractor: only its identity differs. */
export function createExtractorSource(config: ExtractorSourceConfig): MangaSource {
  const { id } = config;
  const loadDetail = async (mangaId: string) => (
    await extractorFetch<{ manga: ExtractedManga }>(`/detail/${id}/${encodeURIComponent(mangaId)}`)
  ).manga;

  return {
    ...config,
    hasDirectPages: true,
    supportsSearch: true,
    supportsChapters: true,

    async search(query, page = 1) {
      try {
        const data = await extractorFetch<{ results: ExtractedSearchResult[] }>(
          `/search/${id}?q=${encodeURIComponent(query)}&page=${page}`,
        );
        return (data.results || []).map((item) => ({ ...item, source: id }));
      } catch (error) {
        console.warn(`[${config.name}] search error:`, error);
        return [];
      }
    },

    async getMangaDetails(mangaId) {
      const detail = await loadDetail(mangaId);
      return {
        id: detail.id,
        source: id,
        title: detail.title,
        coverUrl: detail.coverUrl,
        altTitles: [],
        author: detail.author,
        artist: null,
        status: detail.status,
        genres: detail.genres,
        synopsis: detail.synopsis,
        externalUrl: null,
        lastChapter: detail.chapters[0]?.chapterNumber || null,
      };
    },

    async getChapters(mangaId) {
      return (await loadDetail(mangaId)).chapters.map((chapter) => ({
        id: chapter.id,
        source: id,
        mangaId,
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        date: chapter.date,
        language: chapter.language,
        externalUrl: chapter.url,
      }));
    },

    async getPageUrls(chapterId) {
      const data = await extractorFetch<{ images: string[] }>(`/pages/${id}/${encodeURIComponent(chapterId)}`);
      return data.images || [];
    },
  };
}

export const mangaReadSource = createExtractorSource({
  id: 'mangaread', name: 'MangaRead', displayName: 'MangaRead (EN)', baseUrl: 'https://www.mangaread.org', lang: 'en',
});

export const scanVfSource = createExtractorSource({
  id: 'scanvf', name: 'Scan-VF', displayName: 'Scan-VF (FR)', baseUrl: 'https://www.scan-vf.net', lang: 'fr',
});

export const suwayomiExtensionSources: MangaSource[] = SUWAYOMI_EXTENSION_SITES.map(
  ({ id, name, baseUrl }) => createExtractorSource({ id, name, displayName: `${name} (FR)`, baseUrl, lang: 'fr' }),
);
