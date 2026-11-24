export type ChapterBookmark = {
  id: string;
  seriesKey: string;
  source: string;
  mangaId: string;
  mangaTitle: string;
  chapterId: string;
  chapterNumber: string;
  language: string;
  pageIndex: number;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export const MAX_BOOKMARK_NOTE_LENGTH = 500;

export function normalizeBookmarkNote(raw: string | null | undefined): string {
  return (raw || '').trim().slice(0, MAX_BOOKMARK_NOTE_LENGTH);
}

export function bookmarkLogicalKey(input: {
  seriesKey: string;
  chapterId: string;
  pageIndex: number;
}): string {
  return `${input.seriesKey}::${input.chapterId}::${input.pageIndex}`;
}

export function sortBookmarks(bookmarks: ChapterBookmark[]): ChapterBookmark[] {
  return [...bookmarks].sort((left, right) => {
    const rightTime = Date.parse(right.updatedAt) || 0;
    const leftTime = Date.parse(left.updatedAt) || 0;
    if (rightTime !== leftTime) return rightTime - leftTime;
    return right.pageIndex - left.pageIndex;
  });
}

export function upsertBookmarkList(
  existing: ChapterBookmark[],
  next: ChapterBookmark,
): ChapterBookmark[] {
  const key = bookmarkLogicalKey(next);
  const filtered = existing.filter((item) => bookmarkLogicalKey(item) !== key);
  return sortBookmarks([next, ...filtered]);
}

export function removeBookmarkFromList(
  existing: ChapterBookmark[],
  idOrKey: string,
): ChapterBookmark[] {
  return existing.filter((item) => item.id !== idOrKey && bookmarkLogicalKey(item) !== idOrKey);
}

export function buildBookmarkReaderUrl(bookmark: ChapterBookmark): string {
  const params = new URLSearchParams({
    lang: bookmark.language || 'fr',
    page: String(Math.max(0, bookmark.pageIndex)),
  });
  if (bookmark.mangaTitle) params.set('title', bookmark.mangaTitle);
  return `/read/${encodeURIComponent(bookmark.source)}/${encodeURIComponent(bookmark.mangaId)}/${encodeURIComponent(bookmark.chapterId)}?${params.toString()}`;
}
