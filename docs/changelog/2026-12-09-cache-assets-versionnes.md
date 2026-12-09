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

Les pages HTML et les réponses Inertia ne passent pas par le middleware static :
elles restent sans `Cache-Control` public. `start/kernel.ts` est inchangé.

Tests : `tests/unit/static_cache.spec.ts` (règle de calcul, chemins Windows,
fichier hors du dossier public) et `tests/functional/static_cache.spec.ts`
(en-têtes d'un fichier de `/assets/`, de `/logo.png` et d'une page HTML).
