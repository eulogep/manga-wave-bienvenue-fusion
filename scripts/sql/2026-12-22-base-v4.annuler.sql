-- Annule l'étape 2. Refuse de s'exécuter si des données ont déjà été enregistrées dans ces tables.
BEGIN;
DO $$
DECLARE
  t TEXT;
  used BOOLEAN;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'invite_codes', 'series_reader_overrides', 'chapter_bookmarks', 'user_preferences',
    'push_subscriptions', 'friend_recommendations', 'friend_reviews', 'reading_clubs'
  ] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', t) INTO used;
    IF used THEN
      RAISE EXCEPTION 'La table % contient des données : annulation refusée, rien n''a changé.', t;
    END IF;
  END LOOP;
END $$;

DROP TABLE public.reading_club_notes, public.reading_club_members, public.reading_clubs,
  public.friend_reviews, public.friend_recommendations, public.push_subscriptions,
  public.user_preferences, public.chapter_bookmarks, public.series_reader_overrides,
  public.invite_codes, public.member_access;
DROP FUNCTION public.redeem_invite_code(TEXT), public.validate_invite_code(TEXT, TEXT),
  public.is_active_member(), public.is_active_admin();
NOTIFY pgrst, 'reload schema';
COMMIT;
