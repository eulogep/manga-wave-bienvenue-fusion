-- Retire tout le lot nouvelles-1. Regarder d'abord si des lecteurs suivent ou lisent ces fiches (favoris, progression).
begin;
delete from public.mangas where id in (select manga_id from public.manga_source_mappings where metadata->>'batch' = 'nouvelles-1' and metadata->>'created' = 'true');
delete from public.manga_source_mappings where metadata->>'batch' = 'nouvelles-1';
commit;
