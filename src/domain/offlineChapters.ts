export type OfflineChapterMetadata = {
  key: string;
  source: string;
  mangaId: string;
  mangaTitle: string;
  coverImage: string | null;
  chapterId: string;
  chapterNumber: string;
  chapterTitle: string | null;
  language: string;
  pageCount: number;
  sizeBytes: number;
  downloadedAt: string;
};

export function offlineChapterKey(source: string, chapterId: string): string {
  return `${source.trim().toLowerCase()}::${chapterId.trim()}`;
}

export function formatOfflineBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/**
 * Given a chapter list (usually descending, newest first) and a set of already
 * downloaded keys, selects up to `count` next unread/undownloaded chapters in
 * reading order (ascending chapter sequence).
 */
export function selectChaptersForBatchDownload<T extends { id: string; source: string }>(
  chapters: T[],
  alreadyDownloadedKeys: ReadonlySet<string>,
  count = 5,
  startAfterChapterId?: string | null,
): T[] {
  if (chapters.length === 0 || count <= 0) return [];
  // Chapters from Manga Wave sources are typically ordered newest-first.
  // Reverse to get chronological reading order (oldest -> newest).
  const chronological = [...chapters].reverse();
  let startIndex = 0;
  if (startAfterChapterId) {
    const idx = chronological.findIndex((chapter) => chapter.id === startAfterChapterId);
    if (idx >= 0) startIndex = idx;
  }
  const picked: T[] = [];
  for (let i = startIndex; i < chronological.length && picked.length < count; i += 1) {
    const candidate = chronological[i];
    const key = offlineChapterKey(candidate.source, candidate.id);
    if (!alreadyDownloadedKeys.has(key)) {
      picked.push(candidate);
    }
  }
  return picked;
}
