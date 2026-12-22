# Déploiement du Worker Docker Playwright — Manga Wave V4

Ce guide explique comment déployer le backend d’extraction (`server/`) dans un conteneur Docker persistant (VPS Hetzner/OVH ~4–6 €/mois, Fly.io ou Railway) tout en gardant le frontend sur **Vercel** et la base sur **Supabase**.

## 1. Générer un secret partagé

```bash
openssl rand -hex 32
```

Conserve cette valeur comme `WORKER_SHARED_SECRET` (des deux côtés : worker Docker + Vercel).

## 2. Démarrer sur un VPS avec Docker Compose

```bash
cp .env.example .env
# Renseigner WORKER_SHARED_SECRET et ALLOWED_ORIGINS dans .env
docker compose up -d --build
```

Vérifier la santé :

```bash
curl -sS http://127.0.0.1:3001/health
curl -sS -H "Authorization: Bearer $WORKER_SHARED_SECRET" http://127.0.0.1:3001/api/extract/health
```

> Expose le port `3001` uniquement derrière un reverse proxy HTTPS (Caddy / Nginx / Cloudflare Tunnel), jamais en HTTP brut sur Internet.

## 3. Connecter Vercel au Worker

Dans **Vercel → Project Settings → Environment Variables**, ajoute :

| Variable | Valeur |
| --- | --- |
| `EXTRACTOR_WORKER_URL` | `https://worker.ton-domaine.fr` |
| `WORKER_SHARED_SECRET` | Le même secret généré à l’étape 1 |
| `REQUIRE_AUTH_FOR_EXTRACTOR` | `true` (recommandé en mode cercle d’amis) |
| `VITE_INVITE_ONLY_SIGNUP` | `true` (active le champ code d’invitation à l’inscription) |

Dès que `EXTRACTOR_WORKER_URL` est défini, `api/extract.ts` vérifie, si `REQUIRE_AUTH_FOR_EXTRACTOR=true`, que le compte est un membre actif (`member_access`), puis relaie les requêtes vers ton worker Docker avec `Authorization: Bearer $WORKER_SHARED_SECRET`.

> Applique d’abord la migration `20261123190000_v4_1_invites_and_access.sql` : sans la table `member_access`, tous les accès sont refusés.

## 4. Session persistante Scantrad dans le volume Docker

Le volume Docker `scantrad_profile` est monté sur `/data/playwright` (profil sur `/data/playwright/scantrad`).

Pour initialiser ou renouveler les cookies Scantrad depuis ton Mac :
1. Exécute `npm run scantrad:login` en local pour rafraîchir ta session.
2. Exporte les cookies JSON dans `SCANTRAD_COOKIES_JSON` (ou copie le fichier dans le volume `/data/playwright/scantrad-cookies.json` et définis `SCANTRAD_COOKIES_PATH=/data/playwright/scantrad-cookies.json`).
3. Redémarre le conteneur : `docker compose restart extractor-worker`.

## 5. Connecter Stripstream Librarian (bibliothèque locale CBZ/CBR/PDF/EPUB)

Si tu auto-héberges [julienfroidefond/stripstream-librarian](https://github.com/julienfroidefond/stripstream-librarian) sur le même serveur ou réseau Docker :
1. Crée un token API de scope **`read`** (`stl_...`) depuis le backoffice Stripstream (`http://localhost:7082`).
2. Renseigne dans `.env` (côté worker Docker ou Vercel serveur, jamais en `VITE_*`) :
   ```text
   STRIPSTREAM_API_URL=http://localhost:7080
   STRIPSTREAM_API_TOKEN=stl_votre_prefix_votre_secret
   ```
3. Redémarre le worker : ta collection locale apparaît automatiquement via la source `stripstream` (recherche, fiches, miniatures et lecture page par page WebP proxyfiées côté serveur sans jamais exposer le token au navigateur).
