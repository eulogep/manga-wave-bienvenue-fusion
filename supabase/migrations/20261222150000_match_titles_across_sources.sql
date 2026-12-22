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
