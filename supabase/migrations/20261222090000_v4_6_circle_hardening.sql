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
