# Cache longue durée sur les assets versionnés

> Date : 2026-12-09

Les fichiers statiques de `public/` étaient tous servis avec
`Cache-Control: public, max-age=0` : le navigateur revalidait chaque fichier
(ETag, 304) à chaque chargement de page, un aller-retour réseau par vague de
requêtes (issue #331).

`config/static.ts` pose désormais l'en-tête `Cache-Control` par fichier (option
`headers` de `@adonisjs/static`, calcul dans `staticFileCacheControl` de
`shared/helpers/static_cache.ts`) :

- `/assets/*` (fichiers produits par Vite, nom versionné à chaque build) :
  `public, max-age=31536000, immutable` — plus aucune requête au second
  chargement ;
- autres fichiers de `public/` (`/img/*`, `/logo.png`, favicons, `robots.txt`,
  `site.webmanifest`…) : `public, max-age=86400`, puis revalidation par ETag.

Le bundle SSR, que `@adonisjs/vite` écrit obligatoirement dans
`public/assets/server/` (`ssr.js`, nom fixe), n'est ni immuable ni servi : le
nouveau middleware serveur `server_bundle_guard_middleware`, placé juste avant
le middleware static dans `start/kernel.ts`, répond 404 sur `/assets/server/*`
(chemin décodé et normalisé, `%73erver` ou `x/..` compris). Avant ce
changement, `GET /assets/server/ssr.js` renvoyait le bundle SSR à n'importe qui.
Le rendu SSR lit ce fichier sur le disque et n'est pas affecté.

Les pages HTML et les réponses Inertia ne passent pas par le middleware static :
elles restent sans `Cache-Control` public.

Tests : `tests/unit/static_cache.spec.ts` (règle de calcul, chemins Windows,
fichier hors du dossier public, bundle SSR, URL déguisées),
`tests/unit/server_bundle_guard_middleware.spec.ts` et
`tests/functional/static_cache.spec.ts` (en-têtes d'un fichier de `/assets/`, de
`/logo.png` et d'une page HTML ; 404 sur le bundle SSR).
