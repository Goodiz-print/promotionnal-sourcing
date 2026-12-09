# Compression des réponses HTTP (brotli et gzip)

> Date : 2026-12-09

Les réponses texte de l'application sont maintenant compressées : HTML SSR, JSON Inertia, assets Vite (JS, CSS), SVG, exports CSV. C'est **brotli** quand le navigateur l'annonce dans `Accept-Encoding`, sinon **gzip** (issue #332, décision : [ADR 0008](../adr/0008-compression-http-applicative.md)).

- Nouveau middleware serveur `CompressionMiddleware` (`app/middleware/compression_middleware.ts`), placé avant `@adonisjs/static` dans `start/kernel.ts`. Il s'appuie sur le paquet `compression`, en brotli qualité 4.
- Les réponses de moins de 1 Ko partent en clair. Les images (webp, png, jpeg) ne sont pas recompressées. `Cache-Control: no-transform` est respecté.
- Le temps réel (`/__transmit/*`, flux `text/event-stream`) n'est jamais compressé : les notifications arrivent toujours immédiatement. La règle vit dans le helper pur `isExcludedFromCompression` (`shared/helpers/http_compression.ts`).
- Les réponses partielles (requêtes `Range`, 206) ne sont jamais compressées. L'`ETag` des réponses éligibles est affaibli (`W/`, helper `weakenEtag`), car leurs versions compressées n'ont pas les mêmes octets. La revalidation en 304 fonctionne toujours.
- Les réponses éligibles portent `Vary: Accept-Encoding`. Les requêtes `HEAD` ne sont pas compressées : pour vérifier, faire un `GET` (commande dans `docs/deploiement.md`, « Vérification après déploiement »).
- Gain mesuré sur le staging : HTML de `/fr` 270 Ko → ~60 Ko, `app-*.js` 115 Ko → ~36 Ko.
- Tests : `tests/functional/compression.spec.ts`, `tests/unit/compression_middleware.spec.ts`, `tests/unit/http_compression.spec.ts`.
