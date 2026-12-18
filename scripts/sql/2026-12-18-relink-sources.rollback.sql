-- Annule relink-sources : rétablit l'état relevé le 2026-12-18.
begin;
delete from public.manga_source_mappings
where metadata->>'relinked' = '2026-12-18' and (manga_id, source_id) in (values
  (102, 'mangasorigines'),
  (105, 'mangasorigines'),
  (107, 'mangasorigines'),
  (215, 'mangasorigines'),
  (216, 'mangasorigines'),
  (217, 'mangasorigines'),
  (251, 'mangasorigines'),
  (254, 'mangasorigines'),
  (255, 'mangasorigines'),
  (257, 'mangasorigines'),
  (260, 'mangasorigines'),
  (264, 'mangasorigines'),
  (267, 'mangasorigines'),
  (272, 'mangasorigines'),
  (274, 'mangasorigines'),
  (278, 'mangasorigines'),
  (286, 'mangasorigines'),
  (296, 'mangasorigines'),
  (303, 'mangasorigines'),
  (341, 'mangasorigines'),
  (362, 'mangasorigines'),
  (366, 'mangasorigines')
);
update public.manga_source_mappings mapping
set source_manga_id = old.slug, source_url = old.url, source_title = old.title, language = old.language
from (values
  (148076, 'tears-on-a-withered-flower', 'https://sushiscan.fr/catalogue/tears-on-a-withered-flower/', 'Pleure pour cette fleur', 'und'),
  (148062, 'kingdom', 'https://sushiscan.fr/catalogue/kingdom/', 'Kingdom', 'und'),
  (148075, 'just-friends', 'https://sushiscan.fr/catalogue/just-friends/', 'Just Friends', 'und'),
  (148077, 'catastrophic-necromancer', 'https://sushiscan.fr/catalogue/catastrophic-necromancer/', 'Catastrophic Necromancer', 'und'),
  (148079, 'sakamoto-days', 'https://sushiscan.fr/catalogue/sakamoto-days/', 'Sakamoto Days', 'und'),
  (148597, 'hajimenoippo', 'https://sushiscan.fr/catalogue/hajimenoippo/', 'Hajime no Ippo', 'und'),
  (149733, 'na-honjaman-level-up', 'https://sushiscan.fr/catalogue/na-honjaman-level-up/', 'Solo Leveling', 'und')
) as old(id, slug, url, title, language)
where mapping.id = old.id;
update public.manga_source_mappings set available = true where id in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 6937, 16131, 16278, 17447, 17448, 17449, 17450, 18342, 18614, 18926, 28677, 29577, 31072, 31222, 31381, 32566, 35726, 37380, 40397, 40398, 40399, 40400, 40401, 40402, 40403, 40404, 40405, 40406, 46871, 48807, 57947, 62918, 70663, 75760, 75761, 75762, 75763, 75764, 78116, 78117, 78118, 78119, 78120, 78121, 78122, 78123, 78124, 78125, 83540, 83687, 83688, 83689, 83690, 83691, 83692, 83693, 83694, 83695, 83696, 94077, 95587, 97545, 105936, 118112, 118493, 148052, 148054, 148056, 148058, 148060, 148063, 148064, 148065, 148066, 148067, 148068, 148069, 148070, 148071, 148072, 148073, 148074, 148078, 148080, 148590, 148592, 148593, 148594, 148595, 149143, 149145, 149147, 149735, 150308);
commit;
