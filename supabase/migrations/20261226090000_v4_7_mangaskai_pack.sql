-- Manga Wave v4.7 — Mangas Kaï inspired pack
-- Adds daily_game_scores (cover blur & synopsis quiz leaderboards)
-- and feature_ideas / feature_idea_votes (friends idea box with atomic votes).
-- Fully additive & idempotent.

-- 1. Daily mini-games scores & streaks
CREATE TABLE IF NOT EXISTS public.daily_game_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  game_mode text NOT NULL CHECK (game_mode IN ('cover_blur', 'synopsis_quiz')),
  day_key text NOT NULL,
  won boolean NOT NULL DEFAULT false,
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 10),
  score integer NOT NULL CHECK (score BETWEEN 0 AND 1000),
  streak integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, game_mode, day_key)
);

CREATE INDEX IF NOT EXISTS daily_game_scores_leaderboard_idx
  ON public.daily_game_scores (game_mode, day_key, score DESC, attempts ASC);

ALTER TABLE public.daily_game_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read daily game scores" ON public.daily_game_scores;
CREATE POLICY "Authenticated users read daily game scores"
  ON public.daily_game_scores
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own daily game score" ON public.daily_game_scores;
CREATE POLICY "Users insert own daily game score"
  ON public.daily_game_scores
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own daily game score" ON public.daily_game_scores;
CREATE POLICY "Users update own daily game score"
  ON public.daily_game_scores
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Feature & series idea box
CREATE TABLE IF NOT EXISTS public.feature_ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_label text NOT NULL,
  category text NOT NULL CHECK (category IN ('series', 'feature', 'source', 'design')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 140),
  description text,
  reference_url text,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'planned', 'shipped')),
  votes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feature_ideas_votes_idx
  ON public.feature_ideas (votes_count DESC, created_at DESC);

ALTER TABLE public.feature_ideas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read feature ideas" ON public.feature_ideas;
CREATE POLICY "Anyone can read feature ideas"
  ON public.feature_ideas
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated users insert own feature ideas" ON public.feature_ideas;
CREATE POLICY "Authenticated users insert own feature ideas"
  ON public.feature_ideas
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Only admins move an idea to planned or shipped; the vote trigger owns votes_count.
DROP POLICY IF EXISTS "Authors or admins update feature ideas" ON public.feature_ideas;
DROP POLICY IF EXISTS "Admins update feature ideas" ON public.feature_ideas;
CREATE POLICY "Admins update feature ideas"
  ON public.feature_ideas
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.member_access m
      WHERE m.user_id = auth.uid() AND m.role = 'admin' AND m.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.member_access m
      WHERE m.user_id = auth.uid() AND m.role = 'admin' AND m.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Authors or admins delete feature ideas" ON public.feature_ideas;
CREATE POLICY "Authors or admins delete feature ideas"
  ON public.feature_ideas
  FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.member_access m
      WHERE m.user_id = auth.uid() AND m.role = 'admin' AND m.status = 'active'
    )
  );

-- 3. Idea votes with atomic counter trigger
CREATE TABLE IF NOT EXISTS public.feature_idea_votes (
  idea_id uuid NOT NULL REFERENCES public.feature_ideas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (idea_id, user_id)
);

ALTER TABLE public.feature_idea_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read feature idea votes" ON public.feature_idea_votes;
DROP POLICY IF EXISTS "Members read feature idea votes" ON public.feature_idea_votes;
CREATE POLICY "Members read feature idea votes"
  ON public.feature_idea_votes
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own feature idea vote" ON public.feature_idea_votes;
CREATE POLICY "Users insert own feature idea vote"
  ON public.feature_idea_votes
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own feature idea vote" ON public.feature_idea_votes;
CREATE POLICY "Users delete own feature idea vote"
  ON public.feature_idea_votes
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.sync_feature_idea_votes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.feature_ideas
      SET votes_count = votes_count + 1,
          updated_at = now()
      WHERE id = NEW.idea_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.feature_ideas
      SET votes_count = GREATEST(0, votes_count - 1),
          updated_at = now()
      WHERE id = OLD.idea_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_feature_idea_votes_count ON public.feature_idea_votes;
CREATE TRIGGER trg_sync_feature_idea_votes_count
  AFTER INSERT OR DELETE ON public.feature_idea_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_feature_idea_votes_count();

-- 4. Explicit rights: never depend on the project's defaults for new tables.
REVOKE ALL ON public.daily_game_scores, public.feature_ideas, public.feature_idea_votes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.daily_game_scores TO authenticated;
GRANT SELECT ON public.feature_ideas TO anon, authenticated;
GRANT INSERT (user_id, author_label, category, title, description, reference_url) ON public.feature_ideas TO authenticated;
GRANT UPDATE (status) ON public.feature_ideas TO authenticated;
GRANT DELETE ON public.feature_ideas TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.feature_idea_votes TO authenticated;
GRANT ALL ON public.daily_game_scores, public.feature_ideas, public.feature_idea_votes TO service_role;
