import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  bookmarkLogicalKey,
  normalizeBookmarkNote,
  removeBookmarkFromList,
  sortBookmarks,
  upsertBookmarkList,
  type ChapterBookmark,
} from '@/domain/chapterBookmarks';

const STORAGE_KEY = 'manga_wave_chapter_bookmarks_v4';

type RemoteBookmarkRow = {
  id: string;
  series_key: string;
  source: string;
  manga_id: string;
  manga_title: string;
  chapter_id: string;
  chapter_number: string;
  language: string;
  page_index: number;
  note: string;
  created_at: string;
  updated_at: string;
};

function mapRemoteRow(row: RemoteBookmarkRow): ChapterBookmark {
  return {
    id: row.id,
    seriesKey: row.series_key,
    source: row.source,
    mangaId: row.manga_id,
    mangaTitle: row.manga_title,
    chapterId: row.chapter_id,
    chapterNumber: row.chapter_number,
    language: row.language,
    pageIndex: row.page_index,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readLocalBookmarks(): ChapterBookmark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? sortBookmarks(parsed as ChapterBookmark[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBookmarks(items: ChapterBookmark[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage write failure in private browsing.
  }
}

const bookmarksTable = () => (supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        order: (col2: string, opts: { ascending: boolean }) => Promise<{ data: RemoteBookmarkRow[] | null; error: unknown }>;
      };
    };
    upsert: (row: Record<string, unknown>, opts?: { onConflict?: string }) => Promise<{ error: unknown }>;
    delete: () => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => {
          eq: (col3: string, val3: string) => {
            eq: (col4: string, val4: number) => Promise<{ error: unknown }>;
          };
        };
      };
    };
  };
}).from('chapter_bookmarks');

export function useChapterBookmarks(seriesKey?: string) {
  const { user } = useAuth();
  const [allBookmarks, setAllBookmarks] = useState<ChapterBookmark[]>(readLocalBookmarks);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    bookmarksTable()
      .select('id, series_key, source, manga_id, manga_title, chapter_id, chapter_number, language, page_index, note, created_at, updated_at')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const merged = data.map(mapRemoteRow).reduce(
          (acc, item) => upsertBookmarkList(acc, item),
          readLocalBookmarks(),
        );
        writeLocalBookmarks(merged);
        setAllBookmarks(merged);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [user]);

  const bookmarks = useMemo(
    () => (seriesKey ? allBookmarks.filter((item) => item.seriesKey === seriesKey) : allBookmarks),
    [allBookmarks, seriesKey],
  );

  const saveBookmark = useCallback((input: {
    seriesKey: string;
    source: string;
    mangaId: string;
    mangaTitle: string;
    chapterId: string;
    chapterNumber: string;
    language: string;
    pageIndex: number;
    note?: string;
  }) => {
    const now = new Date().toISOString();
    const next: ChapterBookmark = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `bm-${Date.now()}`,
      seriesKey: input.seriesKey,
      source: input.source,
      mangaId: input.mangaId,
      mangaTitle: input.mangaTitle,
      chapterId: input.chapterId,
      chapterNumber: input.chapterNumber,
      language: input.language || 'fr',
      pageIndex: input.pageIndex,
      note: normalizeBookmarkNote(input.note),
      createdAt: now,
      updatedAt: now,
    };

    setAllBookmarks((current) => {
      const updated = upsertBookmarkList(current, next);
      writeLocalBookmarks(updated);
      return updated;
    });

    if (user) {
      void bookmarksTable()
        .upsert({
          user_id: user.id,
          series_key: next.seriesKey,
          source: next.source,
          manga_id: next.mangaId,
          manga_title: next.mangaTitle,
          chapter_id: next.chapterId,
          chapter_number: next.chapterNumber,
          language: next.language,
          page_index: next.pageIndex,
          note: next.note,
          updated_at: next.updatedAt,
        }, { onConflict: 'user_id,series_key,chapter_id,page_index' })
        .then(undefined, () => undefined);
    }

    return next;
  }, [user]);

  const deleteBookmark = useCallback((bookmark: ChapterBookmark) => {
    const key = bookmarkLogicalKey(bookmark);
    setAllBookmarks((current) => {
      const updated = removeBookmarkFromList(current, key);
      writeLocalBookmarks(updated);
      return updated;
    });

    if (user) {
      void bookmarksTable()
        .delete()
        .eq('user_id', user.id)
        .eq('series_key', bookmark.seriesKey)
        .eq('chapter_id', bookmark.chapterId)
        .eq('page_index', bookmark.pageIndex)
        .then(undefined, () => undefined);
    }
  }, [user]);

  return {
    bookmarks,
    allBookmarks,
    saveBookmark,
    deleteBookmark,
  };
}
