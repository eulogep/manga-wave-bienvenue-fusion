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
