import type { SourceType, MangaSource, SourceChapter, SourceManga, SourceSearchResult } from '@/integrations/sources/types';
import {
  getSuwayomiDetail,
  getSuwayomiPages,
  searchSuwayomi,
} from './client';

export class SuwayomiSource implements MangaSource {
  public readonly id = 'suwayomi' as const;
  public readonly name = 'Suwayomi';
  public readonly displayName = 'Suwayomi (Extensions FR)';
  public readonly baseUrl = 'http://localhost:4567';
  public readonly lang = 'fr';
  public readonly hasDirectPages = true;
  public readonly supportsSearch = true;
  public readonly supportsChapters = true;

  async search(query: string, page = 1): Promise<SourceSearchResult[]> {
    const results = await searchSuwayomi(query, page);
    return results.map((item) => ({
      id: item.id,
      // An extension with a name of its own opens under that name.
      source: (item.sourceId as SourceType | undefined) ?? this.id,
      title: item.title,
      coverUrl: item.coverUrl,
      status: item.status,
      rating: item.rating,
      author: item.author,
      genres: item.genres,
      url: item.url,
    }));
  }

  async getMangaDetails(id: string): Promise<SourceManga> {
    const detail = await getSuwayomiDetail(id);
    return {
      id: detail.id,
      source: this.id,
      title: detail.title,
      coverUrl: detail.coverUrl,
      altTitles: [],
      author: detail.author,
      artist: null,
      status: detail.status,
      genres: detail.genres,
      synopsis: detail.synopsis,
      year: null,
      externalUrl: detail.chapters[0]?.url || undefined,
      lastChapter: detail.chapters[0]?.chapterNumber || null,
    };
  }

  async getChapters(mangaId: string): Promise<SourceChapter[]> {
    const detail = await getSuwayomiDetail(mangaId);
    return detail.chapters.map((chapter) => ({
      id: chapter.id,
      source: this.id,
      mangaId,
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      date: chapter.date,
      language: chapter.language || 'fr',
      externalUrl: chapter.url,
    }));
  }

  async getPageUrls(chapterId: string): Promise<string[]> {
    return getSuwayomiPages(chapterId);
  }
}

export const suwayomiSource = new SuwayomiSource();
