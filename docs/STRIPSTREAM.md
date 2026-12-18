# Stripstream Librarian : lire sa propre collection dans Manga Wave

[Stripstream Librarian](https://github.com/julienfroidefond/stripstream-librarian) (licence MIT)
est un serveur auto-hébergé (Rust + PostgreSQL, lancé avec Docker Compose) qui indexe tes
propres fichiers CBZ, CBR, PDF et EPUB. Ce n'est pas une bibliothèque JavaScript : Manga Wave
ne l'embarque pas, il se branche sur **ton** serveur comme client de son « API Client »
(lecture seule), comme le fait le [lecteur officiel](https://github.com/julienfroidefond/stripstream).

## Ce que fait l'intégration

- `/stripstream` : connexion (adresse du serveur + token `read`), puis la grille de tes séries,
  avec recherche et pagination.
- `/stripstream/series/:id` : fiche de la série (couverture, auteurs, genres, résumé) et ses
  tomes dans l'ordre de lecture, avec un bouton « Reprendre » / « Lire ».
- `/stripstream/read/:bookId` : lecteur page par page (clic, flèches du clavier, curseur),
  avec préchargement des 3 pages suivantes. La progression est enregistrée sur ton serveur
  (`PATCH /books/{id}/progress`), donc elle suit aussi dans les autres clients Stripstream.
- Un lien « Mes fichiers (Stripstream) » sur la page Ma bibliothèque.

Endpoints utilisés (tous en scope `read`) : `GET /series`, `GET /series/{id}/details`,
`GET /books?series={id}`, `GET /books/{id}`, `GET /books/{id}/thumbnail`,
`GET /books/{id}/pages/{n}`, `PATCH /books/{id}/progress`.

## Confidentialité

L'adresse et le token sont gardés dans le `localStorage` du navigateur
(clé `mw:stripstream:config`). Le navigateur parle directement au serveur : rien ne passe par
Vercel ni par Supabase, et rien n'est stocké côté Manga Wave. Le token n'est jamais envoyé à un
autre hôte que celui saisi. Utilise un token de scope `read`, jamais `admin`.

Comme le rappelle le README de Stripstream, une instance qui contient des œuvres protégées doit
rester privée : chaque lecteur branche son propre serveur, Manga Wave ne publie aucun contenu.

## Configurer son serveur

1. Installer Stripstream (`docker compose up -d`, voir son README) et créer un token de
   lecture dans le backoffice (`http://<serveur>:7082`, section tokens API).
2. Exposer l'API (port 7080) **en https** : Manga Wave est servi en https, le navigateur bloque
   donc un serveur en http (sauf `localhost`).
3. Autoriser Manga Wave à appeler l'API (CORS). L'API Stripstream n'envoie pas d'en-têtes CORS,
   il faut les ajouter dans le reverse proxy. L'en-tête `Authorization` déclenche une requête
   `OPTIONS` préalable, qu'il faut aussi accepter.

Caddy :

```caddy
biblio.mondomaine.fr {
	@preflight method OPTIONS
	header Access-Control-Allow-Origin "https://manga-wave-bienvenue-fusion.vercel.app"
	header Access-Control-Allow-Headers "Authorization, Content-Type"
	header Access-Control-Allow-Methods "GET, PATCH, OPTIONS"
	header Vary Origin
	respond @preflight 204
	reverse_proxy localhost:7080
}
```

nginx :

```nginx
location / {
    add_header Access-Control-Allow-Origin "https://manga-wave-bienvenue-fusion.vercel.app" always;
    add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
    add_header Access-Control-Allow-Methods "GET, PATCH, OPTIONS" always;
    add_header Vary Origin always;
    if ($request_method = OPTIONS) { return 204; }
    proxy_pass http://127.0.0.1:7080;
}
```

Remplace l'origine par le domaine de production s'il change. Pour tester en local
(`npm run dev`), ajoute aussi `http://localhost:8080` ou l'adresse de Vite.

## Limites

- Les métadonnées et recommandations Jikan (MyAnimeList) ne sont pas encore reliées aux séries
  Stripstream. Stripstream fournit déjà un `anilist_id` quand une série est liée à AniList :
  c'est la piste pour les rapprocher plus tard.
- Pas de lecture continue verticale (webtoon) pour l'instant : le lecteur est page par page.
- L'EPUB texte est servi par Stripstream sous forme de pages rendues ; leur rendu dépend du serveur.
