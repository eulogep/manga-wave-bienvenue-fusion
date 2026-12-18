-- Relie les œuvres dont la source a disparu (OriginManga, ancien sushiscan.fr).
-- Préparé le 2026-12-18. Aucune ligne supprimée. Annulation : fichier .rollback.sql
-- Tout ou rien : le moindre écart avec l'état relevé annule l'ensemble.
begin;
do $$
declare touched integer;
begin
  -- 1. 22 nouveaux liens
  insert into public.manga_source_mappings
    (manga_id, source_id, source_manga_id, source_url, source_title, normalized_source_title, match_confidence, language, available, metadata)
  select link.manga_id, link.source_id, link.slug, link.url, link.title, manga.normalized_title, 0.95, 'fr', true,
    jsonb_build_object('relinked', '2026-12-18')
  from (values
  (102, 'mangasorigines', 'my-disciples-are-all-big-villains', 'https://mangaskai.com/manga/my-disciples-are-all-big-villains/', 'My Disciples Are All Big Villains'),
  (105, 'mangasorigines', 'rise-from-the-rubble', 'https://mangaskai.com/manga/rise-from-the-rubble/', 'Rise From the Rubble'),
  (107, 'mangasorigines', 'mikadono-sanshimai-wa-angai-choroi', 'https://mangaskai.com/manga/mikadono-sanshimai-wa-angai-choroi/', 'Mikadono Sanshimai wa Angai, Choroi.'),
  (215, 'mangasorigines', 'all-hail-the-sect-leader', 'https://mangaskai.com/manga/all-hail-the-sect-leader/', 'All Hail the Sect Leader'),
  (216, 'mangasorigines', 'blue-box', 'https://mangaskai.com/manga/blue-box/', 'Blue Box'),
  (217, 'mangasorigines', '821-skeleton-soldier-couldnt-protect-the-dungeon', 'https://mangaskai.com/manga/821-skeleton-soldier-couldnt-protect-the-dungeon/', 'Skeleton Soldier Couldn’t Protect the Dungeon'),
  (251, 'mangasorigines', 'ill-be-the-matriarch-in-this-life', 'https://mangaskai.com/manga/ill-be-the-matriarch-in-this-life/', 'I’ll Be the Matriarch in This Life'),
  (254, 'mangasorigines', 'infinite-evolution-starting-from-zero', 'https://mangaskai.com/manga/infinite-evolution-starting-from-zero/', 'Infinite Evolution Starting From Zero'),
  (255, 'mangasorigines', 'lookism', 'https://mangaskai.com/manga/lookism/', 'Lookism'),
  (257, 'mangasorigines', 'immortals-way-of-life', 'https://mangaskai.com/manga/immortals-way-of-life/', 'Immortal''s Way of Life'),
  (260, 'mangasorigines', 'drawing-romance', 'https://mangaskai.com/manga/drawing-romance/', 'Drawing Romance'),
  (264, 'mangasorigines', 'the-scholars-reincarnation', 'https://mangaskai.com/manga/the-scholars-reincarnation/', 'The Scholar’s Reincarnation'),
  (267, 'mangasorigines', 'mount-hua-sects-genius-phantom-swordsman', 'https://mangaskai.com/manga/mount-hua-sects-genius-phantom-swordsman/', 'Mount Hua Sect’s Genius Phantom Swordsman'),
  (272, 'mangasorigines', 'the-tutorial-is-too-hard', 'https://mangaskai.com/manga/the-tutorial-is-too-hard/', 'The Tutorial is too Hard'),
  (274, 'mangasorigines', 'evolution-begins-with-a-big-tree', 'https://mangaskai.com/manga/evolution-begins-with-a-big-tree/', 'Evolution Begins With A Big Tree'),
  (278, 'mangasorigines', 'super-gene', 'https://mangaskai.com/manga/super-gene/', 'Super Gene'),
  (286, 'mangasorigines', 'king-of-apocalypse', 'https://mangaskai.com/manga/king-of-apocalypse/', 'King Of Apocalypse'),
  (296, 'mangasorigines', 'to-hell-with-being-heir-im-going-to-heal', 'https://mangaskai.com/manga/to-hell-with-being-heir-im-going-to-heal/', 'To Hell with Being Heir, I’m going to Heal'),
  (303, 'mangasorigines', 'the-ghostly-doctor', 'https://mangaskai.com/manga/the-ghostly-doctor/', 'The Ghostly Doctor'),
  (341, 'mangasorigines', 'i-was-reincarnated-as-the-7th-prince-so-i-will-perfect-my-magic-as-i-please', 'https://mangaskai.com/manga/i-was-reincarnated-as-the-7th-prince-so-i-will-perfect-my-magic-as-i-please/', 'I was reincarnated as the 7th Prince so I will perfect my magic as I please'),
  (362, 'mangasorigines', 'the-ruined-world-was-mistaken-for-a-game', 'https://mangaskai.com/manga/the-ruined-world-was-mistaken-for-a-game/', 'The Ruined World Was Mistaken for a Game'),
  (366, 'mangasorigines', 'kagurabachi', 'https://mangaskai.com/manga/kagurabachi/', 'Kagurabachi')
  ) as link(manga_id, source_id, slug, url, title)
  join public.mangas manga on manga.id = link.manga_id;
  get diagnostics touched = row_count;
  if touched <> 22 then raise exception 'Liens créés : % au lieu de 22', touched; end if;

  -- 2. 1 fiche Sushi-Scan qui a changé d'adresse
  update public.manga_source_mappings mapping
  set source_manga_id = link.new_slug, source_url = link.url, source_title = link.title, language = 'fr'
  from (values
  (148076, 'tears-on-a-withered-flower', 'pleure-pour-cette-fleur', 'https://sushiscan.net/catalogue/pleure-pour-cette-fleur/', 'Pleure pour cette fleur')
  ) as link(id, old_slug, new_slug, url, title)
  where mapping.id = link.id and mapping.source_manga_id = link.old_slug;
  get diagnostics touched = row_count;
  if touched <> 1 then raise exception 'Fiches déplacées : % au lieu de 1', touched; end if;

  -- 3. 6 fiches Sushi-Scan toujours valides : nouveau domaine
  update public.manga_source_mappings
  set source_url = 'https://sushiscan.net/catalogue/' || source_manga_id || '/'
  where source_id = 'sushiscan' and id in (148062, 148075, 148077, 148079, 148597, 149733);
  get diagnostics touched = row_count;
  if touched <> 6 then raise exception 'Domaines mis à jour : % au lieu de 6', touched; end if;

  -- 4. 114 liens morts marqués indisponibles (conservés)
  update public.manga_source_mappings
  set available = false
  where source_id in ('originmanga', 'sushiscan') and available and id in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 6937, 16131, 16278, 17447, 17448, 17449, 17450, 18342, 18614, 18926, 28677, 29577, 31072, 31222, 31381, 32566, 35726, 37380, 40397, 40398, 40399, 40400, 40401, 40402, 40403, 40404, 40405, 40406, 46871, 48807, 57947, 62918, 70663, 75760, 75761, 75762, 75763, 75764, 78116, 78117, 78118, 78119, 78120, 78121, 78122, 78123, 78124, 78125, 83540, 83687, 83688, 83689, 83690, 83691, 83692, 83693, 83694, 83695, 83696, 94077, 95587, 97545, 105936, 118112, 118493, 148052, 148054, 148056, 148058, 148060, 148063, 148064, 148065, 148066, 148067, 148068, 148069, 148070, 148071, 148072, 148073, 148074, 148078, 148080, 148590, 148592, 148593, 148594, 148595, 149143, 149145, 149147, 149735, 150308);
  get diagnostics touched = row_count;
  if touched <> 114 then raise exception 'Liens désactivés : % au lieu de 114', touched; end if;
end $$;
commit;
