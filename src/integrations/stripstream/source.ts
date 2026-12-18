import type { MangaSource, SourceChapter, SourceManga, SourceSearchResult } from '@/integrations/sources/types';
import {
  getStripstreamDetail,
  getStripstreamPages,
  searchStripstream,
} from './client';

export class StripstreamLibrarianSource implements MangaSource {
  public readonly id = 'stripstream' as const;
  public readonly name = 'Stripstream Librarian';
  public readonly displayName = 'Stripstream Librarian (CBZ/CBR/PDF)';
  public readonly baseUrl = 'http://localhost:7080';
  public readonly lang = 'fr';
  public readonly hasDirectPages = true;
  public readonly supportsSearch = true;
  public readonly supportsChapters = true;

  async search(query: string, page = 1): Promise<SourceSearchResult[]> {
    const results = await searchStripstream(query, page);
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
    const detail = await getStripstreamDetail(id);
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

  async getChapters(seriesId: string): Promise<SourceChapter[]> {
    const detail = await getStripstreamDetail(seriesId);
    return detail.chapters.map((chapter) => ({
      id: chapter.id,
      source: this.id,
      mangaId: seriesId,
      chapterNumber: chapter.chapterNumber,
      title: chapter.title,
      date: chapter.date,
      language: chapter.language || 'fr',
      externalUrl: chapter.url,
    }));
  }

  async getPageUrls(bookId: string): Promise<string[]> {
    return getStripstreamPages(bookId);
  }
}

export const stripstreamLibrarianSource = new StripstreamLibrarianSource();
