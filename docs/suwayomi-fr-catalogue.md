# Catalogue FR élargi — Guide Suwayomi-Server

L’adaptateur `suwayomi` (`server/src/sources/suwayomi.ts`) relie **Manga Wave** à une instance auto-hébergée de **Suwayomi-Server** (compatible extensions Mihon / Tachiyomi) via son API GraphQL officielle (`/api/graphql`).

## 1. Démarrer Suwayomi avec Docker Compose

```bash
docker compose --profile suwayomi up -d
```

L’interface d’administration de Suwayomi est ensuite accessible sur `http://localhost:4567`.

## 2. Ajouter des extensions françaises

1. Ouvre `http://localhost:4567` → **Settings → Browse → Extension Repositories**.
2. Ajoute ton dépôt d’extensions maintenu par la communauté.
3. Installe tes sources FR préférées (elles apparaîtront automatiquement dans Manga Wave dès qu’elles ont `lang = "fr"`).

## 3. Connecter Manga Wave

Ajoute dans `.env` (ou dans les variables d’environnement du worker) :

```env
SUWAYOMI_API_URL=http://localhost:4567
SUWAYOMI_LANGS=fr
SUWAYOMI_MAX_SOURCES=25
# Optionnel si tu actives l’authentification dans Suwayomi :
# SUWAYOMI_AUTH_TOKEN=...
# ou :
# SUWAYOMI_USERNAME=...
# SUWAYOMI_PASSWORD=...
```

> Les identifiants Suwayomi restent **strictement côté serveur** : les couvertures et planches sont relayées par `/api/extract/suwayomi/thumbnail/:mangaId` et `/api/extract/suwayomi/page/:chapterId/:pageIndex`.

## 4. Vérifier que le pont fonctionne

```bash
curl http://localhost:3001/api/extract/suwayomi/sources
```

Tu dois voir `"configured": true` et la liste de tes extensions FR actives.
Dès lors, elles alimentent automatiquement :
- la **recherche en direct multi-sources** dans `/search` ;
- la boîte **URL / Live** (`AddOnTheFlyDialog`) ;
- le **fallback automatique** des fiches canoniques absentes de MangaDex.

## 5. Élargir aussi le catalogue Supabase en FR

```bash
# Aperçu sans écriture :
npm run catalog:sync:fr -- --pages 10

# Import réel dans mangas + manga_source_mappings :
SUPABASE_SERVICE_ROLE_KEY=... npm run catalog:sync:fr -- --pages 10 --apply
```
