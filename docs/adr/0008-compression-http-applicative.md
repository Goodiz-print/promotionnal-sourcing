# ADR 0008 : compression des réponses HTTP dans l'application

- **Statut** : accepté
- **Date** : 2026-12-09
- **Issues liées** : #332 (compression), #331 (cache des assets), #330 (traductions)
- **Complète** : ADR 0003 (hébergement Clever Cloud)

## Contexte

Aucune réponse n'était compressée : ni l'application AdonisJS, ni le proxy Clever Cloud n'envoient de `Content-Encoding`, même quand le navigateur annonce `Accept-Encoding: gzip, br`. Mesures sur le staging (gzip -9) : HTML de `/fr` 270 Ko → 62 Ko, `app-*.js` 115 Ko → 36 Ko, CSS du même ordre.

Certains postes ont 300 ms d'aller-retour vers Paris. Le serveur répond en 96 ms en médiane, mais la home met 2,2 s à arriver : au démarrage d'une connexion TCP, chaque aller-retour ne transporte que quelques dizaines de Ko, donc le poids des réponses se paie en allers-retours.

Contraintes :

- le flux SSE de Transmit (`/__transmit/events`) ne doit pas passer par un compresseur, qui garderait les événements en tampon ;
- les images (webp, png, jpeg) sont déjà compressées : les recompresser coûte du CPU sans rien gagner ;
- les instances web sont des Docker XS, aujourd'hui sous 1 % de CPU ;
- la production est servie sur un domaine nu (`promotional-sourcing.eu`, enregistrements A vers Clever, voir `deploiement-clever-setup.md`).

## Options étudiées

1. **Compression dans l'application** : un middleware compresse les réponses texte à la volée.
2. **Assets précompressés au build** : Vite produit des `.br`/`.gz`, servis tels quels.
3. **CDN devant l'application** (Cloudflare ou autre) : compression, cache des assets près de l'utilisateur et terminaison TLS proche.
4. **Proxy Clever Cloud** : la plateforme ne propose aucun réglage de compression pour les applications Docker (constaté sur le staging). Ce n'est pas un levier.

## Décision

**Option 1 : un middleware serveur compresse les réponses en brotli ou en gzip, selon `Accept-Encoding`.**

1. `CompressionMiddleware` (`app/middleware/compression_middleware.ts`), en tête des middlewares serveur (`start/kernel.ts`), **avant** `@adonisjs/static` : le HTML SSR, le JSON Inertia et les assets Vite passent tous par lui.
2. Implémentation : le paquet `compression` (≥ 1.8, brotli et gzip), appelé sur les objets `http` de Node qu'AdonisJS expose. Brotli est préféré quand le navigateur le propose, en **qualité 4** : il compresse mieux que gzip pour un coût CPU comparable, ce qui convient à une compression à chaque requête. Sinon gzip, au niveau par défaut.
3. **Seuil de 1 Ko** (`COMPRESSION_THRESHOLD_BYTES`) : en dessous, une réponse part en clair.
4. **Filtre** (`compressionFilter`, exporté et testé) : il combine les types compressibles du paquet (HTML, JSON, JS, CSS, SVG… ; jamais webp, png ou jpeg), le respect de `Cache-Control: no-transform` et une règle pure testée (`isExcludedFromCompression`, `shared/helpers/http_compression.ts`) qui exclut :
   - le temps réel : toutes les routes `/__transmit/*` et tout `text/event-stream`. Transmit envoie déjà `no-transform`. L'exclusion explicite le protège même si ce détail change ;
   - les réponses partielles (206 ou `Content-Range`, requêtes `Range` sur un fichier statique) : leur `Content-Range` décrit des octets non compressés, et le paquet ne le vérifie pas.
5. **ETag** : le paquet ne touche pas à l'ETag. Les représentations identity, gzip et br partageraient le même ETag fort, ce qui est faux (RFC 9110). Comme nginx, le filtre l'affaiblit (`W/`, helper `weakenEtag`) sur toute réponse éligible. La revalidation (`If-None-Match` → 304) continue de fonctionner.
6. `Vary: Accept-Encoding` est ajouté aux réponses éligibles. Les requêtes `HEAD` ne sont pas compressées : pour vérifier en production, faire un `GET` (voir `docs/deploiement.md`).

## Options écartées ou reportées

- **Précompression au build (option 2), écartée** : `@adonisjs/static` ne sert pas les `.br`/`.gz`. Il faudrait un serveur de fichiers maison (négociation, `Vary`, types MIME), et l'option 1 resterait nécessaire pour le HTML et Inertia. Le gain par rapport à brotli 4 à la volée ne justifie pas ce code. À réévaluer si le CPU des instances web devient un sujet.
- **CDN (option 3), reporté** : c'est la seule option qui réduit la latence elle-même (TLS et cache des assets près de l'utilisateur). Mais elle implique :
  - de déléguer le DNS du domaine nu au CDN ;
  - de revoir la gestion des certificats Clever ;
  - de ne plus lire l'IP du client dans `X-Forwarded-For` de Clever (`trustProxy`, limitation de débit, audit) ;
  - de rendre le SSE plus fragile (tampons, délais d'inactivité du CDN) ;
  - d'ajouter un sous-traitant au registre RGPD et à la politique de confidentialité ;
  - de gérer une configuration hors du dépôt, donc hors de la CI.

  Le HTML dynamique continuerait d'aller jusqu'à Paris. Il faudra la réévaluer avec des mesures, une fois la compression et le cache des assets (#331) en place.

## Conséquences

- Gain attendu sur la home : environ 270 Ko → 60 Ko de HTML, soit 2 à 3 allers-retours de moins sur une connexion neuve (de l'ordre de 0,6 à 0,9 s à 300 ms d'aller-retour).
- Un peu de CPU à chaque réponse texte de plus de 1 Ko, sur les instances web. À surveiller dans les métriques Clever après la mise en production.
- `Content-Length` disparaît des réponses compressées (transfert en morceaux). L'`ETag` des réponses éligibles devient faible (décision 5).
- Une nouvelle route en flux (SSE ou autre streaming à faible latence) doit envoyer `text/event-stream` ou `Cache-Control: no-transform`, sinon elle sera mise en tampon.
- Tests : `tests/functional/compression.spec.ts` (HTML en gzip et en brotli, JSON Inertia, SVG compressé, PNG intact, seuil, ETag faible et 304, requête `Range`, flux `/__transmit/events`), `tests/unit/compression_middleware.spec.ts` (filtre) et `tests/unit/http_compression.spec.ts` (règles pures).
