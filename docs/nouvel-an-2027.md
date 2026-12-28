# Nouvel An 2027 : « La dernière case »

Du 28 décembre 2026 au 7 janvier 2027 inclus. Page complète : `/2027`.

## Ce que voit le lecteur

**Avant minuit, « La dernière case ».** Le compteur est une planche de manga. Jours, heures, minutes et secondes ont
chacun leur case, et le dessin de la case s'encre pendant que l'unité s'écoule : une vague par minute, un mouton par
heure, une cloche par jour. Quand une unité est épuisée, sa case disparaît et les autres prennent la place. Il reste
quatre cases, puis trois le 31 à 0 h, deux à 23 h. À 23 h 58 min 12 s il n'en reste qu'une, qui compte 108 coups de cloche.

**À minuit**, la page se tourne dans le sens d'un manga et le premier matin s'encre devant le lecteur.

![Le passage de minuit, de la cloche au premier matin](media/nouvel-an-2027/minuit.jpg)

**Après minuit, « La première case ».** Un crayonné attend, et c'est le lecteur qui l'encre : plume, pinceau, brosse, six
papiers, un mot pour l'année. Le crayon bleu ne s'imprime pas, l'image téléchargée ne garde que l'encre. Le bouton
« Encrer à ma place » permet d'obtenir une image sans dessiner, au clavier par exemple.

| Où | Quoi |
| --- | --- |
| Toutes les pages sauf le Reader | Bandeau de papier sous l'en-tête (`Obi`), à ranger d'un clic ; il revient une fois, à l'ouverture de 2027 |
| Accueil | La planche sur une ligne (`Season`, `SeasonStrip`) |
| `/2027` | La planche en grand, l'agenda, la cloche, puis l'atelier de dessin |

Le site n'affiche aucune statistique de lecture dans cette expérience : rien n'est inventé, rien n'est envoyé. Le dessin reste
dans le navigateur (`mw-premiere-case-2027`).

## Règles du compteur

- Cible : **2027-01-01T00:00:00+01:00**, soit `2026-12-31T23:00:00Z`, pour tout le monde. Hors de Paris, la page donne l'heure locale.
- Le temps restant est recalculé depuis l'horloge à chaque pas, jamais décrémenté. Un onglet endormi se réveille à la bonne seconde.
- Il n'est jamais négatif. Arriver après minuit montre 2027 directement, sans rejouer la transition ; « Revoir minuit » la rejoue.
- L'horloge de l'appareil est comparée à notre serveur (en-tête `Date` de `/robots.txt`) et corrigée au-delà de 5 s d'écart.
- Un lecteur d'écran entend le temps restant à la minute, jamais chaque seconde.
- « Réduire les animations » : dessins terminés, compteur exact, page changée sans mouvement.

## Dates, aperçu, retrait

| Besoin | Geste |
| --- | --- |
| Changer les dates | `NEW_YEAR` dans [src/domain/newYear.ts](../src/domain/newYear.ts) |
| Voir une autre date | `/2027?apercu=2026-12-31T23:59:30` (heure de Paris). Une étiquette « Aperçu » le signale. Seulement pour soi |
| Désactiver pour soi | Bouton « Ambiance » du pied de page |
| Fin de saison | Automatique le 8 janvier à 0 h. Rien ne se rallume ensuite ; `/2027` reste ouverte pour les liens partagés |
| Annuler en urgence | Vercel → Deployments → déploiement précédent → *Instant Rollback* |
| Retirer du code | `git revert` du commit : aucune migration, aucune dépendance, aucune variable d'environnement |

Pour réutiliser l'an prochain : nouvelles dates, `SCENES` et `dawnScene` dans
[src/lib/plateScenes.ts](../src/lib/plateScenes.ts), et les clés de stockage `…-2027`.

### Ce qui reste, ce qui part

| Garder | Pourquoi |
| --- | --- |
| Moteur d'encrage (`inkSheet`) et découpage en cases (`panelLayout`) | Rien n'y parle du Nouvel An ; utiles pour un chargement, une fin de série, un partage |
| Horloge de saison et `?apercu=` | Toute prochaine saison en a besoin |
| Atelier de dessin | À garder si des lecteurs s'en servent ; sinon le retirer avec la saison |

À supprimer après le 8 janvier : `Obi`, `SeasonStrip`, `Season`, `bellSound`.

## Concepts comparés

![Les quatre pistes](media/nouvel-an-2027/concepts.jpg)

| Piste | Force | Pourquoi (pas) |
| --- | --- | --- |
| **A. La dernière case** | Le compteur parle de manga avant de parler du Nouvel An ; il change de forme tout seul jusqu'à minuit | **Retenue** |
| B. Le rouleau | Une longue bande d'encre à dérouler, spectaculaire | Impose un défilement et raccourcit sous les yeux : de la pression |
| C. Cent huit coups | Tout le monde frappe la cloche ensemble | Demande un serveur en temps réel, à trois jours de l'échéance. Ses 108 coups sont repris dans A |
| D. Compter les moutons | Drôle, 2027 est l'année du mouton | Motif partout au Japon cet hiver. Le mouton reste un personnage de A |

La piste A est plus chère à dessiner et moins immédiate qu'un grand compteur : il faut quelques secondes pour comprendre que
les cases s'encrent. D'où les chiffres, toujours lisibles sans le dessin.

## Décisions

1. **Pas de feu d'artifice.** C'est le décor de presque tous les compteurs du genre.
2. **Pas d'image générée par IA.** Réaction hostile dans le milieu du manga en décembre 2026 (voir
   [recherche](creation/recherche.md)). On ne dit pas non plus « fait main » : le dessin est produit par du code.
3. **Aucune dépendance ajoutée.** Le trait de plume tient en une vingtaine de lignes ; la plus petite bibliothèque utile pèse davantage.
4. **Soleil sans rayons**, par égard pour les lecteurs de manhwa.
5. **Pas de verrou d'écran** : la page ne garde pas l'appareil allumé.
