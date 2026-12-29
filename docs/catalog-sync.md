# Synchronisation du catalogue — guide d’exploitation

Document vérifié contre le code local le 6 octobre 2026. Il décrit le comportement
implémenté ; il ne certifie pas l’état du déploiement ou de la base distante.

## Deux circuits complémentaires

| Circuit | Entrée et destination | Planification versionnée |
|---|---|---|
| `catalog-sync` | API MangaDex → `public.mangas` | `mangadex-catalog-daily`, `17 3 * * *` : 03:17 UTC chaque jour |
| `source-sync` | File `pgmq` → extracteurs Vercel → RPC `upsert_source_catalog` | `manga-wave-source-sync`, `*/5 * * * *` : toutes les cinq minutes, lot de deux messages |

Les définitions sont dans [catalog-sync](../supabase/functions/catalog-sync/index.ts),
[source-sync](../supabase/functions/source-sync/index.ts), le
[schedule MangaDex](../supabase/schedules/daily_mangadex_catalog_sync.sql) et la
[migration du cron multi-source](../supabase/migrations/20260828220000_schedule_source_sync.sql).
Un fichier versionné ne prouve pas que le job est actif à distance.

## MangaDex : rafraîchissement sans remplacement

`catalog-sync` lit les mangas les plus suivis de MangaDex, classés `safe` ou
`suggestive`, en plusieurs passes : d’abord les titres disponibles en français,
puis en anglais. Chaque passe lit au plus `pages` pages de 100 titres, avec une
pause de 400 ms entre deux appels (MangaDex tolère environ 5 requêtes/seconde),
et s’arrête dès qu’une page est incomplète. Un titre présent dans les deux passes
garde la version de la passe française. Le job ne supprime jamais les titres absents
de la réponse. Les couvertures enregistrées passent par `mangadex-proxy`.

Le corps JSON optionnel règle le plan ; les valeurs hors bornes sont ramenées
aux limites, les langues inconnues ignorées :

| Champ | Défaut | Bornes |
|---|---|---|
| `languages` | `["fr", "en"]` | sous-ensemble de `fr`, `en` |
| `pages` | `3` (par langue) | 1 à 10 |

Le cron quotidien n’envoie pas de corps et utilise donc le plan par défaut. Pour
un import ponctuel plus large, appeler la fonction avec la clé de service et
`{"pages": 10}`.

Pour une identité `mangadex_id` existante, il actualise le titre, les auteurs,
la description, la couverture, le statut, les genres, la classification et les dates
`source_updated_at` / `last_synced_at`, par lots de 200. Il conserve le type
canonique `manga_type`, les alias et la provenance de l’enrichissement.

Un titre MangaDex inconnu peut déjà exister depuis une source de scans (fiche sans
`mangadex_id`). Avant toute insertion, `find_canonical_manga` est consulté : si une
**seule** fiche correspond exactement par titre ou alias normalisé (confiance ≥ 0,95,
jamais de correspondance approximative), n’a pas encore de `mangadex_id` et a un
auteur compatible (identique ou inconnu d’un côté), l’identité MangaDex et les champs
rafraîchissables y sont rattachés au lieu de créer un doublon. Sinon une nouvelle
fiche est créée, avec un type déduit de la langue d’origine ; un conflit concurrent
est ignoré pour préserver la ligne déjà créée.

Les écritures sont groupées par lots, sans transaction globale : une erreur peut
laisser un lot partiellement actualisé. La réponse `200` contient `synced` (titres
uniques traités), `inserted`, `attached`, `refreshed`, `pages` (pages lues par
langue) et `synced_at`.

Mesure à blanc du plan par défaut, le 24 octobre 2026, contre l’API MangaDex et le
catalogue de production en lecture seule : 6 requêtes, 370 titres uniques, 101 déjà
connus, 7 rattachements à une fiche de source de scans, 262 nouvelles fiches.

## File multi-source et délais réels

Sources admises : `mangadex`, `comick`, `originmanga`, `crunchyscan`, `mangafire`,
`asurascans`, `mangapill`, `sushiscan`, `mangakatana`. Cette liste ne garantit pas
la disponibilité des fournisseurs. WeebCentral est absent de la liste admise.

Chaque message lance la première page de `/api/extract/popular/{source}?page=1`
sur `https://manga-wave-bienvenue-fusion.vercel.app`, puis la RPC de persistance.
Même exécutée localement, cette Edge Function utilise actuellement cet extracteur
de production : elle ne constitue pas un test local isolé.

- Le lot vaut deux par défaut, trois au maximum dans la fonction ; le cron en demande deux.
- Les messages lus sont invisibles pendant 150 secondes. L’extraction a un délai maximal de 65 secondes.
- Après succès, le message est supprimé et un nouveau est créé avec un délai de 900 secondes.
- Aux deux premiers échecs, le message reste en file et redevient visible après son délai de visibilité.
- À partir de la troisième lecture en échec, il est archivé puis remplacé par un message différé de 1 800 secondes.
- Une source inconnue est archivée. L’actualisation de `source_health` est secondaire et ne bloque pas volontairement la file.

**Quinze minutes est un délai minimal avant éligibilité, pas une fréquence garantie
par source.** Le cron peut prendre au plus 24 messages par heure avec son lot actuel,
si toutes les invocations aboutissent. La concurrence entre sources, les erreurs et
les doublons peuvent allonger l’attente. Ne pas réinjecter des seeds à chaque retard :
chaque injection crée une nouvelle chaîne de messages.

La réponse HTTP `200` du worker peut contenir des résultats `failed` ou `archived`.
Contrôler `results`, les runs et la file. Certaines erreurs renvoyées par les RPC
secondaires de clôture/ré-enqueue ne sont actuellement pas vérifiées par le worker :
un résultat `succeeded` seul ne prouve donc pas que la continuation est en place.

## Authentification et secrets

Les deux fonctions ont des contrats différents dans [config.toml](../supabase/config.toml).

| Fonction | Appel autorisé par le code actuel | Vérification de passerelle |
|---|---|---|
| `catalog-sync` | `POST` à la racine, JWT serveur `service_role` dans `Authorization: Bearer …` | `verify_jwt = true` |
| `source-sync` | `POST`, JWT serveur `service_role` dans `Authorization: Bearer …` | `verify_jwt = true`, à conserver |

Les deux fonctions vérifient que le JWT annonce le rôle `service_role`, mais la
signature est validée par la passerelle Supabase. **Ne déployer aucune des deux avec
`--no-verify-jwt`.** Une clé opaque `sb_secret_…` n’est pas interchangeable avec
le JWT attendu par ce contrat. Voir les [contrats d’authentification Supabase](https://supabase.com/docs/guides/functions/auth).

Vault contient les noms suivants ; ne jamais afficher leurs valeurs dans les rapports :

| Nom | Usage |
|---|---|
| `source_sync_service_role_key` | JWT serveur partagé par les deux crons internes |

Aucune clé administrative dans le navigateur, les variables `VITE_*`, les fixtures,
les fichiers versionnés ou les journaux. Le frontend utilise sa clé publique et les
politiques RLS. La planification utilise `pg_cron`, `pg_net` et Vault, conformément au
[guide Supabase](https://supabase.com/docs/guides/functions/schedule-functions).

## Ordre de publication d’une nouvelle source

1. Vérifier le diff ciblé, les tests et le projet Supabase lié (`ilmsomiaqthhfyvgqnsp`).
2. Publier l’extracteur Vercel et vérifier sa réponse réelle depuis la production.
3. Déployer `source-sync` avec la source admise et `verify_jwt = true`.
4. Comparer les migrations locales/distantes ; appliquer uniquement le seed prévu s’il est encore absent.
5. Vérifier un run réussi, les identités canoniques et mappings persistés, puis le message de continuation.

Pour MangaKatana, le seed concerné est
[`20260916090000_seed_mangakatana_sync_job.sql`](../supabase/migrations/20260916090000_seed_mangakatana_sync_job.sql).
Il ajoute un message, sans modifier le schéma. Il n’est **pas idempotent** si son SQL
est rejoué manuellement. L’appliquer avant la fonction qui accepte la source conduit
à l’archivage du message comme source inconnue.

Pour MangaDex, le schedule quotidien est un script séparé des migrations. Vérifier
les secrets attendus avant son application. Toute application distante doit rester
ciblée ; aucun reset de base, rejeu de tous les seeds ou nettoyage global de la file.

## Source ouverte en premier

Le classement `rank_canonical_manga_sources` favorise le français et ne connaît pas le nombre de chapitres.
Quand la version française d'une œuvre est très incomplète, mettre `priority = 100` sur le lien
(`manga_source_mappings`) de la version la plus complète. Une source indisponible garde un score de 0 :
la suivante prend le relais. Les synchronisations ne modifient pas cette colonne.

Mise en place : appliquer seule la migration `20261229170000_source_priority.sql` (pas de `db push`),
puis [`2026-12-29-version-complete-en-premier.sql`](../scripts/sql/2026-12-29-version-complete-en-premier.sql).
Retour arrière : le fichier `.annuler.sql` voisin.

## Contrôles en lecture seule

À exécuter avec un accès administratif autorisé au projet ciblé. Les requêtes ne
lisent pas les valeurs Vault et ne modifient pas la visibilité des messages.

```sql
-- Présence et activation des deux crons ; ne pas exporter leur commande complète.
select jobname, schedule, active
from cron.job
where jobname in ('mangadex-catalog-daily', 'manga-wave-source-sync');

-- Dernier run de chaque source : une vieille réussite ne prouve pas sa fraîcheur.
select distinct on (source_id)
  source_id, status, attempt, items_synced, started_at, finished_at
from public.source_sync_runs
order by source_id, started_at desc, id desc;

-- Messages éligibles et messages différés/en cours : plusieurs par source
-- appellent un diagnostic, pas une suppression automatique.
select message->>'source' as source_id,
  count(*) as total,
  count(*) filter (where vt <= now()) as eligible,
  count(*) filter (where vt > now()) as invisible,
  min(enqueued_at) as oldest_enqueued_at,
  min(vt) as earliest_visibility
from pgmq.q_source_sync
group by message->>'source'
order by source_id;

-- Fraîcheur MangaDex ; le catalogue entier n'est pas rafraîchi à chaque passage.
select count(*) as total, max(last_synced_at) as latest_sync,
  count(*) filter (where last_synced_at >= now() - interval '26 hours') as recent
from public.mangas
where mangadex_id is not null;

-- Aucun résultat attendu si l'unicité est respectée.
select mangadex_id, count(*)
from public.mangas
where mangadex_id is not null
group by mangadex_id
having count(*) > 1;
```

Ne pas utiliser `dequeue_source_sync` pour observer la file : il modifie la visibilité
et le compteur de lectures. Un cron ayant envoyé une requête HTTP avec succès ne
prouve pas la réussite de la fonction ; vérifier aussi la réponse et les données.

## Diagnostic et critères de clôture

| Observation | Contrôle suivant |
|---|---|
| `catalog-sync` : `401` | Présence du JWT `service_role` dans `Authorization` et `verify_jwt = true` ; ne pas imprimer la clé |
| `catalog-sync` : `503` | Présence des variables administratives attendues |
| `catalog-sync` : `500` | Lecture/écriture DB et éventuel lot partiel |
| `catalog-sync` : `502` | Réponse MangaDex, données exploitables ; un `429` amont est encapsulé en `502` |
| Worker : `200` mais données absentes | Statut de chaque résultat, run, identité canonique et mapping |
| Source en retard | Cron actif, messages éligibles, tentatives, doublons et capacité du lot |
| Run `running` ancien | Interruption/timeout possible ; comparer avec le message et les logs |
| Source archivée | Liste admise et ordre de publication ; ne pas rejouer le seed sans diagnostic |

MangaDex n’effectue pas de retry interne. Les sources suivent les délais ci-dessus ;
ne pas multiplier les appels manuels sur un `403` ou `429`.

La clôture production exige une preuve datée de chaque étape : version déployée,
alignement des migrations concernées, cron actif, run réussi, données/mappings
persistés, conservation de l’enrichissement et continuation de la file. Une validation
locale doit être rapportée séparément. Les anciens rapports restent des preuves
datées, pas un statut de disponibilité actuel.

## Validation locale du 6 octobre 2026

- Tests ciblés métadonnées, seeds multi-source et classification : **53/53 PASS**.
- TypeScript application et serveur : **PASS**.
- Build Vite : **PASS**.
- Lint : **PASS**, zéro erreur et 61 avertissements à traiter séparément.
- État distant, migrations appliquées et smoke production : voir la validation ci-dessous.

## Validation production du 6 octobre 2026

- `origin/main` : `b58a0c3`; le frontend reste le déploiement Vercel `READY` de `189e436`, les commits suivants ne modifiant que Supabase, les tests et la documentation.
- Smoke HTTP public : **PASS**, bundle `assets/index-BvbBpX-4.js` et extracteur MangaKatana à 20 résultats.
- Smoke Playwright T-3020 sur le catalogue réel : **PASS**, 7 scénarios réussis et 2 scénarios synthétiques ignorés comme prévu.
- Migration `20260916090000_seed_mangakatana_sync_job` : **DÉJÀ APPLIQUÉE**, aucun rejeu.
- Extracteur MangaKatana : **PASS**, 20 résultats ; dernier run observé : 20 éléments synchronisés.
- Edge Function `catalog-sync` : **PASS**, version 7 active avec `verify_jwt = true`.
- Cron `mangadex-catalog-daily` : **PASS**, actif à `17 3 * * *` avec le JWT Vault existant.
- Smoke réel `catalog-sync` : **PASS**, HTTP 200 et 100 titres synchronisés à `2026-10-06T18:13:24.998Z`.
- Conservation du type canonique, des alias, du pays et de la provenance enrichie sur l’échantillon contrôlé : **PASS**.
- File multi-source : opérationnelle, avec plusieurs messages historiques pour certaines sources ; aucun nettoyage destructif effectué.

## Couvertures AsuraScans

AsuraScans change l'adresse d'une couverture quand il remplace l'image, et la synchronisation ne lit que sa première page. Après chaque
passage réussi, `source-sync` redemande donc l'adresse actuelle de cinq séries, à tour de rôle : le catalogue entier est revu en
seize passages. L'ancienne adresse n'est pas testée, car Cloudflare en garde une copie dans certaines régions.
Logique et tests : `supabase/functions/_shared/cover-refresh.ts`, `tests/coverRefresh.test.ts`.

## Source retirée : OriginManga

Le site n'existe plus (décembre 2026). `src/domain/retiredSources.ts` l'écarte partout et explique comment la remettre en service.

`source-sync` se déploie à part, une fusion dans `main` ne suffit pas :

```bash
supabase functions deploy source-sync --project-ref ilmsomiaqthhfyvgqnsp
```

Au premier passage, sa tâche OriginManga est archivée. Pour revenir en arrière, redéployer la version précédente du fichier.

## Une seule tâche par source

Entre le 8 et le 14 septembre 2026, des délais dépassés de la base ont laissé des tâches en double (19 MangaDex, 5 AsuraScans) et fait
disparaître CrunchyScan : la fin d'un passage se faisait en deux appels, et l'échec de l'un passait inaperçu.

- `finish_source_sync` retire la tâche et crée la suivante dans une même transaction, seulement si la source n'en a pas d'autre.
  Les doublons se résorbent donc d'eux-mêmes ; aucune purge n'est nécessaire.
- `ensure_source_sync_jobs` recrée à chaque passage la tâche des sources de `ALWAYS_QUEUED` qui n'en ont plus.
- ComicK (liste vide) et Sushi-Scan (refus 403) n'y figurent pas : les y ajouter quand elles répondront de nouveau.

Ordre de mise en ligne : la migration `20261229090000_source_sync_single_job.sql`, **puis** la fonction `source-sync`. Dans l'ordre
inverse, les tâches ne pourraient plus se terminer. Retour arrière : redéployer la fonction précédente ; la migration peut rester.

**Ne pas utiliser `supabase db push`** pour cette migration : au 29 décembre 2026, dix migrations plus anciennes ne sont pas
enregistrées en production, alors que la plupart y sont déjà appliquées. La commande les rejouerait. Appliquer ce seul fichier :

```bash
supabase db query --linked --file supabase/migrations/20261229090000_source_sync_single_job.sql
```
