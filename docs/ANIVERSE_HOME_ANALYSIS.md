# Analyse de la page d'accueil d'Aniverse (aniverse.fr/home)

Date : 17 décembre 2026. Demande : utiliser REA (github.com/morluto/rea, licence MIT,
« Reverse Engineer Anything ») sur aniverse.fr/home pour enrichir Manga Wave.

## Méthode

REA est un outil d'analyse qui s'installe dans un agent (`npx rea-agents setup`) et qui,
pour un site web, observe la structure de la page, ses scripts et ses requêtes dans un
navigateur Chrome. Le conteneur de travail ne pouvait pas joindre aniverse.fr, donc
l'observation a été faite avec la même approche (structure accessible, titres de
sections, scripts chargés) dans un navigateur réel. Seule la partie publique de la page
a été lue : ni compte, ni API privée, ni contenu ou visuel d'Aniverse n'a été copié.

## Ce que montre la page

- Pile : Next.js (scripts `/_next/static/chunks/*`, bundler Turbopack).
- En-tête : Anime, Manga, Ma liste, Calendrier, Communauté ; recherche avec raccourci
  clavier, recherche avancée, quêtes, notifications, menu profil.
- Carrousel « spotlight » : fond, logo, note, nombre d'épisodes, genres, synopsis,
  boutons Regarder / Plus d'infos / Ajouter à ma liste.
- Rails : Tendances, Mis à jour récemment, Cette saison, Populaires, À venir.
- Genres : carrousel de cartes avec une phrase de description par genre.
- Calendrier : onglets par jour (« Aujourd'hui jeudi 17 décembre ») listant les sorties.
- Pied de page : applications (mobile, bureau, extension), guide, FAQ, DMCA.

## Comparaison avec Manga Wave

| Aniverse | Manga Wave |
| --- | --- |
| Carrousel spotlight | Déjà présent (`HeroSection`, `FeaturedMangaCarousel`) |
| Tendances, Populaires, Mis à jour récemment | Déjà présents (`TrendingSection`, `RankingSection`, rails) |
| Ma liste, notifications | Déjà présents (bibliothèque, listes, `NotificationCenter`) |
| Recherche rapide au clavier | Déjà présente (`CommandSearchDialog`) |
| Genres décrits | Déjà présents (`CategoriesSection`) |
| **Calendrier des sorties par jour** | **Absent : ajouté dans cette branche** |
| Cette saison / À venir | Sans équivalent manga fiable (pas de dates de sortie futures dans le catalogue) |
| Quêtes, communauté | Hors périmètre, demandent un backend dédié |
| Anime en streaming | Hors périmètre de Manga Wave |

## Ce qui a été ajouté

`ReleaseCalendarSection` sur l'accueil (visiteurs et connectés) : sept onglets
(Aujourd'hui, Hier, puis le jour de la semaine), chacun listant les séries dont la source a
été mise à jour ce jour-là, la plus récente d'abord. La logique pure est dans
`src/domain/releaseCalendar.ts`, testée par `npm run test:release-calendar`. La section
réutilise les lignes déjà chargées par `useManga` et n'ajoute aucune requête.

## Pistes suivantes

- Une page `/calendrier` complète, basée sur les chapitres plutôt que sur
  `source_updated_at`.
- Un bouton « Ajouter à ma liste » directement dans le carrousel d'accueil.
