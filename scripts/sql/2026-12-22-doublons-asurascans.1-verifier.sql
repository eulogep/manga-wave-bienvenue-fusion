-- ÉTAPE 1 : lecture seule. Montre ce que la fusion ferait, sans rien changer.
begin;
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

select 'séries AsuraScans' as info, count(distinct keep_id) as nombre from asura_groups
union all select 'fiches en double à fusionner', count(*) from asura_groups where manga_id <> keep_id
union all select 'favoris à déplacer', count(*) from public.user_favorites u join asura_groups g on g.manga_id = u.manga_id where g.manga_id <> g.keep_id
union all select 'suivis à déplacer', count(*) from public.user_follows u join asura_groups g on g.manga_id = u.canonical_manga_id where g.manga_id <> g.keep_id
union all select 'éléments de listes à déplacer', count(*) from public.user_list_items u join asura_groups g on g.manga_id = u.canonical_manga_id where g.manga_id <> g.keep_id;
rollback;
