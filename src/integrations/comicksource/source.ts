import type { MangaSource, SourceChapter, SourceManga, SourceSearchResult } from '@/integrations/sources/types';
import {
  getComickSourceApiDetail,
  getComickSourceApiPages,
  searchComickSourceApi,
} from './client';

export class ComickSourceApiAdapter implements MangaSource {
  public readonly id = 'comicksource' as const;
  public readonly name = 'Comick Source API';
  public readonly displayName = 'Comick Source API (70+ sources)';
  public readonly baseUrl = 'https://comick-source-api.notaspider.dev';
  public readonly lang = 'multi';
  public readonly hasDirectPages = true;
  public readonly supportsSearch = true;
  public readonly supportsChapters = true;

  async search(query: string, page = 1): Promise<SourceSearchResult[]> {
    const results = await searchComickSourceApi(query, page);
    return results.map((item) => ({
      id: item.id,
      source: this.id,
      title: item.title,
      coverUrl: item.coverUrl,
      status: item.status,
      rating: item.rating,
      genres: item.genres,
      url: item.url,
    }));
  }

  async getMangaDetails(id: string): Promise<SourceManga> {
    const detail = await getComickSourceApiDetail(id);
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
      externalUrl: detail.chapters[0]?.url || this.baseUrl,
      lastChapter: detail.chapters[0]?.chapterNumber || null,
    };
  }

  async getChapters(mangaId: string): Promise<SourceChapter[]> {
    const detail = await getComickSourceApiDetail(mangaId);
    return detail.chapters.map((chapter) => ({
      id: chapter.id,
      source: this.id,
      mangaId,
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      date: chapter.date,
      language: chapter.language || 'en',
      externalUrl: chapter.url,
    }));
  }

  async getPageUrls(chapterId: string): Promise<string[]> {
    return getComickSourceApiPages(chapterId);
  }
}

export const comickSourceApiSource = new ComickSourceApiAdapter();
