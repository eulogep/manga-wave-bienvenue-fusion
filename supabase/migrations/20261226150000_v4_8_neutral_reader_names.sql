-- Manga Wave V4.8 — Neutral names in clubs and friend reviews
-- Names already saved were the first part of members' e-mail addresses. This replaces them
-- with the alias the site now writes (src/domain/readerAlias.ts). Run it after the site is
-- online; it can be run again safely if an old open tab saved an e-mail name since.

BEGIN;

-- Temporary: disappears with the session.
CREATE OR REPLACE FUNCTION pg_temp.reader_alias(p_user UUID)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  id TEXT := p_user::text;
  hash BIGINT := 0;
BEGIN
  FOR i IN 1..length(id) LOOP
    hash := (hash * 31 + ascii(substr(id, i, 1))) % 4294967296;
  END LOOP;
  RETURN 'Lecteur ' || (1000 + hash % 9000);
END;
$$;

UPDATE public.friend_reviews SET author_label = pg_temp.reader_alias(user_id)
  WHERE author_label IS DISTINCT FROM pg_temp.reader_alias(user_id);
UPDATE public.reading_club_members SET display_name = pg_temp.reader_alias(user_id)
  WHERE display_name IS DISTINCT FROM pg_temp.reader_alias(user_id);
UPDATE public.reading_club_notes SET author_label = pg_temp.reader_alias(user_id)
  WHERE author_label IS DISTINCT FROM pg_temp.reader_alias(user_id);

COMMIT;

-- Check: each count must be 0.
SELECT
  (SELECT count(*) FROM public.friend_reviews WHERE author_label !~ '^Lecteur [0-9]{4}$') AS avis_restants,
  (SELECT count(*) FROM public.reading_club_members WHERE display_name !~ '^Lecteur [0-9]{4}$') AS membres_restants,
  (SELECT count(*) FROM public.reading_club_notes WHERE author_label !~ '^Lecteur [0-9]{4}$') AS notes_restantes;
