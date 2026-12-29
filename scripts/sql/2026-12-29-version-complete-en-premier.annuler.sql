-- Back to the ordinary ranking. The column and the function can stay: at 0 they change nothing.
update public.manga_source_mappings set priority = 0 where priority <> 0;
