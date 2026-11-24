import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSource, type SourceChapter } from '@/integrations/sources';
import {
  offlineChapterKey,
  selectChaptersForBatchDownload,
  type OfflineChapterMetadata,
} from '@/domain/offlineChapters';
import {
  clearAllOfflineChapters,
  deleteOfflineChapter,
  downloadChapterOffline,
  getAutoDeleteOfflineSetting,
  getOfflineStorageSummary,
  listOfflineChapters,
  setAutoDeleteOfflineSetting,
} from '@/lib/offlineChapters';

export type DownloadProgressMap = Record<string, { loaded: number; total: number }>;

export function useOfflineChapters() {
  const [chapters, setChapters] = useState<OfflineChapterMetadata[]>([]);
  const [downloading, setDownloading] = useState<DownloadProgressMap>({});
  const [quotaBytes, setQuotaBytes] = useState<number | null>(null);
  const [autoDeleteAfterRead, setAutoDeleteAfterReadState] = useState<boolean>(getAutoDeleteOfflineSetting);

  const refresh = useCallback(async () => {
    const [list, summary] = await Promise.all([
      listOfflineChapters(),
      getOfflineStorageSummary(),
    ]);
    setChapters(list);
    setQuotaBytes(summary.quotaBytes);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const downloadedKeys = useMemo(
    () => new Set(chapters.map((item) => item.key)),
    [chapters],
  );

  const totalBytes = useMemo(
    () => chapters.reduce((sum, item) => sum + item.sizeBytes, 0),
    [chapters],
  );

  const isDownloaded = useCallback(
    (source: string, chapterId: string) => downloadedKeys.has(offlineChapterKey(source, chapterId)),
    [downloadedKeys],
  );

  const downloadChapter = useCallback(async (input: {
    chapter: SourceChapter;
    mangaTitle: string;
    coverImage?: string | null;
  }) => {
    const { chapter, mangaTitle, coverImage } = input;
    const key = offlineChapterKey(chapter.source, chapter.id);
    const adapter = getSource(chapter.source);
    if (!adapter) throw new Error(`Source inconnue : ${chapter.source}`);

    setDownloading((current) => ({ ...current, [key]: { loaded: 0, total: 1 } }));
    try {
      const pageUrls = await adapter.getPageUrls(chapter.id);
      if (pageUrls.length === 0) {
        throw new Error('Aucune page trouvée pour ce chapitre.');
      }
      setDownloading((current) => ({ ...current, [key]: { loaded: 0, total: pageUrls.length } }));
      const metadata = await downloadChapterOffline({
        source: chapter.source,
        mangaId: chapter.mangaId,
        mangaTitle,
        coverImage,
        chapterId: chapter.id,
        chapterNumber: chapter.chapterNumber,
        chapterTitle: chapter.title,
        language: chapter.language || 'fr',
        pageUrls,
        onProgress: (loaded, total) => {
          setDownloading((current) => ({ ...current, [key]: { loaded, total } }));
        },
      });
      await refresh();
      return metadata;
    } finally {
      setDownloading((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }, [refresh]);

  const downloadNextBatch = useCallback(async (input: {
    chapters: SourceChapter[];
    mangaTitle: string;
    coverImage?: string | null;
    count?: number;
    startAfterChapterId?: string | null;
  }) => {
    const queue = selectChaptersForBatchDownload(
      input.chapters,
      downloadedKeys,
      input.count ?? 5,
      input.startAfterChapterId,
    );
    let succeeded = 0;
    let failed = 0;
    for (const chapter of queue) {
      try {
        await downloadChapter({
          chapter,
          mangaTitle: input.mangaTitle,
          coverImage: input.coverImage,
        });
        succeeded += 1;
      } catch {
        failed += 1;
      }
    }
    return { requested: queue.length, succeeded, failed };
  }, [downloadChapter, downloadedKeys]);

  const removeChapter = useCallback(async (source: string, chapterId: string) => {
    await deleteOfflineChapter(source, chapterId);
    await refresh();
  }, [refresh]);

  const clearAll = useCallback(async () => {
    await clearAllOfflineChapters();
    await refresh();
  }, [refresh]);

  const setAutoDeleteAfterRead = useCallback((enabled: boolean) => {
    setAutoDeleteOfflineSetting(enabled);
    setAutoDeleteAfterReadState(enabled);
  }, []);

  return {
    chapters,
    downloadedKeys,
    downloading,
    totalBytes,
    quotaBytes,
    autoDeleteAfterRead,
    isDownloaded,
    downloadChapter,
    downloadNextBatch,
    removeChapter,
    clearAll,
    setAutoDeleteAfterRead,
    refresh,
  };
}
