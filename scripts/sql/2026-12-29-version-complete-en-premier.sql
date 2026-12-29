-- 16 series whose French version is partial: the most complete version opens first.
-- Needs supabase/migrations/20261229170000_source_priority.sql. Can be run twice.
update public.manga_source_mappings mapping
set priority = 100
from (values
  (27084, 'mangaread'), -- Bukgeom Jeongi
  (27037, 'mangaread'), -- Dungeon Majesty
  (27213, 'mangaread'), -- My Daughter Is the Final Boss
  (27043, 'mangaread'), -- Yozakura-san Chi no Daisakusen
  (27070, 'mangaread'), -- White Blood
  (27114, 'mangaread'), -- Na neun Doel Nomida
  (27140, 'mangapill'), -- Witch Watch
  (27159, 'mangaread'), -- Return Survival
  (27195, 'mangaread'), -- Again My Life
  (27201, 'mangaread'), -- Moto Shogun no Undead Knight
  (27044, 'mangapill'), -- Isekai Omotenashi Gohan
  (27168, 'mangakatana'), -- Saguri-chan Tankentai
  (27233, 'mangaread'), -- Sseuregijang Song Hwangnyeonim
  (27248, 'mangaread'), -- Dogul Wang
  (27263, 'mangaread'), -- Maybe Meant to Be
  (27758, 'mangapill')  -- Sousei no Onmyouji
) as chosen (manga_id, source_id)
where mapping.manga_id = chosen.manga_id and mapping.source_id = chosen.source_id
returning mapping.manga_id, mapping.source_id;
