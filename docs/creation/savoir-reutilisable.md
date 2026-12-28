# Savoir réutilisable

## Ce qui a servi

- **Demander à quoi ressemble l'attente dans cet univers**, avant de choisir un style. Le compteur est devenu une planche parce qu'un manga est fait de cases.
- **Faire porter le temps par la forme** : la page change seule quatre fois avant minuit, sans décor ajouté.
- **Laisser une place au lecteur.** La nuit se regarde, le matin se dessine.
- **Critiquer sur captures**, à chaque étape. Quatre défauts vus ainsi : chiffres trop gros, aplats en « barre de chargement », contour du mouton, maisons-champignons sur l'accueil.

## Pièges rencontrés

| Piège | Parade |
| --- | --- |
| Décrémenter un compteur | Relire l'horloge à chaque pas |
| Un navigateur de test sans carte graphique dessine en logiciel et sature | Mesurer le coût dans un vrai Chrome avant d'optimiser |
| La correction d'horloge annule l'heure simulée par les tests | Couper `/robots.txt` et le service worker dans ces tests |
| Un bloc sous une zone qui grandit au chargement passe un instant à l'écran | Charger après 700 ms de présence |
| Une seule mesure Lighthouse | Alterner avant et après, cinq fois, l'une après l'autre |
| Des traits d'encre sur un noir disparaissent | Un filet de gouache blanche autour |

## Un module « Creative Intelligence » dans Forge ?

**Recommandation : pas de nouveau moteur maintenant.** Forge conserve déjà savoirs, décisions et composants ; il manque surtout la matière.
Cette première saison en fournit. Le plus petit ajout utile :

1. Une fiche par projet créatif : intention, pistes rejetées et raison, mesures, ce qui reste.
2. Le registre et la règle de choix de [outils.md](outils.md), partagés entre projets.
3. Une étape de critique sur captures dans la boucle REA (observation, hypothèse, expérience, mesure, comparaison, validation).

Générique : `inkSheet`, `panelLayout`, l'horloge de saison et `?apercu=`. Propre à Manga Wave : scènes, papiers, textes.
À reconsidérer quand un deuxième projet aura besoin des mêmes pièces.
