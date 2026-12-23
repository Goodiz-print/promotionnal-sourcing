# Déploiement

> Hébergement : **Clever Cloud** (ADR 0003). Environnements et mécanique de déploiement : [ADR 0005](adr/0005-environnements-et-deploiement.md). Mise en place initiale : [`deploiement-clever-setup.md`](deploiement-clever-setup.md). Suivi : #78 (CI/CD, sauvegardes).

## Environnements

| Environnement | Applications                                                        | PostgreSQL             | Cellar                    | Meilisearch                        | Déclenchement                       |
| ------------- | ------------------------------------------------------------------- | ---------------------- | ------------------------- | ---------------------------------- | ----------------------------------- |
| Dev (local)   | `pnpm dev:all` sur le poste                                         | Conteneur local        | S3Mock (`localhost:9090`) | Service `meilisearch` du compose   | Manuel                              |
| Staging       | Docker XS (web), Docker XS (worker), Docker XS (worker bulk)        | PostgreSQL XS Small    | Bucket staging            | À choisir (ADR 0004), sinon absent | Tag `vX.Y.Z-rc.N`                   |
| Production    | Docker XS ×2 (web), Docker XS (worker), Docker S ×1-2 (worker bulk) | PostgreSQL S Big Space | Bucket prod               | À choisir (ADR 0004)               | Tag `vX.Y.Z` + approbation manuelle |
| Review        | Un conteneur web + worker par PR                                    | Base jetable           | Bucket review partagé     | Absent (recherche PostgreSQL)      | Label `review` (livraison à venir)  |

Tous les environnements vivent dans la même organisation Clever, « Promotional Sourcing » ; les ressources se distinguent par leur préfixe (`ps-staging-…`, `ps-prod-…`). Les paramètres de chaque environnement (tailles, plans, domaine) sont dans `scripts/deploy/environments/`.

## Règles

- **Un push sur `main` ne déploie rien** : `docker.yml` construit l'image du commit, une fois le commit testé (voir « Pas de CI rejouée sur main » ci-dessous). Les runs passent un par un, dans l'ordre des merges. Si trois merges s'enchaînent, le run du milieu est annulé : son commit n'a pas d'image, il faut relancer ce run avant de le taguer.
- **Staging** : déploiement uniquement sur un tag de pré-version `vX.Y.Z-rc.N`, posé par `pnpm deploy:staging` (`scripts/deploy/tag_staging.sh`), sans approbation (`.github/workflows/staging.yml`, actif quand la variable de dépôt `DEPLOY_STAGING` vaut `true`).
- **Prod** : déploiement uniquement sur un tag `vX.Y.Z`, après approbation manuelle (environnement GitHub `production`, `.github/workflows/release.yml`).
- **Un tag de staging ne part jamais en production**, et inversement. `scripts/deploy/release_tag.sh` est la seule règle qui associe un tag à un environnement (`vX.Y.Z` → production, `vX.Y.Z-rc.N` → staging, tout autre tag est refusé). Trois verrous l'appliquent : le filtre de tags de chaque workflow (`release.yml` exclut `v*-*`), la vérification de `resolve_release_image.sh` avant tout déploiement (lancement manuel compris), et l'environnement GitHub codé en dur dans chaque workflow. Testé par `scripts/ci/test_release_tags.sh` en CI.
- **Une image par commit** : construite une fois par `docker.yml` sur `main`, poussée sur GHCR et taguée au SHA. Staging et prod réutilisent cette image, sans rebuild. Si le tag est poussé alors que le build du commit tourne encore, le déploiement l'attend (50 min au plus, le temps d'une CI complète rejouée puis du build).
- **Migrations avant redémarrage**, par la CI. Ordre : migrations, web, worker, worker bulk.

## Pas de CI rejouée sur main

La CI (`ci.yml`) ne tourne que sur les pull requests : la rejouer après chaque merge coûtait un tiers du quota de minutes GitHub Actions. Le premier job de `docker.yml` (`scripts/ci/commit_tested.sh`) vérifie que le commit poussé sur `main` provient d'une PR mergée, que le **dernier** run de CI sur la tête de cette PR est vert avec au moins un job réellement exécuté (un run de brouillon, entièrement sauté, ne compte pas), et que le **contenu** du commit (son arbre git) est identique à celui de cette tête.

- Identique (squash ou rebase d'une PR **à jour avec `main`**) : l'image est construite directement.
- Différent (PR pas à jour au moment du merge, push direct sur `main`, API indisponible) : `docker.yml` rappelle la CI complète (`workflow_call`) et ne construit l'image que si elle est verte.

Le plan GitHub Free ne permet pas d'imposer « branche à jour avant merge » sur un dépôt privé : **mettre la PR à jour (bouton _Update branch_) avant de merger** évite de repayer une CI complète.

Autres économies :

- **Brouillons** : une PR en brouillon ne lance aucun job de CI. La CI part au passage en « Ready for review », puis à chaque push. Ouvrir les PR en brouillon pendant le développement évite de payer un run complet à chaque push intermédiaire.
- **Image Docker** : en PR, `docker-pr.yml` ne construit l'image que si la PR touche `Dockerfile`, `.dockerignore`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` ou `patches/`. Sur `main`, `build-push` construit l'image, la contrôle (`scripts/ci/check_image.sh` : pas de root, pas de source `.ts` ni de `.env`, Ghostscript présent) et ne la pousse que si ces contrôles passent.

## Comment une image arrive sur Clever Cloud

Clever Cloud ne déploie pas une image : une application Docker reconstruit le `Dockerfile` qu'on lui pousse par git. `scripts/deploy/clever_push.sh` pousse donc sur l'application un dépôt jetable qui ne contient qu'un `Dockerfile` :

```dockerfile
# web
FROM ghcr.io/goodiz-print/promotionnal-sourcing@sha256:<digest>
ENV PORT=8080 HOST=0.0.0.0

# worker et worker bulk (files choisies par QUEUE_NAMES sur l'application)
FROM ghcr.io/goodiz-print/promotionnal-sourcing@sha256:<digest>
ENV PORT=8080 HOST=0.0.0.0
CMD ["node", "ace", "queue:serve"]
```

La « construction » côté Clever se réduit à tirer l'image. Elle est référencée par **digest** : staging et production exécutent le même binaire. Chaque application porte `CC_DOCKER_LOGIN_SERVER`, `CC_DOCKER_LOGIN_USERNAME` et `CC_DOCKER_LOGIN_PASSWORD` pour tirer l'image privée.

> ⚠️ `clever deploy --tag vX.Y.Z` lancé depuis le dépôt pousserait les sources et ferait **reconstruire** l'image par Clever Cloud. Ne pas l'utiliser.

## Release

1. Merge sur `main`. La CI teste ; `docker.yml` construit `…:<sha>`. Rien n'est déployé.
2. `pnpm deploy:staging` : pose et pousse le tag de pré-version suivant sur le dernier commit de `main` (voir ci-dessous). `staging.yml` pose ce tag sur l'image du commit, lance les migrations de staging, déploie web puis workers, vérifie que `GET /health` annonce ce commit, puis synchronise les réglages de l'index de recherche.
3. Vérification sur staging. Pour corriger : merger le correctif, relancer `pnpm deploy:staging` (`-rc.2`, `-rc.3`…).
4. `pnpm release <fix|feat|major|X.Y.Z>` : tague le dernier commit de `main` et crée la Release GitHub (voir ci-dessous). Pour publier exactement le commit validé en staging : `pnpm release X.Y.Z --commit vX.Y.Z-rc.N`.
5. `release.yml` pose le tag `vX.Y.Z` sur l'image du commit, puis attend l'approbation du job `production`.
6. Sur approbation : migrations, web, worker, vérification que `GET /health` annonce la version déployée, puis synchronisation des réglages de l'index de recherche (`search:sync-settings`).

### Publier une version

```bash
pnpm release fix               # v1.4.0 → v1.4.1 (ou patch)
pnpm release feat              # v1.4.0 → v1.5.0 (ou minor)
pnpm release major             # v1.4.0 → v2.0.0
pnpm release 1.6.0             # un numéro précis
pnpm release fix --commit <sha>  # un autre commit de main que le dernier
pnpm release fix --dry-run     # affiche la version et les notes, ne crée rien
```

`scripts/release.mjs` se lance depuis n'importe quelle branche, ne tague que des commits de `origin/main` et demande confirmation (`--yes` pour la sauter). La Release GitHub (`gh` connecté requis) porte des notes tirées des commits et des fiches `docs/changelog/`. Le passage par le staging est facultatif : le script ne l'exige pas, et les tags `-rc` ne comptent pas dans le calcul de la version.

`release.mjs` et `release_notes.mjs` sont communs à plusieurs dépôts ; les réglages de celui-ci sont dans `scripts/release_config.mjs`.

### Déployer en staging

```bash
pnpm deploy:staging                       # pré-version en cours, sinon dernière version + 1 (patch)
pnpm deploy:staging v1.5.0                # prépare une version précise (ex. mineure)
pnpm deploy:staging --commit <sha>        # un autre commit de main que le dernier
pnpm deploy:staging --dry-run             # affiche le tag sans rien pousser
```

Le script récupère `origin/main` et les tags, calcule le tag (`v1.3.3-rc.1`, puis `-rc.2`… tant que `v1.3.3` n'est pas publiée), demande confirmation (`--yes` pour s'en passer), puis pousse un tag annoté. Il refuse une version déjà en production et un commit qui n'est pas sur `main`. Il ne crée jamais de tag de production.

L'environnement GitHub `staging` doit n'accepter que `main` et les tags `v*-rc.*` (réglage manuel : [`deploiement-clever-setup.md`](deploiement-clever-setup.md) § 5).

Redéployer une pré-version existante : Actions → **Staging** → « Run workflow » avec son tag (ex. `v1.3.3-rc.2`). Un tag `vX.Y.Z` y est refusé.

## Image Docker

Un seul `Dockerfile` (racine) pour l'application web **et** le worker de queue : même image, commande différente.

- Base `node:24.20.0-bookworm-slim` (Node 24 LTS, `engines.node >=24`), pnpm `12.15.0` via corepack (version du champ `packageManager`).
- Étapes : `deps` (toutes les dépendances) → `build` (`node ace build` : TypeScript + bundle Vite/SSR) → `prod-deps` (`pnpm install --prod --frozen-lockfile`) → `runtime` (ni sources TS, ni devDependencies, ni tests, ni pnpm).
- Runtime : Ghostscript (compression PDF), dictionnaires hunspell (voir ci-dessous), utilisateur non root `app` (uid 10001), propriétaire de `/app/tmp` (cache des flux fournisseurs ; le dossier `/app` lui-même appartient à root), `PORT=3333`, `HOST=0.0.0.0` (sur Clever Cloud : `PORT=8080`, le port attendu par la plateforme).
- Aucun secret dans l'image : toutes les variables (voir `.env.example`) viennent de l'environnement d'exécution. L'application refuse de démarrer si une variable obligatoire manque.
- Sondes : `GET /health` (web, 200 si la base répond, 503 sinon) `node ace queue:health` (worker, sortie 1 si des jobs sont en retard ou figés) et `GET /health` du worker lancé par `queue:serve` (sonde de vie, voir ci-dessous). Voir `docs/queue.md`. Rapport détaillé pour la supervision externe : `GET /health/details` avec `HEALTH_TOKEN` (`docs/changelog/2026-11-08-sante-plateforme-admin.md`).

### Construire

```bash
docker build -t app:$(git rev-parse --short HEAD) .
docker image ls app   # taille de l'image
```

`tests/` est exclu du contexte (`.dockerignore`) ; le `Dockerfile` retire donc `bin/test.ts` avant `ace build`.

### Démarrer les processus

Sur Clever Cloud, chaque processus est une application Docker distincte, qui reçoit la même image :

- **Web** : commande par défaut de l'image (`node bin/server.js`), sur `HOST=0.0.0.0`, `PORT=8080`.
- **Worker** : `node ace queue:serve`, soit `queue:work` plus une sonde HTTP `GET /health` sur `PORT`. Clever Cloud exige qu'un conteneur écoute en HTTP, et sa commande ne se change que dans le `Dockerfile`. La sonde ne dit que « le processus tourne » : un backlog ne doit pas faire échouer un déploiement (`node ace queue:health` reste la sonde métier, voir `docs/queue.md`). Les mails, les purges Cellar et la génération des miniatures dépendent du worker.
- **Deux workers** (#333, `docs/queue.md`) : `<préfixe>-worker` (`QUEUE_NAMES=critical,default`, concurrence 10, XS) et `<préfixe>-worker-bulk` (`QUEUE_NAMES=bulk`, concurrence 3, autoscaling Clever entre `WORKER_BULK_MIN_INSTANCES` et `WORKER_BULK_MAX_INSTANCES`). Un import ne retarde plus les mails, et la capacité s'ajoute seulement sur `bulk`. Variables posées par `clever_provision.sh`, tailles dans `scripts/deploy/environments/*.env`.

Les variables d'environnement sont définies par application sur Clever Cloud. `scripts/deploy/clever_provision.sh` recopie les identifiants des add-ons sous les noms attendus par `start/env.ts` : `POSTGRESQL_ADDON_*` vers `DB_*`, `CELLAR_ADDON_*` vers `CELLAR_ENDPOINT`, `CELLAR_ACCESS_KEY_ID` et `CELLAR_SECRET_ACCESS_KEY` (voir `docs/storage.md`).

### Migrations

Lancées **avant** le redémarrage des applications, par la CI, jamais au démarrage de l'image (Clever Cloud n'a pas de hook avant démarrage en Docker). `scripts/deploy/clever_migrate.sh` lit les variables de l'application web sur Clever Cloud, puis lance dans l'image à déployer :

```bash
node ace migration:run --force
node ace queue:migrate   # tables de @adonisjs/queue, voir docs/queue.md
node ace db:seed --files=database/seeders/reference_seeder   # référentiel, voir « Données de la production »
```

Les trois commandes sont idempotentes. Aucun identifiant de base n'est stocké dans GitHub ; la base doit en revanche accepter les connexions des runners GitHub.

Une migration déjà exécutée ne se modifie jamais. Le `down()` ne se lance pas automatiquement.

> ⚠️ **Une migration doit rester compatible avec la version en place.** Les migrations passent avant le redémarrage : pendant quelques minutes, l'ancien code tourne sur le nouveau schéma (et un rollback applicatif y revient). Ajouter une colonne nullable ou une table est sans risque. Supprimer ou renommer une colonne, ou la rendre obligatoire, se fait en **deux releases** : la première cesse de l'utiliser, la suivante la retire.

**Index sur une table écrite en continu** (`products`, `activity_events`…) : un `CREATE INDEX` simple bloque les écritures pendant toute sa construction. La migration se déclare hors transaction (`static disableTransactions = true`) et passe par `createIndexConcurrently` / `createIndexesConcurrently` (`database/concurrent_index.ts`), qui construisent `CONCURRENTLY`, un index après l'autre (chaque construction attend la fin des transactions déjà ouvertes : un import en cours allonge la migration sans bloquer le site) ; le `down()` retire par `dropIndexesConcurrently`. Aucune étape manuelle : la migration tourne dans `clever_migrate.sh` comme les autres. Si elle échoue (délai, conflit), l'index reste **invalide** et la migration n'est pas marquée exécutée ; la relancer suffit, l'index invalide est retiré puis reconstruit. Pour vérifier après coup : `SELECT c.relname FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE NOT i.indisvalid;` doit être vide. Exemple : index des chemins chauds (#335, `1794000000050_add_hot_path_indexes`).

### Vérification après déploiement

L'image porte son commit (`ARG APP_VERSION` du `Dockerfile`, renseigné par `docker.yml`) et `GET /health` le renvoie : `{ "status": "ok", "version": "<sha>" }`. Après le déploiement, la CI attend que `/health` annonce le commit déployé : pendant la bascule, l'ancienne version peut encore répondre. Sans `APP_VERSION` (local, tests), le champ est absent.

**Compression** ([ADR 0008](adr/0008-compression-http-applicative.md)) : l'application compresse elle-même ses réponses texte en brotli ou en gzip. Le proxy Clever Cloud n'en fait rien. Vérifier avec un `GET`, pas un `HEAD` (`curl -I`), car les requêtes `HEAD` ne sont jamais compressées :

```sh
curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip, br' https://ps-staging.cleverapps.io/fr | grep -i content-encoding
# content-encoding: br
```

Les logs de build Clever ne sont pas recopiés dans GitHub Actions (`clever deploy --quiet`) : Clever passe les variables de l'application au build, et il n'est pas établi que ses logs ne les affichent pas. En cas d'échec, les lire dans la console Clever ou avec `clever logs --app <id>`.

### Référentiel du catalogue

Le seeder de référence, joué après les migrations, charge les attributs et les filtres par catégorie (`docs/catalogue-filters.md`). Deux variables optionnelles le règlent :

| Variable                      | Production                | Staging |
| ----------------------------- | ------------------------- | ------- |
| `CATALOGUE_REFERENTIAL_SCOPE` | absente (`reviewed`)      | `all`   |
| `CATALOGUE_REFERENTIAL_MODE`  | absente (`authoritative`) | absente |

Le staging tourne en `NODE_ENV=production` : sans la variable, il ne chargerait que le référentiel de la production. À poser une fois, à la main, sur l'application web (c'est elle qui joue les migrations et le seeder) :

```bash
clever env set CATALOGUE_REFERENTIAL_SCOPE all --app <app_id_web_staging>
```

`scripts/deploy/clever_provision.sh` rappelle cette commande. Le référentiel complet arrive au déploiement suivant. En production, la portée `reviewed` ne retient que le référentiel déjà en place : seul le code part avec la release.

### Réglages de l'index de recherche

Dernière étape de `deploy.yml`, après les workers et la vérification de version : la CI lance dans l'image déployée, avec les variables de l'application web,

```bash
node ace search:sync-settings
```

La commande réapplique les réglages de l'index produits (attributs filtrables dont le motif `attributes.*`, synonymes, embedders — voir `docs/search.md`) et attend la tâche Meilisearch. **Aucune réindexation** : les documents ne sont pas touchés. Idempotente ; sans effet (avertissement, sortie 0) si `MEILISEARCH_HOST` est absent, et sans effet si l'index n'existe pas encore. Si Meilisearch refuse les réglages ou est injoignable, elle sort en échec et le déploiement passe au rouge : les applications sont déjà redémarrées et servent la nouvelle version, seuls les réglages restent ceux d'avant. Corriger, puis la relancer à la main :

```bash
scripts/deploy/clever_exec.sh --app <app_id_web> --image <ref> -- 'node ace search:sync-settings'
```

### Commandes à lancer une fois après un déploiement

Certaines releases demandent une commande ponctuelle, **après** le redémarrage des applications (dans l'image déployée, avec les variables de l'application web) :

```bash
scripts/deploy/clever_exec.sh --app <app_id_web> --image <ref> -- '<commande>'
```

- **Visibilité publique stockée** (#337, migration `1794000000055`) : `node ace product:refresh-visibility`. La migration calcule `products.is_publicly_visible` avant le redémarrage, mais l'ancien code, qui tourne encore quelques minutes, ne maintient pas la colonne : un produit créé, modéré ou dépublié pendant cette fenêtre garderait une valeur périmée. La commande recalcule tout le catalogue par lots, n'écrit que les valeurs périmées et réindexe les produits corrigés. Idempotente : la relancer ne change rien. Elle sert aussi de filet de sécurité après une écriture SQL à la main dans `products`, `suppliers`, `organizations` ou `moderation_decisions`.
- **Recherche produit admin** (#340) : `node ace search:reindex-admin`. Construit l'index Meilisearch du back-office ; d'ici là, la recherche reste servie par PostgreSQL.

Sur le staging, `clever_seed.sh` les enchaîne aussi (voir « Données du staging »).

### Dictionnaires hunspell (#84)

Installés dans `/usr/share/hunspell` : bg, bs, cs, hr, is, lv, pl, sk, sl, uk (`hunspell-xx`) et et (`myspell-et`). **Non disponibles dans Debian bookworm : mk, mt, sq** (repli `simple`).

> ⚠️ PostgreSQL lit ses dictionnaires (`.dict` / `.affix`) dans `$SHAREDIR/tsearch_data` **sur le serveur de base**, pas dans le conteneur applicatif. Sur la base managée Clever Cloud, ces fichiers de l'image n'ont aucun effet sur la recherche plein texte. À confirmer auprès du support : dépôt possible côté serveur ou repli sur `simple`.

## Meilisearch (#112)

Moteur de recherche hybride, distinct de l'application web. Hébergement : **Meilisearch Cloud** par défaut — voir [ADR 0004](adr/0004-maintien-meilisearch-hebergement.md). Une application Docker Clever Cloud n'a **pas de volume persistant** (documentation Clever, novembre 2026) : l'index et le modèle y seraient perdus à chaque redémarrage.

- Image officielle `getmeili/meilisearch`, version épinglée (jamais `latest`).
- Données sur un volume persistant, donc hors application Docker Clever Cloud.
- Sauvegarde : snapshot Meilisearch planifié, copié hors de la plateforme.
- Clé master et clé API de l'application : variables `MEILISEARCH_HOST` et `MEILISEARCH_API_KEY`, validées dans `start/env.ts`, documentées dans `.env.example`. Jamais dans l'image.
- Sonde : `GET /health` sur le port du moteur.
- **Modèle d'embeddings (défaut `huggingface`)** : Meilisearch télécharge le modèle (~1 Go pour `multilingual-e5-base`) depuis Hugging Face au premier usage, puis le garde sur son volume — l'instance doit pouvoir joindre Hugging Face en sortie et garder ses données entre redéploiements, sinon le modèle est retéléchargé. Il calcule aussi les vecteurs sur son CPU : prévoir plus que l'instance Docker M (4 Go), à dimensionner par la mesure (`node ace search:reindex`, puis `search:evaluate`). Un provider API (`AI_PROVIDER=mistral`) évite ce dimensionnement, au prix d'une clé et d'un coût par token.
- Source de vérité : PostgreSQL. Un index corrompu ou perdu se reconstruit par réindexation complète (commande dédiée, rejouable), sans perte de données.
- Deux index par environnement : `products_<NODE_ENV>` (catalogue public, `search:reindex`) et `admin_products_<NODE_ENV>` (recherche produit du back-office, #340, `search:reindex-admin`, sans vecteurs : quelques secondes). Tant que l'index admin n'existe pas, la recherche du back-office reste servie par PostgreSQL.
- Les mises à jour de version Meilisearch passent par une réindexation si la release l'exige : la noter dans le changelog.

#### Dimensionnement de l'instance Meilisearch

Meilisearch tourne sur une **instance dédiée** : l'inférence ne concurrence ni le web ni le worker, et si l'instance sature le catalogue retombe sur la recherche PostgreSQL. Ces chiffres sont des **points de départ estimés, non mesurés** — à confirmer par un vrai `search:reindex` en observant mémoire et CPU.

| Modèle (`HF_EMBED_MODEL`)                | Usage                           | Point de départ                 |
| ---------------------------------------- | ------------------------------- | ------------------------------- |
| `intfloat/multilingual-e5-base` (défaut) | Qualité multilingue             | ~4 Go de RAM, 2 vCPU (flavor L) |
| `intfloat/multilingual-e5-small`         | Si le CPU ou la RAM pèsent trop | Plus petit (flavor M à valider) |
| `AI_PROVIDER=mistral` (REST)             | Aucun calcul local              | Dimensionner pour l'index seul  |

- **CPU, sans GPU** : l'indexation initiale et chaque modification de fiche calculent des vecteurs ; chaque recherche calcule celui de la requête (quelques dizaines à centaines de ms selon le CPU).
- **Volume persistant obligatoire** pour le modèle (~1 Go) : sans lui, il est retéléchargé à chaque redéploiement, avec un démarrage à froid lent.
- **Sortie réseau vers Hugging Face** à ouvrir pour cette instance seulement.
- **Changer de modèle** change les vecteurs : réindexer (`node ace search:reindex`) puis rejouer `search:evaluate`.
- Vérifier après déploiement : mémoire stable après le premier `search:reindex`, latence de recherche, et `search:evaluate` au vert.

### Développement local

Le service `meilisearch` du `docker-compose.yml` démarre avec les autres services de dev (sans profil) :

```bash
docker compose up -d
```

`pnpm dev:all` le démarre également, avec Postgres, S3, le worker et le serveur.

Sonde : <http://localhost:7700/health> (`{"status":"available"}`). La clé master vient de `MEILI_MASTER_KEY` dans `.env` (voir `.env.example`) ; données dans le volume `promotionnal-sourcing_meili_data`.

## Temps réel (Transmit)

Avec plusieurs instances web, définir **`TRANSMIT_TRANSPORT=postgres`** sur chacune
(staging et production) : sans cela, une notification n'atteint que les navigateurs
connectés à l'instance qui l'a créée. Le transport relaie par `LISTEN` / `NOTIFY` sur la
base PostgreSQL existante (détails : [`entites-transverses.md`](entites-transverses.md)).

- **Connexions** : +2 par instance web (écoute dédiée + une connexion de publication),
  à compter dans la limite de connexions de la base managée. Le worker n'en ouvre aucune.
- **À valider sur Clever Cloud** (non testé en conditions réelles) : que la connexion
  d'écoute survive aux coupures idle de la plateforme (le transport se reconnecte seul et
  le loggue), et qu'aucun pooler en mode transaction n'est placé devant la base.
- Sans la variable (dev, tests, instance unique), le transport reste en mémoire.

## Base de données

- Version : PostgreSQL 18 (Clever Cloud).
- Extensions `vector` (pgvector), `pg_trgm` et `unaccent` : à activer via le support Clever Cloud. Ne pas exécuter `CREATE EXTENSION` sans accord du support.
- Sauvegardes quotidiennes incluses, rétention 7 jours. Restauration à un instant donné (pgBackRest) disponible sur demande, à activer si le catalogue devient critique.
- Réplication Leader-Follower : sur demande, non prévue au lancement.

### Pool de connexions PostgreSQL (#346)

Chaque **processus** (instance web, instance de worker, commande ace) a son propre pool knex, réglé par variables d'environnement (`config/database.ts`, validées par `start/env.ts`) :

| Variable                     | Défaut | Rôle                                                                                         |
| ---------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| `DB_POOL_MIN`                | 0      | Connexions gardées ouvertes au repos. `0` : un processus inactif rend toutes ses connexions. |
| `DB_POOL_MAX`                | 10     | Plafond de connexions simultanées du processus.                                              |
| `DB_POOL_ACQUIRE_TIMEOUT_MS` | 10000  | Attente d'une connexion libre ; au-delà, la requête échoue (`Knex: Timeout acquiring…`).     |
| `DB_POOL_IDLE_TIMEOUT_MS`    | 30000  | Une connexion au-delà de `min` inutilisée depuis ce délai est fermée.                        |

Une valeur invalide (négative, décimale, `DB_POOL_MAX=0`, `DB_POOL_MIN` > `DB_POOL_MAX`) fait échouer le démarrage. Les défauts conviennent à un processus seul (dev, staging à une instance) ; ils gardent le plafond de 10 de knex et ne retiennent aucune connexion au repos.

**Règle de calcul.** Toutes les applications partagent la même base. Il faut, au pire moment :

```text
Σ par application ( instances max × (DB_POOL_MAX + connexions hors pool) )
  + connexions de l'application la plus gourmande        ← déploiement
  + 1 migration (clever_migrate.sh, une connexion utilisée)
  + 5 de marge (psql, support, sauvegardes)
  ≤ max_connections du plan − superuser_reserved_connections
```

- **Connexions hors pool** : 2 par instance web avec `TRANSMIT_TRANSPORT=postgres` (écoute `LISTEN` + publication, cf. `docs/entites-transverses.md`), 0 sinon et 0 pour les workers.
- **Déploiement** : Clever Cloud démarre les nouvelles instances avant d'arrêter les anciennes ; les deux générations coexistent quelques instants. Les applications sont déployées l'une après l'autre (web, worker, worker bulk) : on compte en double la seule application qui ouvre le plus de connexions (toutes ses instances).
- **Worker** : un job en cours tient au plus une connexion à la fois (deux s'il ouvre une transaction et lance une requête hors de celle-ci) ; le driver de queue en prend une pour réserver les jobs. `DB_POOL_MAX = QUEUE_CONCURRENCY + 2` évite qu'un job attende une connexion.
- **Web** : 10 par instance suffit tant que `HTTP_SLOW_REQUEST_MS` (#345) ne signale pas d'attentes ; une erreur `Timeout acquiring a connection` dans les logs signale un pool trop petit (ou des requêtes trop lentes).

**Valeurs recommandées** (à poser avec `clever env set --app <id> DB_POOL_MAX <n>` ; pas encore posées par `scripts/deploy/clever_provision.sh`) :

| Application                      | `QUEUE_CONCURRENCY` | `DB_POOL_MIN` | `DB_POOL_MAX` | Staging (instances → connexions) | Production (instances → connexions) |
| -------------------------------- | ------------------- | ------------- | ------------- | -------------------------------- | ----------------------------------- |
| web                              | —                   | 2             | 10            | 1 → 10 (12 avec Transmit pg)     | 2 → 2 × (10 + 2) = 24               |
| worker (`critical,default`)      | 10                  | 0             | 12            | 1 → 12                           | 1 → 12                              |
| worker bulk (`bulk`)             | 3                   | 0             | 5             | 1 → 5                            | 2 max (autoscaling) → 10            |
| Déploiement + migration + marge  | —                   | —             | —             | 12 + 1 + 5 = 18                  | 24 (web) + 1 + 5 = 30               |
| **Total à comparer à la limite** |                     |               |               | **47** (45 sans Transmit pg)     | **76**                              |

`DB_POOL_MIN=2` sur le web garde deux connexions chaudes (pas de poignée de main TLS à la première requête après un temps mort) ; les workers restent à 0 pour rendre leurs connexions entre deux rafales. Un seul worker qui sert les trois files (avant `CLEVER_APP_WORKER_BULK`) : `DB_POOL_MAX = QUEUE_CONCURRENCY + 2` aussi.

> **À vérifier** : la limite `max_connections` des plans PostgreSQL Clever Cloud (`xs_sml` en staging, `s_big` en production, cf. `scripts/deploy/environments/`) n'est pas connue ici. La lire sur la base, avec les identifiants de l'add-on :
>
> ```sql
> SHOW max_connections;
> SHOW superuser_reserved_connections;
> SELECT count(*) FROM pg_stat_activity WHERE datname = current_database();  -- connexions ouvertes
> ```
>
> Si le total dépasse la limite : baisser d'abord `DB_POOL_MAX` des workers (et leur `QUEUE_CONCURRENCY` avec), puis du web ; ou monter de plan. Augmenter le nombre d'instances (web, plafond d'autoscaling du worker bulk) impose de refaire ce calcul.

## Store de session (#349)

- Valeur en staging et en production : `SESSION_DRIVER=cookie`, posée par `scripts/deploy/clever_provision.sh`.
- Pourquoi : la session est chiffrée dans le cookie `ps_session`. Aucune requête en base n'est faite pour la lire ou l'écrire, et toutes les instances web peuvent la lire sans stockage partagé.
- Le store `database` n'est pas utilisable en l'état : aucune migration ne crée la table `sessions`, et chaque page ajouterait une lecture, souvent une écriture, en base.
- Limite : au-delà de 4 Ko, les données de session sont tronquées **sans erreur** ([doc AdonisJS](https://docs.adonisjs.com/guides/basics/session)). Ne mettre en session que des données courtes : messages flash, identifiant de l'organisation courante. Attention aux formulaires volumineux (longues descriptions produit) : en cas d'erreur de validation, les valeurs saisies repassent par la session.
- Si la session doit un jour contenir plus de données, passer à `redis` (add-on Clever Cloud à ajouter, avec `@adonisjs/redis`) plutôt qu'à `database`.
- `memory` est réservé aux tests (`.env.test`).

## Mesurer les performances (#345)

À regarder **avant** d'optimiser : ces chiffres servent à prioriser les issues de perf.

### Durée des requêtes HTTP

Le middleware `RequestTimingMiddleware` (premier de `server.use`, `start/kernel.ts`) logue chaque requête routée avec le logger Adonis, en JSON sur la sortie standard en production :

```text
{"level":30,"request_id":"…","method":"GET","route":"products.show","status":200,"durationMs":182.4,"msg":"http request"}
```

- `route` est le **nom** de la route (à défaut son motif, `/__transmit/events`), jamais l'URL : les requêtes d'une même page se regroupent, sans identifiant ni querystring dans les logs. `null` pour une requête qui n'a atteint aucune route (fichier statique, 404).
- Niveau `info` (`"level":30`) sous le seuil, `warn` (`"level":40`) à partir de **`HTTP_SLOW_REQUEST_MS`** (défaut 1000 ms). Les fichiers statiques ne sont logués que s'ils dépassent le seuil.
- Les lignes `info` n'apparaissent qu'avec `LOG_LEVEL=info` (ou plus bavard) ; les `warn` restent visibles avec `LOG_LEVEL=warn`.
- La durée couvre middlewares, controller et rendu Inertia/SSR ; pas l'écriture du corps de la réponse, donc ni sa compression brotli/gzip (#332) ni le flux SSE de Transmit, qui reste ouvert.
- **`HTTP_SERVER_TIMING=true`** ajoute l'en-tête `Server-Timing: app;desc="Application";dur=…` (onglet Réseau → Timing des DevTools). Éteint par défaut : il expose la durée de traitement à tout client. À activer sur le staging, ou ponctuellement en production.

Lire ces logs (CLI Clever, application **web**) :

```sh
# Requêtes lentes de la dernière heure
clever logs --app <id> --since 1h | grep '"msg":"http request"' | grep '"level":40'

# Par route : nombre de requêtes, durée moyenne et maximale (jq)
clever logs --app <id> --since 1h | grep -o '{.*"msg":"http request".*}' \
  | jq -s 'group_by(.route) | map({route: .[0].route, n: length,
      avg: (map(.durationMs) | add / length | floor), max: (map(.durationMs) | max)})
      | sort_by(-.avg)'
```

Le `request_id` d'une ligne lente permet de retrouver les autres logs de la même requête.

### Requêtes SQL lentes (PostgreSQL Clever Cloud)

En développement, Lucid affiche déjà chaque requête (`debug: app.inDev`, `config/database.ts`). En production, deux réglages côté base, **à demander ou confirmer auprès du support Clever Cloud** (non testés en conditions réelles, même règle que pour `CREATE EXTENSION` ci-dessus) :

1. **`log_min_duration_statement = 200`** (ms) : PostgreSQL écrit dans ses logs serveur chaque requête plus lente que le seuil, avec sa durée. C'est un paramètre réservé au superutilisateur : l'utilisateur de l'add-on ne peut en général pas exécuter `ALTER DATABASE <base> SET log_min_duration_statement = 200;` lui-même (sauf `GRANT SET ON PARAMETER`, PostgreSQL 15+). Demander au support de le poser sur l'instance, **et comment lire les logs serveur de la base** : `clever logs` ne montre que ceux des applications. Ces logs contiennent le texte des requêtes, valeurs comprises (e-mails, noms) : même confidentialité que la base.
2. **`pg_stat_statements`** : figure dans les extensions par défaut des bases PostgreSQL Clever Cloud. Il agrège par requête normalisée (sans valeurs) le nombre d'appels et le temps total, ce qui permet de classer les requêtes par coût global, et pas seulement les plus lentes une à une. Vérifier sa présence, puis lire le classement avec `psql` (identifiants de l'add-on) :

   ```sql
   SELECT extname FROM pg_extension WHERE extname = 'pg_stat_statements';

   SELECT calls,
          round(total_exec_time) AS total_ms,
          round(mean_exec_time, 1) AS mean_ms,
          left(query, 120) AS query
   FROM pg_stat_statements
   ORDER BY total_exec_time DESC
   LIMIT 20;
   ```

   Absente : demander son activation au support (elle exige `shared_preload_libraries` côté serveur). `SELECT pg_stat_statements_reset();` (si autorisé) remet les compteurs à zéro avant de mesurer l'effet d'une optimisation.

## Données du staging

Le staging sert aux tests utilisateurs. Sa base se peuple avec le workflow manuel **Seed staging** (Actions → Seed staging → Run workflow, `.github/workflows/seed-staging.yml`). Le workflow vise toujours l'environnement GitHub `staging`, jamais la production. Il tourne dans l'image servie par le staging (version lue sur `GET /health`) et dans le même groupe de concurrence que ses déploiements. Il lance `scripts/deploy/clever_seed.sh`, qui exécute dans un seul conteneur la commande `node ace staging:seed`. Celle-ci enchaîne :

Le référentiel (rôles, catégories…) arrive déjà avec chaque déploiement ; ce workflow ajoute la démo, les catalogues et les comptes de test.

1. `node ace db:seed --files=database/seeders/main_seeder` : référentiel, catalogue fictif, comptes de démo (sauf si l'input `demo` est décoché). Sans `--files`, `db:seed` exécuterait chaque seeder isolément, dans le désordre ;
2. `node ace supplier:import <fournisseur> --full --force` : catalogues réels (input `catalogue` : `full`, `limit:200` ou `none` ; input `supplier` : `all` par défaut, ou un seul connecteur parmi `pfconcept`, `passot`, `inspirion`, `makito`, `midocean`) ;
3. `node ace db:seed --files=database/seeders/staging_account_seeder` : comptes de test ;
4. `node ace product:refresh-visibility` : recalcul de la visibilité publique stockée des produits (#337), filet de sécurité avant la réindexation ;
5. `node ace search:reindex` puis `node ace search:reindex-admin` (index de recherche du back-office, #340) : sans effet si `MEILISEARCH_HOST` est absent.

Les options sont validées avant la première étape. Un import en échec n'arrête pas les étapes suivantes, mais le run finit en échec. Tout est relançable, sans doublon. Le script, comme la commande en production, refuse une application dont l'`APP_URL` ne contient pas `staging`.

Les fournisseurs s'importent l'un après l'autre, PF Concept en dernier (son catalogue complet est le plus long), et le job s'arrête au bout de 6 h. Pour un catalogue complet, lancer un run par fournisseur (input `supplier`). Commandes, options et lancement depuis un terminal : [`seed-staging.md`](seed-staging.md).

**Variables à définir sur l'application web du staging** (lues au lancement, jamais dans GitHub) :

- `SEED_DEMO_PASSWORD` : mot de passe commun de tous les comptes, 12 caractères minimum. Sans elle, le seed échoue en production ;
- `SEED_ADMIN_EMAILS` : e-mails des admins nominatifs, séparés par des virgules. Sans elle, aucun compte de test n'est créé ;
- les identifiants des flux fournisseurs (`PFCONCEPT_FEED_CODE`, `PASSOT_API_KEY`, `INSPIRION_API_KEY`, `MAKITO_EMAIL`, `MAKITO_PASSWORD`, `MIDOCEAN_API_KEY`, voir [`supplier-feeds.md`](supplier-feeds.md)). Un connecteur sans identifiant est ignoré.

**Comptes créés**, tous avec `SEED_DEMO_PASSWORD` :

| Compte                                                        | Rôle                                                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin@`, `fournisseur@`, `agence@promotionnal-sourcing.test` | Comptes de démo (`DevUserSeeder`)                                                                                                                 |
| E-mails de `SEED_ADMIN_EMAILS`                                | Admins plateforme nominatifs, sans organisation                                                                                                   |
| `fournisseur-<slug>@promotionnal-sourcing.test`               | Owner de l'organisation `<slug>-org`, qui porte la fiche importée `<slug>` (`pf-concept`, `passot-innovation`, `inspirion`, `makito`, `midocean`) |
| `agence-1@` à `agence-5@promotionnal-sourcing.test`           | Owner de l'organisation acheteuse `agence-test-<n>`                                                                                               |

À savoir :

- **Rattachement direct** : une fiche importée sans organisation n'est pas publiée (#240). Le seeder la rattache à son fournisseur fictif sans passer par `AdminSupplierLinkService`, donc sans traduction IA (le catalogue reste en français) et sans journal d'audit. Une fiche déjà rattachée n'est pas touchée. Ne jamais lancer ce seeder en production.
- **Prix nets réels** : les catalogues importés portent les prix nets confidentiels du compte, et les testeurs les voient.
- **Volume** : surveiller l'espace de la base `xs_sml` après un import complet, ainsi que le coût des embeddings à la réindexation.
- **Les domaines `.test` ne reçoivent pas de mail** : pas de réinitialisation de mot de passe possible pour les comptes fictifs.

## Données de la production

La production ne reçoit **que le référentiel** (`database/seeders/reference_seeder.ts`) : rôles et permissions (sans eux, aucune organisation ne peut être créée à l'inscription), arbre des catégories, attributs, labels, techniques de marquage. Il est appliqué à **chaque déploiement**, staging comme production, juste après les migrations (`clever_migrate.sh`). Il est idempotent et additif : un rôle, une permission ou une catégorie ajoutés au code arrivent avec la release suivante.

- Jamais de `MainSeeder`, de `db:seed` sans `--files` ni de `clever_seed.sh` en production : comptes fictifs, produits de démo, fiches rattachées sans l'accord des fournisseurs (#240). `DevUserSeeder` refuse d'ailleurs de tourner en production sans `SEED_DEMO_PASSWORD`.
- `MainSeeder` = `ReferenceSeeder` + démo (`DevUserSeeder`, `SupplierSeeder`, `DemoCategorySeeder`, `ProductSeeder`). Une nouvelle donnée de référence va dans `ReferenceSeeder`, une donnée fictive dans la partie démo.

### Admins plateforme

Le rôle d'admin ne s'attribue depuis aucun écran. Pour créer un admin, la personne **s'inscrit normalement**, puis on lance le workflow **Admin plateforme** (Actions → Admin plateforme → Run workflow, `.github/workflows/admin-grant.yml`) avec l'environnement, son e-mail et `grant` (`revoke` pour retirer le rôle). En production, le job attend l'approbation de l'environnement GitHub `production`. Il lance `node ace admin:grant <email>` dans l'image déployée, et échoue si aucun compte n'a cet e-mail.

L'e-mail est validé avant usage et passé par variable d'environnement (pas d'injection shell). Il reste visible dans les paramètres du run GitHub.

## Rollback

Actions → **Release** → « Run workflow », avec le tag à remettre en production (ex. `v1.3.2`). Le workflow reprend l'image déjà publiée sous ce tag et la redéploie après approbation, sans reconstruction.

Les migrations ne sont pas annulées : si la release contenait une migration destructive, le rollback applicatif ne suffit pas.

## Mails entrants (#223)

Clever Cloud n'ouvre pas de port 25 entrant : les réponses des fournisseurs sont reçues par Resend, qui appelle `POST /webhooks/inbound-mail` (ADR 0005, `docs/mail.md`).

Par environnement :

1. Ajouter le sous-domaine relais (`reply.<domaine>`) dans Resend, activer la réception, poser chez le registrar l'enregistrement MX affiché par le tableau de bord. Le domaine principal garde ses MX.
2. Créer dans Resend un webhook sur l'événement `email.received`, vers `https://<application>/webhooks/inbound-mail`.
3. Définir `INBOUND_MAIL_PROVIDER=resend`, `INBOUND_MAIL_DOMAIN`, `INBOUND_MAIL_SIGNING_KEY` (secret du webhook) et `INBOUND_MAIL_API_KEY` sur les applications **web et worker**.
4. Répondre à un mail de demande depuis une messagerie, puis contrôler la ligne dans `inbound_mails`.

Utiliser un sous-domaine et un webhook distincts pour le staging et la production.

## Secrets

- **Environnements GitHub** `staging` et `production` : secrets `CLEVER_TOKEN` et `CLEVER_SECRET` (un utilisateur Clever de CI), variables `CLEVER_APP_WEB`, `CLEVER_APP_WORKER`, `CLEVER_APP_WORKER_BULK` et `APP_URL`. Sans `CLEVER_APP_WORKER_BULK`, le déploiement saute le worker bulk. `production` exige un relecteur.
- **Variables Clever Cloud** : une liste par application (web, worker, worker bulk), jamais committée. `APP_KEY` est générée par `clever_provision.sh`, identique sur les trois.
- **Registre** : `CC_DOCKER_LOGIN_PASSWORD` est un jeton GitHub `read:packages`, à renouveler avant expiration (sinon les déploiements échouent au tirage de l'image).
- `.env` local : jamais committé.
