-- ÉTAPE 1 : lecture seule, ne change rien.
-- Tables V4 : « présente » doit être false partout. Sinon, ne lance pas l'étape 2.
SELECT 'table' AS info, t AS nom, (to_regclass('public.' || t) IS NOT NULL)::text AS presente
FROM unnest(ARRAY[
  'member_access', 'invite_codes', 'series_reader_overrides', 'chapter_bookmarks',
  'user_preferences', 'push_subscriptions', 'friend_recommendations', 'friend_reviews',
  'reading_clubs', 'reading_club_members', 'reading_club_notes'
]) AS t
UNION ALL
-- Tous ces comptes deviendront membres actifs du cercle, comptes de test compris.
SELECT 'compte', coalesce(email, id::text), to_char(created_at, 'YYYY-MM-DD')
FROM auth.users
ORDER BY 1 DESC, 3, 2;
