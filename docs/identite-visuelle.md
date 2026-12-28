# Identité visuelle : « papier pulp »

Les hebdomadaires de prépublication japonais impriment leurs histoires à l'encre
noire sur des papiers teintés. Manga Wave reprend ce principe : un fond d'encre,
une couleur d'action, et des papiers teintés.

## Couleurs (`src/index.css`)

| Token | Valeur | Usage |
| --- | --- | --- |
| `--mw-background` / `--mw-ink` | `#131216` | Fond, et texte sur toute couleur vive |
| `--mw-surface`, `--mw-elevated` | `#1d1b21`, `#29262e` | Surfaces |
| `--mw-accent-coral` | `#ff4b33` | Vermillon : actions et progression uniquement |
| `--pulp-rose`, `--pulp-jaune`, `--pulp-bleu`, `--pulp-vert`, `--pulp-violet`, `--pulp-blanc` | `#ffb7c5`, `#ffd95c`, `#a5d3f2`, `#a9dfb8`, `#c9b8ee`, `#f7f5f2` | Aplats pleins, toujours avec du texte encre |

Jamais de texte blanc sur le vermillon ou sur un papier : le contraste est insuffisant.
Le jaune est réservé à la lecture en cours (reprise, marque-page, case du jour).

## Typographie

- **Dela Gothic One** (`font-editorial`, `h1`) : titres courts. Elle est très large, donc jamais en capitales ni en texte courant.
- **Zen Kaku Gothic New** : tout le reste, en 500 minimum sur fond sombre.

## Formes

- Cases à angles francs, coupées en diagonale ; pas de dégradés ni de halos.
- Trame de points (`.screentone`) pour les ombres, lignes de concentration dans « À l'affiche ».
- Au survol, une couverture se décale et projette une ombre vermillon pleine.

## Ambiances (`src/domain/mangaMood.ts`)

Le genre d'une œuvre décide de son papier, de son décor animé et de son onomatopée.
Les katakana parlent aux lecteurs de manga, leur légende parle à tout le monde.

| Ambiance | Onomatopée | Décor | Genres |
| --- | --- | --- | --- |
| Choc | ドドド do-do-do | Lignes de concentration | Action, aventure, sport, mecha |
| Cœur | ドキドキ doki-doki | Pétales | Romance, drame |
| Frisson | ゾクゾク zoku-zoku | Encre qui coule | Horreur, mystère, psychologique |
| Merveille | キラキラ kira-kira | Étincelles | Fantasy, isekai, science-fiction |
| Rire | ワハハ wa-ha-ha | Rayons de gag | Comédie |
| Calme | ポカポカ poka-poka | Ondes lentes | Tranche de vie, historique |

Le décor (`InkBackdrop`) est dessiné sur un canvas limité à 30 images/s. Il s'arrête hors écran,
respecte « réduire les animations », se fige avec un bouton et ne clignote jamais. Tout bloc de
texte posé dessus porte `data-quiet`, pour que le dessin s'efface derrière lui.

## Noël (1er décembre au 6 janvier, cédé au Nouvel An du 28 décembre 2026 au 7 janvier 2027)

Fanions sous l'en-tête, flocons devant les couvertures, neige au bas de « À l'affiche » : du papier
découpé, cerné d'encre. Le vermillon y est admis sur les fanions. Rien ne passe devant un texte à lire,
et rien n'apparaît dans le Reader. Le bouton « Ambiance » du pied de page l'active ou le retire.

## Nouvel An 2027 (28 décembre 2026 au 7 janvier 2027)

Le compte à rebours est une planche : chaque unité a sa case, dessinée au crayon bleu puis encrée au rythme
de cette unité. À minuit la page se tourne, de gauche à droite, comme un manga. Tout est dessiné par le code.

- Le bleu du crayon (`#4f9fe0`) ne sert qu'au crayonné, jamais à du texte ni à un bouton.
- Le trait qui sèche est vermillon : c'est la progression, son usage habituel.
- Le soleil est un disque plein, sans rayons : les rayons évoquent le drapeau du Soleil levant.
- Le son ne part qu'après un clic. Rien n'apparaît dans le Reader.

Détail, dates et retrait : [nouvel-an-2027.md](nouvel-an-2027.md).

## Ce qui ramène à la lecture

| Élément | Règle |
| --- | --- |
| Marque-page (`ReadingDock`) | Reprend à la page exacte ; masquable ; absent du Reader et de la connexion |
| « Plus que 3 pages » (`pagesLeftLabel`) | Calculé sur la position enregistrée, jamais estimé |
| Semaine à encrer (`WeekStrip`) | Une case par jour lu. Un jour sans lecture reste vierge, sans reproche |
| Fin de chapitre | Annonce le chapitre suivant et confirme que la page est enregistrée |

Pas de compte à rebours qui presse, de fausse rareté ni de message culpabilisant. Le Nouvel An est une vraie date :
son compteur ne promet rien, n'interrompt pas la lecture et ne fait rien perdre à qui arrive après.
