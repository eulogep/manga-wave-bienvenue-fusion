-- ÉTAPE 2 : crée les tables V4.1 à V4.4 et les protections V4.6.
-- Tout ou rien : à la moindre erreur, rien n'est modifié. Aucune table existante n'est touchée.
-- V4.5 (recherche sémantique, télémétrie) est laissée de côté : le site ne s'en sert pas encore.
--
-- AVANT DE LANCER : remplace l'adresse ci-dessous par celle de TON compte Manga Wave.
BEGIN;
SELECT set_config('mw.admin_email', 'REMPLACE-MOI@exemple.fr', true);

DO $$
BEGIN
  IF to_regclass('public.member_access') IS NOT NULL THEN
    RAISE EXCEPTION 'Les tables V4 existent déjà : script arrêté, rien n''a changé.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(current_setting('mw.admin_email'))) THEN
    RAISE EXCEPTION 'Aucun compte avec l''adresse « % » : corrige-la en haut du script. Rien n''a changé.', current_setting('mw.admin_email');
  END IF;
END $$;

-- ═══ 20261123190000_v4_1_invites_and_access.sql
-- Manga Wave V4.1 — Invite-only access & friends allowlist (V4-103)
-- Protects private circle accounts and the dedicated Playwright worker.

CREATE TABLE IF NOT EXISTS public.member_access (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invite_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  allowed_email TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 25),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  note TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT invite_code_uppercase CHECK (code = upper(trim(code)))
);

CREATE INDEX IF NOT EXISTS idx_invite_codes_created_by ON public.invite_codes (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_access_role_status ON public.member_access (role, status);

-- Backfill existing users so nobody is locked out when applying V4.1
INSERT INTO public.member_access (user_id, role, status)
SELECT
  u.id,
  CASE
    WHEN row_number() OVER (ORDER BY u.created_at ASC) = 1
      AND NOT EXISTS (SELECT 1 FROM public.member_access WHERE role = 'admin' AND status = 'active')
    THEN 'admin'
    ELSE 'member'
  END,
  'active'
FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- Helper: check if current caller is an active admin
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.member_access
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

ALTER TABLE public.member_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view own access" ON public.member_access;
CREATE POLICY "Members can view own access"
  ON public.member_access
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_active_admin());

DROP POLICY IF EXISTS "Admins manage member access" ON public.member_access;
CREATE POLICY "Admins manage member access"
  ON public.member_access
  FOR ALL
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Admins manage invite codes" ON public.invite_codes;
CREATE POLICY "Admins manage invite codes"
  ON public.invite_codes
  FOR ALL
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- Public/anon pre-validation RPC (never leaks table rows)
CREATE OR REPLACE FUNCTION public.validate_invite_code(
  p_code TEXT,
  p_email TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invite_codes ic
    WHERE ic.code = upper(trim(coalesce(p_code, '')))
      AND ic.revoked_at IS NULL
      AND (ic.expires_at IS NULL OR ic.expires_at > now())
      AND ic.uses_count < ic.max_uses
      AND (
        ic.allowed_email IS NULL
        OR trim(ic.allowed_email) = ''
        OR lower(trim(ic.allowed_email)) = lower(trim(coalesce(p_email, '')))
      )
  );
$$;

-- Authenticated atomic redemption RPC
CREATE OR REPLACE FUNCTION public.redeem_invite_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_invite public.invite_codes%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Already an active member? Succeed idempotently.
  IF EXISTS (
    SELECT 1 FROM public.member_access
    WHERE user_id = v_user_id AND status = 'active'
  ) THEN
    RETURN TRUE;
  END IF;

  SELECT *
  INTO v_invite
  FROM public.invite_codes
  WHERE code = upper(trim(coalesce(p_code, '')))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF v_invite.revoked_at IS NOT NULL
     OR (v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= now())
     OR v_invite.uses_count >= v_invite.max_uses
     OR (
       v_invite.allowed_email IS NOT NULL
       AND trim(v_invite.allowed_email) <> ''
       AND lower(trim(v_invite.allowed_email)) <> v_email
     ) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.invite_codes
  SET uses_count = uses_count + 1
  WHERE id = v_invite.id;

  INSERT INTO public.member_access (user_id, role, status, invited_by)
  VALUES (v_user_id, 'member', 'active', v_invite.created_by)
  ON CONFLICT (user_id)
  DO UPDATE SET status = 'active', invited_by = EXCLUDED.invited_by;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.validate_invite_code(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_invite_code(TEXT, TEXT) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.redeem_invite_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invite_code(TEXT) TO authenticated;

-- ═══ 20261124070000_v4_2_reader_bookmarks_and_overrides.sql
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

-- ═══ 20261218090000_v4_3_user_preferences.sql
-- Manga Wave V4.3 — Synced user preferences (V4-304)

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_languages TEXT[] NOT NULL DEFAULT ARRAY['fr', 'en'],
  hidden_genres TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  adult_content_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  discord_webhook_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own preferences" ON public.user_preferences;
CREATE POLICY "Users manage own preferences"
  ON public.user_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ═══ 20261218093000_v4_4_friends_circle_and_push.sql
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

-- ═══ 20261222090000_v4_6_circle_hardening.sql
-- Manga Wave V4.6 — Private circle hardening
-- Follows V4.1 to V4.4: explicit API rights, circle-only social features, lasting revocations.

CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.member_access
    WHERE user_id = auth.uid() AND status = 'active'
  );
$$;

-- The site replays the invite code at every sign-in: without this check, a revoked
-- member holding a reusable code would become active again on their own.
CREATE OR REPLACE FUNCTION public.redeem_invite_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_status TEXT;
  v_invite public.invite_codes%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_invite
  FROM public.invite_codes
  WHERE code = upper(trim(coalesce(p_code, '')))
  FOR UPDATE;

  -- Read after the lock, so two simultaneous calls cannot use the code twice.
  SELECT status INTO v_status FROM public.member_access WHERE user_id = v_user_id;
  IF v_status IS NOT NULL THEN
    RETURN v_status = 'active';
  END IF;

  IF v_invite.id IS NULL
     OR v_invite.revoked_at IS NOT NULL
     OR (v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= now())
     OR v_invite.uses_count >= v_invite.max_uses
     OR (
       v_invite.allowed_email IS NOT NULL
       AND trim(v_invite.allowed_email) <> ''
       AND lower(trim(v_invite.allowed_email)) <> v_email
     ) THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.member_access (user_id, role, status, invited_by)
  VALUES (v_user_id, 'member', 'active', v_invite.created_by);
  UPDATE public.invite_codes SET uses_count = uses_count + 1 WHERE id = v_invite.id;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_member() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.redeem_invite_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_invite_code(TEXT) TO authenticated;

-- Names shown in clubs and reviews come from email addresses: circle members only.
ALTER POLICY "Circle members read friend reviews" ON public.friend_reviews
  USING (public.is_active_member());
ALTER POLICY "Authors manage own reviews" ON public.friend_reviews
  WITH CHECK (auth.uid() = user_id AND public.is_active_member());
ALTER POLICY "Authenticated users read clubs" ON public.reading_clubs
  USING (public.is_active_member());
ALTER POLICY "Authenticated users create clubs" ON public.reading_clubs
  WITH CHECK (auth.uid() = created_by AND public.is_active_member());
ALTER POLICY "Club members read roster" ON public.reading_club_members
  USING (public.is_active_member());
ALTER POLICY "Members manage own club progress" ON public.reading_club_members
  WITH CHECK (auth.uid() = user_id AND public.is_active_member());
ALTER POLICY "Club members read notes" ON public.reading_club_notes
  USING (
    public.is_active_member()
    AND EXISTS (
      SELECT 1 FROM public.reading_club_members m
      WHERE m.club_id = reading_club_notes.club_id AND m.user_id = auth.uid()
    )
  );
ALTER POLICY "Club members post own notes" ON public.reading_club_notes
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_active_member()
    AND EXISTS (
      SELECT 1 FROM public.reading_club_members m
      WHERE m.club_id = reading_club_notes.club_id AND m.user_id = auth.uid()
    )
  );

-- Explicit rights: never depend on the project's defaults for new tables.
REVOKE ALL ON
  public.member_access, public.invite_codes, public.series_reader_overrides,
  public.chapter_bookmarks, public.user_preferences, public.push_subscriptions,
  public.friend_recommendations, public.friend_reviews, public.reading_clubs,
  public.reading_club_members, public.reading_club_notes
FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.member_access, public.invite_codes, public.series_reader_overrides,
  public.chapter_bookmarks, public.user_preferences, public.push_subscriptions,
  public.friend_reviews, public.reading_club_members
TO authenticated;
GRANT SELECT, INSERT ON
  public.friend_recommendations, public.reading_clubs, public.reading_club_notes
TO authenticated;

GRANT ALL ON
  public.member_access, public.invite_codes, public.series_reader_overrides,
  public.chapter_bookmarks, public.user_preferences, public.push_subscriptions,
  public.friend_recommendations, public.friend_reviews, public.reading_clubs,
  public.reading_club_members, public.reading_club_notes
TO service_role;

-- ═══ Administrateur : le compte choisi, et non le plus ancien.
UPDATE public.member_access m
SET role = CASE WHEN lower(u.email) = lower(current_setting('mw.admin_email')) THEN 'admin' ELSE 'member' END
FROM auth.users u
WHERE u.id = m.user_id;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Résultat attendu : 1 admin, et autant de membres que d'autres comptes.
SELECT role, status, count(*) FROM public.member_access GROUP BY role, status ORDER BY role;
