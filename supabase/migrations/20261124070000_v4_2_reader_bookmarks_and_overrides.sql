-- Manga Wave V4.2 — Reader per-series overrides & chapter bookmarks (V4-202, V4-205)

CREATE TABLE IF NOT EXISTS public.series_reader_overrides (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_key TEXT NOT NULL,
  reading_mode TEXT NOT NULL CHECK (
    reading_mode IN ('vertical', 'webtoon', 'single_page', 'double_page', 'manga_rtl', 'comic_ltr')
  ),
  reading_direction TEXT NOT NULL DEFAULT 'rtl' CHECK (reading_direction IN ('rtl', 'ltr')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_key)
);

CREATE TABLE IF NOT EXISTS public.chapter_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_key TEXT NOT NULL,
  source TEXT NOT NULL,
  manga_id TEXT NOT NULL,
  manga_title TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  chapter_number TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'fr',
  page_index INTEGER NOT NULL CHECK (page_index >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, series_key, chapter_id, page_index)
);

CREATE INDEX IF NOT EXISTS idx_chapter_bookmarks_user_series
  ON public.chapter_bookmarks (user_id, series_key, updated_at DESC);

ALTER TABLE public.series_reader_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own series reader overrides" ON public.series_reader_overrides;
CREATE POLICY "Users manage own series reader overrides"
  ON public.series_reader_overrides
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own chapter bookmarks" ON public.chapter_bookmarks;
CREATE POLICY "Users manage own chapter bookmarks"
  ON public.chapter_bookmarks
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
