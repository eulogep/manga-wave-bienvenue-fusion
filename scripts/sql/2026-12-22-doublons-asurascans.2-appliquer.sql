-- ÉTAPE 2 : corrige la synchronisation, puis fusionne les fiches AsuraScans en double.
-- Tout ou rien : à la moindre erreur, rien n'est modifié.
-- La fiche la plus récente de chaque série est gardée. Favoris, suivis, listes et lectures la rejoignent.
-- Une copie complète des lignes d'origine est gardée dans le schéma « sauvegarde_doublons ».
begin;

do $$
declare unknown_table text;
begin
  if to_regnamespace('sauvegarde_doublons') is not null then
    raise exception 'Ce script a déjà été exécuté : rien n''a changé.';
  end if;
  if to_regprocedure('public.classify_content_rating_from_genres(text[])') is null
     or to_regprocedure('public.normalize_manga_title(text)') is null then
    raise exception 'Une migration précédente manque : rien n''a changé.';
  end if;
  -- Une table inconnue liée au catalogue perdrait des lignes : on s'arrête.
  select conrelid::regclass::text into unknown_table
  from pg_constraint
  where contype = 'f' and confrelid = 'public.mangas'::regclass
    and conrelid::regclass::text !~ '^(public\.)?(chapters|user_favorites|manga_source_mappings|user_follows|user_canonical_reading_progress|user_list_items|user_reading_history|user_notifications|manga_redirects)$'
  limit 1;
  if unknown_table is not null then
    raise exception 'Table non prévue liée au catalogue : %. Rien n''a changé.', unknown_table;
  end if;
end $$;

-- La synchronisation (toutes les 15 minutes) attend la fin de la fusion.
lock table public.mangas, public.manga_source_mappings in share row exclusive mode;

-- ═══ supabase/migrations/20261222120000_stable_source_identity.sql
-- AsuraScans ends every address with a code shared by all its series and replaced each week
-- (nano-machine-6e0e08db). Each new code made the sync create the whole list again.

create or replace function public.stable_source_manga_id(requested_source_id text, source_manga_id text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when requested_source_id = 'asurascans' then regexp_replace(source_manga_id, '-[0-9a-f]{8}$', '')
    else source_manga_id
  end;
$$;
revoke all on function public.stable_source_manga_id(text, text) from public, anon, authenticated;
grant execute on function public.stable_source_manga_id(text, text) to service_role;

-- Same function as 20260913160000, with the stable identity, covers that follow their source,
-- and titles compared like the catalogue stores them (without accents), which that version had lost.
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
        manga.normalized_title = normalized
        or normalized = any (
           select public.normalize_manga_title(alias)
           from unnest(manga.aliases) alias
        )
      )
      and not exists (
        select 1
        from public.manga_source_mappings existing_mapping
        where existing_mapping.manga_id = manga.id
          and existing_mapping.source_id = requested_source_id
      )
      order by manga.id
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

-- Old links keep working after duplicates are merged.
create table if not exists public.manga_redirects (
  old_id bigint primary key,
  manga_id bigint not null references public.mangas(id) on delete cascade
);
create index if not exists manga_redirects_manga_idx on public.manga_redirects (manga_id);
alter table public.manga_redirects enable row level security;
revoke all on public.manga_redirects from anon, authenticated;
grant select on public.manga_redirects to anon, authenticated;
grant all on public.manga_redirects to service_role;
drop policy if exists "Redirects are public" on public.manga_redirects;
create policy "Redirects are public" on public.manga_redirects for select to anon, authenticated using (true);

-- ═══ Fusion
create temp table asura_groups on commit drop as
with links as (
  select mapping.id as mapping_id, mapping.manga_id, mapping.last_synced_at,
    regexp_replace(mapping.source_manga_id, '-[0-9a-f]{8}$', '') as slug,
    mapping.normalized_source_title as title
  from public.manga_source_mappings mapping
  where mapping.source_id = 'asurascans'
), named as (
  -- Une même série peut avoir changé d'adresse : le titre les réunit.
  select links.*, first_value(title) over (partition by slug order by last_synced_at desc nulls last, manga_id desc) as series
  from links
)
select mapping_id, manga_id,
  first_value(manga_id) over latest as keep_id,
  first_value(slug) over latest as slug
from named
window latest as (partition by series order by last_synced_at desc nulls last, manga_id desc);

do $$
begin
  if exists (select 1 from public.chapters c join asura_groups g on g.manga_id = c.manga_id where g.manga_id <> g.keep_id) then
    raise exception 'Des chapitres locaux sont liés aux doublons : cas non prévu, rien n''a changé.';
  end if;
end $$;

-- Sauvegarde
create schema sauvegarde_doublons;
revoke all on schema sauvegarde_doublons from public;
do $$
declare t text;
begin
  create table sauvegarde_doublons.groupes as select * from asura_groups;
  create table sauvegarde_doublons.mangas as
    select m.* from public.mangas m where m.id in (select manga_id from asura_groups);
  create table sauvegarde_doublons.manga_source_mappings as
    select m.* from public.manga_source_mappings m where m.manga_id in (select manga_id from asura_groups);
  foreach t in array array['user_favorites', 'user_follows', 'user_followed_chapter_state', 'user_notifications',
    'user_list_items', 'user_reading_history', 'user_canonical_reading_progress',
    'friend_reviews', 'friend_recommendations', 'reading_clubs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create table sauvegarde_doublons.%I as select * from public.%I', t, t);
    end if;
  end loop;
end $$;

-- Les suivis d'abord : les chapitres suivis en dépendent.
insert into public.user_follows (user_id, canonical_manga_id, created_at)
select f.user_id, g.keep_id, min(f.created_at)
from public.user_follows f
join asura_groups g on g.manga_id = f.canonical_manga_id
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
        from public.%1$I t join asura_groups g on g.manga_id = t.%2$I
      )
      update public.%1$I t set %2$I = ranked.keep_id
      from ranked
      where t.ctid = ranked.line and ranked.position = 1 and ranked.manga_id <> ranked.keep_id
    $q$, spec.tab, spec.col, spec.owner);
  end loop;
end $$;

update public.user_reading_history h set canonical_manga_id = g.keep_id
from asura_groups g where g.manga_id = h.canonical_manga_id and g.manga_id <> g.keep_id;
update public.user_canonical_reading_progress p set canonical_manga_id = g.keep_id
from asura_groups g where g.manga_id = p.canonical_manga_id and g.manga_id <> g.keep_id;
do $$
begin
  if to_regclass('public.friend_recommendations') is not null then
    update public.friend_recommendations r set canonical_manga_id = g.keep_id
    from asura_groups g where g.manga_id = r.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
  if to_regclass('public.reading_clubs') is not null then
    update public.reading_clubs c set canonical_manga_id = g.keep_id
    from asura_groups g where g.manga_id = c.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
  -- Un avis en trop (même personne, même série) n'a pas de lien direct au catalogue : on le retire ici.
  if to_regclass('public.friend_reviews') is not null then
    delete from public.friend_reviews r using asura_groups g
    where g.manga_id = r.canonical_manga_id and g.manga_id <> g.keep_id;
  end if;
end $$;

-- Les adresses de lecture enregistrées perdent le code de la semaine.
update public.user_canonical_reading_progress
set last_provider_manga_id = regexp_replace(last_provider_manga_id, '-[0-9a-f]{8}$', ''),
    last_provider_chapter_id = regexp_replace(last_provider_chapter_id, '^(/comics/[^/]+)-[0-9a-f]{8}/', '\1/')
where last_provider = 'asurascans';
update public.user_reading_history
set provider_manga_id = regexp_replace(provider_manga_id, '-[0-9a-f]{8}$', ''),
    provider_chapter_id = regexp_replace(provider_chapter_id, '^(/comics/[^/]+)-[0-9a-f]{8}/', '\1/')
where provider = 'asurascans';
update public.user_followed_chapter_state
set provider_manga_id = regexp_replace(provider_manga_id, '-[0-9a-f]{8}$', ''),
    provider_chapter_id = regexp_replace(provider_chapter_id, '^(/comics/[^/]+)-[0-9a-f]{8}/', '\1/')
where provider = 'asurascans';

-- Les liens vers d'autres sources (Comick…) rejoignent la fiche gardée si elle ne les a pas.
with ranked as (
  select m.id, g.keep_id, g.manga_id,
    row_number() over (partition by g.keep_id, m.source_id order by (g.manga_id = g.keep_id) desc, m.available desc, g.manga_id desc) as position
  from public.manga_source_mappings m join asura_groups g on g.manga_id = m.manga_id
  where m.source_id <> 'asurascans'
)
update public.manga_source_mappings m set manga_id = ranked.keep_id
from ranked where m.id = ranked.id and ranked.position = 1 and ranked.manga_id <> ranked.keep_id;

insert into public.manga_redirects (old_id, manga_id)
select manga_id, keep_id from asura_groups where manga_id <> keep_id;

delete from public.mangas m using asura_groups g where m.id = g.manga_id and g.manga_id <> g.keep_id;

-- La fiche gardée récupère la date d'arrivée et les informations des anciennes.
update public.mangas m
set created_at = old.created_at,
    views = old.views,
    author = coalesce(m.author, old.author),
    description = coalesce(m.description, old.description),
    content_rating = coalesce(m.content_rating, old.content_rating)
from (
  select g.keep_id, min(s.created_at) as created_at, max(s.views) as views, max(s.author) as author,
    max(s.description) as description, max(s.content_rating) as content_rating
  from asura_groups g join sauvegarde_doublons.mangas s on s.id = g.manga_id
  group by g.keep_id
) old
where m.id = old.keep_id;

update public.manga_source_mappings m
set source_manga_id = g.slug, source_url = 'https://asurascans.com/comics/' || g.slug
from asura_groups g
where m.id = g.mapping_id and g.manga_id = g.keep_id;

-- Contrôle final : au moindre écart, tout est annulé.
do $$
declare
  spec record;
  before_count bigint;
  after_count bigint;
begin
  if (select count(*) from public.manga_source_mappings where source_id = 'asurascans')
     <> (select count(distinct keep_id) from asura_groups) then
    raise exception 'Nombre de séries inattendu : tout est annulé.';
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
    execute format('select count(*) from (select distinct coalesce(g.keep_id, t.%2$I), %3$s from sauvegarde_doublons.%1$I t left join asura_groups g on g.manga_id = t.%2$I) x',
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

select count(*) as series_asurascans,
  (select count(*) from public.manga_redirects) as doublons_fusionnes
from public.manga_source_mappings where source_id = 'asurascans';
