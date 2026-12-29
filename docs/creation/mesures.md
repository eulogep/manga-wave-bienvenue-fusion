# Mesures

Relevé le 28 décembre 2026, version de production servie en local, avant (`main`) et après.

## Poids

| Fichier (gzip) | Avant | Après |
| --- | --- | --- |
| Script commun `index` | 65,4 ko | 67,5 ko |
| Planche (`Plate`, `SeasonStrip`) | | 9,6 ko, chargés à l'approche du bandeau ou sur `/2027` |
| Page `/2027` et atelier | | 6,5 ko, chargés sur cette page |

Aucune dépendance, image ou police ajoutée au site.

## Accueil, Lighthouse mobile

Cinq passages de chaque version, alternés. Valeurs triées, médiane en gras.

| | Avant | Après |
| --- | --- | --- |
| Score | 46, 46, **47**, 48, 57 | 46, 47, **55**, 55, 55 |
| LCP (s) | 6,2, 16,1, **16,1**, 17,5, 17,5 | 12, 15,4, **16,1**, 16,3, 17,8 |
| TBT (ms) | 432, 671, **724**, 767, 1 050 | 404, 426, **437**, 762, 830 |
| CLS | **0,064** | **0,044** |
| Transfert (ko) | **2 305** | **2 307** |

Ces écarts sont dans le bruit : on conclut « pas de dégradation visible », pas « plus rapide ». La lenteur de l'accueil sur mobile
existait avant ; l'élément le plus long à s'afficher est la couverture de « À l'affiche ».

Une première version dessinait le bandeau hors écran pendant le chargement. Elle a été corrigée : rien ne se charge avant d'approcher.

## Dessin

Chrome avec carte graphique, 6 s par page, part d'un cœur de processeur.

| Page | Fil principal | dont script | Processus graphique |
| --- | --- | --- | --- |
| `/2027`, planche, 1440 × 900 ×2 | 6,0 % | 1,0 % | 16,5 % |
| `/2027`, téléphone, processeur ralenti 4× | 9,3 % | 1,9 % | 6,8 % |
| `/2027`, les 108 coups | 6,9 % | 1,0 % | 15,8 % |
| Repère : Kiosque | 11,6 % | 6,0 % | 23,2 % |
| Repère : accueil avec la planche | 20,7 % | 14,7 % | 20,7 % |

Mémoire après ramassage : 5,3 à 5,6 Mo en 36 s sur la planche, nombre de nœuds et d'écouteurs constant. Huit allers-retours
entre `/2027` et le Kiosque : 7,2 à 7,6 Mo, nœuds et écouteurs constants.

## Vérifié

`tests/e2e/new-year.spec.ts`, 11 scénarios, dans **Chrome, WebKit et Firefox** : passage de minuit, réveil d'un appareil en veille, fuseaux
de New York et Tokyo, arrivée tardive, « Revoir minuit », ouverture et fermeture de saison, bandeau rangé, ambiance coupée, Reader intact,
appareil mal réglé, deux onglets, animations réduites, dessin, annulation, rechargement, téléchargement.

Accessibilité (axe, WCAG 2.1 A et AA) : `/2027` avant et après minuit, ordinateur et téléphone, dans `tests/e2e/a11y-routes.spec.ts`.

Suite complète, Chrome. Échecs identiques sur `main` : trois tests attendent des sources externes qui ne répondent pas
(MangaPill, Sushi-Scan, AsuraScans) ; `featured-carousel` est instable dans les deux versions. Non comparés à `main`, car ils touchent la vraie base : les tests T-3013 à T-3019 et P2 échouent
sur la source de test (502), une donnée absente ou un libellé devenu ambigu (« Mot de passe »), des points que cette branche ne modifie pas.
Attention : ils lisent `.env` et créent des comptes temporaires dans la vraie base, qu'ils suppriment ensuite.

## Non vérifié

- Aucun appareil physique : téléphones simulés, WebKit et non Safari, veille simulée par un saut d'horloge.
- Aucun lecteur d'écran réel ; seuls les textes et les rôles ont été contrôlés.
- Le son a été contrôlé par le code, pas écouté.
