-- Fusionne les 6 doublons restants et corrige leur cause. Rien à remplacer dedans.
-- Tout ou rien : à la moindre erreur, rien n'est modifié.
-- Les lignes d'origine sont copiées dans le schéma « sauvegarde_doublons_2 ».
begin;

do $$
begin
  if to_regnamespace('sauvegarde_doublons_2') is not null then
    raise exception 'Ce script a déjà été exécuté : rien n''a changé.';
  end if;
  if to_regclass('public.manga_redirects') is null then
    raise exception 'Le script doublons-asurascans doit être lancé avant : rien n''a changé.';
  end if;
end $$;

lock table public.mangas, public.manga_source_mappings in share row exclusive mode;

-- ═══ supabase/migrations/20261222150000_match_titles_across_sources.sql
-- Two remaining causes of duplicates between sources.

-- 1. "Kagura Bachi" and "Kagurabachi" are the same title. Short titles keep their spaces.
create or replace function public.manga_title_key(value text)
returns text
language sql
stable
set search_path = public, extensions
as $$
  select case
    when length(replace(normalized, ' ', '')) >= 8 then replace(normalized, ' ', '')
    else normalized
  end
  from (select public.normalize_manga_title(value) as normalized) title;
$$;
grant execute on function public.manga_title_key(text) to anon, authenticated, service_role;

create or replace function public.find_canonical_manga(candidate_title text)
returns table (
  manga_id bigint,
  title text,
  confidence numeric,
  match_reason text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with candidate as (
    select public.normalize_manga_title(candidate_title) as normalized,
      public.manga_title_key(candidate_title) as title_key
  )
  select
    manga.id,
    manga.title,
    case
      when manga.normalized_title = candidate.normalized
        or public.manga_title_key(manga.title) = candidate.title_key then 1::numeric
      when exists (
        select 1 from unnest(manga.aliases) alias
        where public.manga_title_key(alias) = candidate.title_key
      ) then 0.95::numeric
      else round(similarity(manga.normalized_title, candidate.normalized)::numeric, 3)
    end,
    case
      when manga.normalized_title = candidate.normalized
        or public.manga_title_key(manga.title) = candidate.title_key then 'exact_title'
      when exists (
        select 1 from unnest(manga.aliases) alias
        where public.manga_title_key(alias) = candidate.title_key
      ) then 'exact_alias'
      else 'fuzzy_title'
    end
  from public.mangas manga
  cross join candidate
  where manga.normalized_title = candidate.normalized
     or public.manga_title_key(manga.title) = candidate.title_key
     or exists (
       select 1 from unnest(manga.aliases) alias
       where public.manga_title_key(alias) = candidate.title_key
     )
     or similarity(manga.normalized_title, candidate.normalized) >= 0.3
  order by 3 desc, manga.id
  limit 10;
$$;

grant execute on function public.find_canonical_manga(text) to anon, authenticated;

create or replace function public.upsert_source_catalog(
  requested_source_id text,
  items jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  item jsonb;
  canonical_id bigint;
  normalized text;
  v_source_manga_id text;
  v_cover text;
  v_previous_cover text;
  source_title text;
  source_status text;
  source_rating numeric;
  source_genres text[];
  source_content_rating text;
  processed integer := 0;
begin
  if jsonb_typeof(items) <> 'array' then
    raise exception 'items doit être un tableau JSON';
  end if;

  for item in select value from jsonb_array_elements(items)
  loop
    v_source_manga_id := public.stable_source_manga_id(requested_source_id, nullif(item->>'id', ''));
    source_title := nullif(item->>'title', '');
    if v_source_manga_id is null or source_title is null then
      continue;
    end if;

    v_cover := nullif(item->>'coverUrl', '');
    v_previous_cover := null;
    normalized := public.normalize_manga_title(source_title);
    source_status := lower(coalesce(item->>'status', 'ongoing'));
    if source_status not in ('ongoing', 'completed', 'hiatus', 'cancelled') then
      source_status := 'ongoing';
    end if;
    source_rating := case
      when coalesce(item->>'rating', '') ~ '^[0-9]+([.][0-9]+)?$' then least((item->>'rating')::numeric, 10)
      else null
    end;
    source_genres := array(
      select jsonb_array_elements_text(coalesce(item->'genres', '[]'::jsonb))
    );
    -- Prefer an explicit signal from the extractor payload when present
    -- (e.g. a source that already exposes its own rating scale); fall back
    -- to classifying the source's own genre tags otherwise.
    source_content_rating := coalesce(
      nullif(item->>'contentRating', ''),
      public.classify_content_rating_from_genres(source_genres)
    );

    select mapping.manga_id, mapping.metadata->>'coverUrl' into canonical_id, v_previous_cover
    from public.manga_source_mappings mapping
    where mapping.source_id = requested_source_id
      and mapping.source_manga_id = v_source_manga_id;

    if canonical_id is null then
      select manga.id into canonical_id
      from public.mangas manga
      where (
        public.manga_title_key(manga.title) = public.manga_title_key(source_title)
        or public.manga_title_key(source_title) = any (
           select public.manga_title_key(alias)
           from unnest(manga.aliases) alias
        )
      )
      and not exists (
        select 1
        from public.manga_source_mappings existing_mapping
        where existing_mapping.manga_id = manga.id
          and existing_mapping.source_id = requested_source_id
      )
      order by (manga.normalized_title = normalized) desc, manga.id
      limit 1;
    end if;

    if canonical_id is null then
      insert into public.mangas (
        title, normalized_title, cover_image, status, genre, rating, content_rating, last_synced_at
      ) values (
        source_title,
        normalized,
        v_cover,
        source_status,
        coalesce(source_genres, '{}'),
        source_rating,
        source_content_rating,
        now()
      ) returning id into canonical_id;
    else
      -- Never overwrite an existing rating (e.g. one already set from a more
      -- authoritative source) and never clear one back to null.
      update public.mangas
      -- A cover that came from this source follows it: the old file disappears when it changes.
      set cover_image = case
            when cover_image is null or cover_image = v_previous_cover then coalesce(v_cover, cover_image)
            else cover_image
          end,
          genre = case when cardinality(genre) = 0 then coalesce(source_genres, '{}') else genre end,
          content_rating = coalesce(content_rating, source_content_rating),
          last_synced_at = now()
      where id = canonical_id;
    end if;

    insert into public.manga_source_mappings (
      manga_id,
      source_id,
      source_manga_id,
      source_url,
      source_title,
      normalized_source_title,
      match_confidence,
      metadata,
      last_synced_at
    ) values (
      canonical_id,
      requested_source_id,
      v_source_manga_id,
      nullif(item->>'url', ''),
      source_title,
      normalized,
      case when exists (
        select 1 from public.mangas manga
        where manga.id = canonical_id and manga.normalized_title = normalized
      ) then 1 else 0.8 end,
      item,
      now()
    )
    on conflict on constraint manga_source_mappings_source_id_source_manga_id_key do update
      set source_url = excluded.source_url,
          source_title = excluded.source_title,
          normalized_source_title = excluded.normalized_source_title,
          metadata = excluded.metadata,
          last_synced_at = now();

    processed := processed + 1;
  end loop;

  return processed;
end;
$$;
revoke all on function public.upsert_source_catalog(text, jsonb) from public, anon, authenticated;
grant execute on function public.upsert_source_catalog(text, jsonb) to service_role;

-- 2. Some sources gave their own name as the author, so MangaDex saw a different author
--    and added the work again. An unknown author no longer prevents the match.
update public.mangas
set author = null
where mangadex_id is null and author in ('AsuraScans', 'FlameComics');

-- ═══ Fusion : (fiche retirée, fiche gardée)
create temp table pairs on commit drop as
select manga_id, keep_id, title_key from (values
  (283::bigint, 85::bigint, 'shingekinokyojin'),
  (199, 786, 'dungeonreset'),
  (218, 695, 'gachiakuta'),
  (246, 366, 'kagurabachi'),
  (340, 274, 'evolutionbeginswithabigtree'),
  (3949, 22099, 'nanomachine')
) as pair(manga_id, keep_id, title_key);

do $$
begin
  -- Chaque numéro doit encore désigner l'œuvre vérifiée le 22 décembre 2026.
  if (select count(*) from pairs p
      join public.mangas a on a.id = p.manga_id and public.manga_title_key(a.title) = p.title_key
      join public.mangas b on b.id = p.keep_id and public.manga_title_key(b.title) = p.title_key
      where a.mangadex_id is null) <> 6 then
    raise exception 'Une des 12 fiches a changé : rien n''a été modifié.';
  end if;
  if exists (select 1 from public.chapters c join pairs p on p.manga_id = c.manga_id) then
    raise exception 'Des chapitres locaux sont liés aux doublons : rien n''a changé.';
  end if;
end $$;
insert into pairs select keep_id, keep_id, title_key from pairs;

-- Sauvegarde
create schema sauvegarde_doublons_2;
revoke all on schema sauvegarde_doublons_2 from public;
do $$
declare t text;
begin
  create table sauvegarde_doublons_2.groupes as select * from pairs;
  create table sauvegarde_doublons_2.mangas as
    select m.* from public.mangas m where m.id in (select manga_id from pairs);
  create table sauvegarde_doublons_2.manga_source_mappings as
    select m.* from public.manga_source_mappings m where m.manga_id in (select manga_id from pairs);
  create table sauvegarde_doublons_2.manga_redirects as select * from public.manga_redirects;
  foreach t in array array['user_favorites', 'user_follows', 'user_followed_chapter_state', 'user_notifications',
    'user_list_items', 'user_reading_history', 'user_canonical_reading_progress',
    'friend_reviews', 'friend_recommendations', 'reading_clubs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create table sauvegarde_doublons_2.%I as select * from public.%I', t, t);
    end if;
  end loop;
end $$;

-- Les suivis d'abord : les chapitres suivis en dépendent.
insert into public.user_follows (user_id, canonical_manga_id, created_at)
select f.user_id, g.keep_id, min(f.created_at)
from public.user_follows f
join pairs g on g.manga_id = f.canonical_manga_id
where g.manga_id <> g.keep_id
group by f.user_id, g.keep_id
on conflict (user_id, canonical_manga_id) do nothing;

-- Une seule ligne par personne et par série : celle de la fiche gardée passe avant les autres.
do $$
declare spec record;
begin
  for spec in select * from (values
    ('user_favorites', 'manga_id', 't.user_id'),
    ('user_notifications', 'canonical_manga_id', 't.user_id, t.canonical_chapter_key, t.type'),
    ('user_followed_chapter_state', 'manga_id', 't.user_id, t.canonical_chapter_key'),
    ('user_list_items', 'canonical_manga_id', 't.list_id'),
    ('friend_reviews', 'canonical_manga_id', 't.user_id')
  ) as s(tab, col, owner) loop
    if to_regclass('public.' || spec.tab) is null then continue; end if;
    execute format($q$
      with ranked as (
        select t.ctid as line, g.keep_id, g.manga_id,
          row_number() over (partition by g.keep_id, %3$s order by (g.manga_id = g.keep_id) desc, g.manga_id desc) as position
        from public.%1$I t join pairs g on g.manga_id = t.%2$I
      )
      update public.%1$I t set %2$I = ranked.keep_id
      from ranked
      where t.ctid = ranked.line and ranked.position = 1 and ranked.manga_id <> ranked.keep_id
    $q$, spec.tab, spec.col, spec.owner);
  end loop;
end $$;

update public.user_reading_history h set canonical_manga_id = g.keep_id
from pairs g where g.manga_id = h.canonical_manga_id and g.manga_id <> g.keep_id;
update public.user_canonical_reading_progress p set canonical_manga_id = g.keep_id
from pairs g where g.manga_id = p.canonical_manga_id and g.manga_id <> g.keep_id;
do $$
begin
  if to_regclass('public.friend_recommendations') is not null then
    update public.friend_recommendations r set canonical_manga_id = g.keep_id
    from pairs g where g.manga_id = r.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
  if to_regclass('public.reading_clubs') is not null then
    update public.reading_clubs c set canonical_manga_id = g.keep_id
    from pairs g where g.manga_id = c.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
  -- Un avis en trop (même personne, même série) n'a pas de lien direct au catalogue : on le retire ici.
  if to_regclass('public.friend_reviews') is not null then
    delete from public.friend_reviews r using pairs g
    where g.manga_id = r.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
end $$;

-- Les liens vers d'autres sources (Comick…) rejoignent la fiche gardée si elle ne les a pas.
with ranked as (
  select m.id, g.keep_id, g.manga_id,
    row_number() over (partition by g.keep_id, m.source_id order by (g.manga_id = g.keep_id) desc, m.available desc, g.manga_id desc) as position
  from public.manga_source_mappings m join pairs g on g.manga_id = m.manga_id
)
update public.manga_source_mappings m set manga_id = ranked.keep_id
from ranked where m.id = ranked.id and ranked.position = 1 and ranked.manga_id <> ranked.keep_id;

-- Les redirections déjà créées suivent la nouvelle fiche, puis les nouvelles s'ajoutent.
update public.manga_redirects r set manga_id = p.keep_id
from pairs p where p.manga_id = r.manga_id and p.manga_id <> p.keep_id;
insert into public.manga_redirects (old_id, manga_id)
select manga_id, keep_id from pairs where manga_id <> keep_id;

delete from public.mangas m using pairs g where m.id = g.manga_id and g.manga_id <> g.keep_id;

-- La fiche gardée récupère la date d'arrivée et les informations des anciennes.
update public.mangas m
set created_at = old.created_at,
    views = old.views,
    author = coalesce(m.author, old.author),
    description = coalesce(m.description, old.description),
    rating = coalesce(m.rating, old.rating),
    aliases = m.aliases || array(
      select distinct s.title from pairs p join sauvegarde_doublons_2.mangas s on s.id = p.manga_id
      where p.keep_id = m.id and p.manga_id <> p.keep_id
        and public.normalize_manga_title(s.title) <> m.normalized_title and s.title <> all (m.aliases)
    ),
    content_rating = coalesce(m.content_rating, old.content_rating)
from (
  select g.keep_id, min(s.created_at) as created_at, max(s.views) as views, max(s.rating) as rating, max(s.author) as author,
    max(s.description) as description, max(s.content_rating) as content_rating
  from pairs g join sauvegarde_doublons_2.mangas s on s.id = g.manga_id
  group by g.keep_id
) old
where m.id = old.keep_id;

-- Contrôle final : au moindre écart, tout est annulé.
do $$
declare
  spec record;
  before_count bigint;
  after_count bigint;
begin
  if (select count(*) from public.manga_redirects) <> (select count(*) + 6 from sauvegarde_doublons_2.manga_redirects) then
    raise exception 'Redirections manquantes : tout est annulé.';
  end if;
  for spec in select * from (values
    ('user_favorites', 'manga_id', 't.user_id'),
    ('user_follows', 'canonical_manga_id', 't.user_id'),
    ('user_followed_chapter_state', 'manga_id', 't.user_id, t.canonical_chapter_key'),
    ('user_notifications', 'canonical_manga_id', 't.user_id, t.canonical_chapter_key, t.type'),
    ('user_list_items', 'canonical_manga_id', 't.list_id'),
    ('user_reading_history', 'canonical_manga_id', 't.id'),
    ('user_canonical_reading_progress', 'canonical_manga_id', 't.user_id, t.canonical_key'),
    ('friend_reviews', 'canonical_manga_id', 't.user_id')
  ) as s(tab, col, owner) loop
    if to_regclass('public.' || spec.tab) is null then continue; end if;
    execute format('select count(*) from (select distinct coalesce(g.keep_id, t.%2$I), %3$s from sauvegarde_doublons_2.%1$I t left join pairs g on g.manga_id = t.%2$I) x',
      spec.tab, spec.col, spec.owner) into before_count;
    execute format('select count(*) from public.%I', spec.tab) into after_count;
    if before_count <> after_count then
      raise exception '% : % lignes au lieu de %. Tout est annulé.', spec.tab, after_count, before_count;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

refresh materialized view public.manga_trending_scores;

-- Résultat attendu : 6 doublons fusionnés, 0 restant.
select 6 as doublons_fusionnes, count(*) as doublons_restants from (
  select 1 from public.mangas group by public.manga_title_key(title) having count(*) > 1
) restants;
