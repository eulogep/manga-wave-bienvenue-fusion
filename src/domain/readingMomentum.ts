import { buildReaderLocation } from './readerNavigation.ts';

type ResumableItem = {
  source: string; mangaId: string; chapterId: string; language?: string;
  pageIndex: number; totalPages: number; mangaTitle: string; mangaAuthor?: string | null;
};

/** Exact page the reader left, whatever surface offers the link. */
export const resumeLocation = (item: ResumableItem) => buildReaderLocation({
  source: item.source,
  mangaId: item.mangaId,
  chapterId: item.chapterId,
  language: item.language || 'fr',
  pageIndex: item.pageIndex || 0,
  mangaTitle: item.mangaTitle,
  mangaAuthor: item.mangaAuthor,
});

/** What is left in the chapter, or null when the page count is unknown. */
export function pagesLeftLabel(item: Pick<ResumableItem, 'pageIndex' | 'totalPages'>): string | null {
  if (!(item.totalPages > 1)) return null;
  const left = Math.max(0, item.totalPages - (item.pageIndex || 0) - 1);
  if (left === 0) return 'Chapitre terminé';
  if (left <= 5) return `Plus que ${left} page${left > 1 ? 's' : ''}`;
  return `Encore ${left} pages`;
}
