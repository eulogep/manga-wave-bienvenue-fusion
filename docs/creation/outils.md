# Outils de création : registre, capacités, sécurité

État relevé le 28 décembre 2026 (API GitHub, npm). **Aucun n'a été installé ni exécuté.** Les fichiers d'instructions lus l'ont été
hors du projet, comme des données. Aucune instruction malveillante n'a été vue dans les fichiers lus ; les dépôts n'ont pas été audités en entier.

## Registre

Verdict : **réf.** = lu comme référence, **attente** = utile plus tard, **non** = écarté.

| Outil | Licence | Dernière activité | Risque ou limite | Verdict |
| --- | --- | --- | --- | --- |
| [hallmark](https://github.com/Nutlope/hallmark) | MIT | 11/2026 | Déjà présent sur la machine ; prévu pour partir de zéro, pas pour une identité existante | non |
| [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | MIT | 12/2026 | Catalogue de styles génériques | non |
| [taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT | 12/2026 | Déclare un hook d'arrêt qui exécute un script Node | non |
| [impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | 12/2026 | Hooks qui exécutent un binaire après chaque modification | non |
| [unslop](https://github.com/heydamir/unslop) | CC-BY-4.0 | 12/2026 | Texte seulement, attribution requise | attente |
| [open-design](https://github.com/nexu-io/open-design) | Apache-2.0 | 12/2026 | 2 Go, scripts après installation | réf. : ses critères de critique |
| [agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills) | MIT | 12/2026 | 4 009 skills, non auditables en bloc | non |
| [wshobson/agents](https://github.com/wshobson/agents) | MIT | 12/2026 | Hooks ; skill « reanimate » introuvable | non |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | MIT | 12/2026 | Hooks | attente |
| [claudedesignskills](https://github.com/freshtechbro/claudedesignskills) | MIT | 11/2025 | Plus entretenu depuis un an | non |
| [awesome-motion-design-agent-skills](https://github.com/frankxai/awesome-motion-design-agent-skills) | CC0 | 12/2026 | Liste de liens | réf. : grille d'audit du mouvement |
| [motionmaxxing](https://github.com/tejashmakwana/motionmaxxing) | Apache-2.0 | 10/2026 | Installateur lu, sain ; demande Python, ffmpeg, Chrome | attente (vidéo) |
| [ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) | MIT | 12/2026 | Vidéo seulement | attente (vidéo) |
| [lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) | Particulière, plusieurs licences | 11/2026 | Droits à éclaircir | non |
| nicholasgasior/scroll-craft, armgit/whiteboard-animation-vi | | | **Introuvables (404)** | non |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | MIT | 12/2026 | Installateur de skills | attente |
| [21st magic-mcp](https://github.com/21st-dev/magic-mcp) | ISC | 12/2026 | Compte et clé ; envoie les demandes à un service | non |
| [Figma-Context-MCP](https://github.com/GLips/Figma-Context-MCP) | MIT | 12/2026 | Double le connecteur Figma officiel | non |
| Mobbin MCP | Propriétaire | | Abonnement payant | non |
| [anime-mcp-server](https://github.com/cyanheads/anime-mcp-server) | Apache-2.0 | 12/2026 | 2 étoiles ; Manga Wave a déjà ses sources | non |
| [comfyui-mcp](https://github.com/artokun/comfyui-mcp) | MIT | 12/2026 | Carte graphique et ComfyUI requis | non |
| Anima | Non commerciale | | Interdit pour un usage commercial | non |
| fal, Replicate | Services | | Payants ; images générées écartées | non |
| [Theatre.js](https://github.com/theatre-js/theatre) | Apache-2.0 | 08/2024 | À l'arrêt depuis plus de deux ans | non |
| Motion Canvas, Manim | MIT | 07 et 12/2026 | Produisent de la vidéo, pas de l'interface | attente (vidéo) |
| OpenToonz, Synfig, Pencil2D | Diverses, GPL | 12/2026 | Logiciels de bureau, travail manuel | attente |

Bibliothèques web comparées, aucune ajoutée : GSAP (licence propre, gratuite), Motion, Anime.js, Lottie, Rive, PixiJS, Three.js, Rough.js,
perfect-freehand, canvas-confetti, Paper Shaders. Le canvas du navigateur suffit pour des traits et des aplats.

## Capacités : qui fait quoi

| Besoin | Retenu | Remplaçant |
| --- | --- | --- |
| Audit du site | Lecture du code, Playwright | Chrome |
| Recherche | Recherche web, sources citées | |
| Direction artistique | `docs/identite-visuelle.md` et jugement | Critères d'open-design |
| Maquettes | HTML et canvas, dans le navigateur | Figma |
| Dessin et mouvement | Canvas 2D, code du projet | GSAP si une vraie frise l'exige |
| Son | Web Audio, synthèse | |
| Vérification | Playwright (3 moteurs), axe, Lighthouse | |
| Vidéo | Rien pour cette saison | Remotion ou Motion Canvas |

## Choisir un outil

1. Le projet ou le navigateur sait-il déjà le faire ? S'arrêter là.
2. Sinon, un outil du registre au verdict **réf.** ou **attente** ? Relire sa ligne, puis vérifier licence et activité à nouveau.
3. Lire `SKILL.md`, scripts, hooks et configuration MCP avant toute activation. Hook, binaire ou `postinstall` : demander l'accord.
4. Compte, coût ou envoi de code à un tiers : demander l'accord.
5. Installer à une version ou un commit précis, dans le projet et non pour toute la machine. Noter la commande de retrait ici.
6. Un outil propose, la charte et la personne décident. Un seul outil par besoin.
