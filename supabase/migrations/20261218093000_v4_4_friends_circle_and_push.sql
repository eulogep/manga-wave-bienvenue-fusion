-- Manga Wave V4.4 — Web Push subscriptions, friend recommendations, anti-spoiler reviews & reading clubs

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.friend_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_label TEXT NOT NULL DEFAULT 'Un ami',
  recipient_email TEXT NOT NULL,
  canonical_manga_id INTEGER NOT NULL,
  manga_title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.friend_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_label TEXT NOT NULL DEFAULT 'Lecteur',
  canonical_manga_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  body TEXT NOT NULL DEFAULT '',
  has_spoilers BOOLEAN NOT NULL DEFAULT FALSE,
  up_to_chapter NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, canonical_manga_id)
);

CREATE TABLE IF NOT EXISTS public.reading_clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE,
  canonical_manga_id INTEGER,
  manga_title TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reading_club_members (
  club_id UUID NOT NULL REFERENCES public.reading_clubs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Membre',
  current_chapter NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.reading_club_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES public.reading_clubs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_label TEXT NOT NULL DEFAULT 'Membre',
  chapter_number NUMERIC NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_friend_reviews_manga ON public.friend_reviews (canonical_manga_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_club_notes_club ON public.reading_club_notes (club_id, chapter_number ASC, created_at DESC);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_club_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own sent or received recommendations" ON public.friend_recommendations;
CREATE POLICY "Users read own sent or received recommendations"
  ON public.friend_recommendations FOR SELECT
  USING (auth.uid() = sender_id OR lower(recipient_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "Users send recommendations" ON public.friend_recommendations;
CREATE POLICY "Users send recommendations"
  ON public.friend_recommendations FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "Circle members read friend reviews" ON public.friend_reviews;
CREATE POLICY "Circle members read friend reviews"
  ON public.friend_reviews FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authors manage own reviews" ON public.friend_reviews;
CREATE POLICY "Authors manage own reviews"
  ON public.friend_reviews FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Authenticated users read clubs" ON public.reading_clubs;
CREATE POLICY "Authenticated users read clubs"
  ON public.reading_clubs FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated users create clubs" ON public.reading_clubs;
CREATE POLICY "Authenticated users create clubs"
  ON public.reading_clubs FOR INSERT
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Club members read roster" ON public.reading_club_members;
CREATE POLICY "Club members read roster"
  ON public.reading_club_members FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Members manage own club progress" ON public.reading_club_members;
CREATE POLICY "Members manage own club progress"
  ON public.reading_club_members FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Club members read notes" ON public.reading_club_notes;
CREATE POLICY "Club members read notes"
  ON public.reading_club_notes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reading_club_members m
      WHERE m.club_id = reading_club_notes.club_id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Club members post own notes" ON public.reading_club_notes;
CREATE POLICY "Club members post own notes"
  ON public.reading_club_notes FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.reading_club_members m
      WHERE m.club_id = reading_club_notes.club_id AND m.user_id = auth.uid()
    )
  );
