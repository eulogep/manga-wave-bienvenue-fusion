begin;
delete from public.manga_source_mappings where metadata->>'batch' = 'suwayomi-1';
update public.manga_source_mappings set priority = 0, metadata = metadata - 'priorityBatch'
where metadata->>'priorityBatch' = 'suwayomi-1';
commit;
