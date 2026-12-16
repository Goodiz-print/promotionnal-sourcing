# Peupler le staging : commandes et options

Cette page dit comment lancer le seed du staging : démo, catalogues réels des fournisseurs, comptes de test et réindexation. Le contexte est dans [`deploiement.md` § Données du staging](deploiement.md#données-du-staging). Les options de l'import fournisseur sont détaillées dans [`supplier-feeds.md`](supplier-feeds.md).

Il y a deux façons de lancer le seed :

| Méthode                            | Où ça tourne  | Limite de durée | Protégé des déploiements             |
| ---------------------------------- | ------------- | --------------- | ------------------------------------ |
| Workflow **Seed staging** (GitHub) | Runner GitHub | 6 h             | Oui (groupe `deploy-staging`)        |
| Scripts lancés depuis un terminal  | Ta machine    | Aucune          | Non : ne pas déployer pendant le run |

Les deux lancent le même script, `scripts/deploy/clever_seed.sh`, dans l'image servie par le staging, avec les variables de l'application web Clever Cloud. Ce script lance une seule commande, `node ace staging:seed` (§ 3), dans un seul conteneur. Tout est relançable sans doublon.

> ⚠️ Staging uniquement. Les scripts refusent une application dont l'`APP_URL` ne contient pas `staging`. Ne jamais seeder la production ([`deploiement.md` § Données de la production](deploiement.md#données-de-la-production)).

## 1. Le workflow GitHub

### Depuis l'interface

Actions → **Seed staging** → Run workflow. Choisis la branche (« Use workflow from »), puis remplis les inputs :

| Input       | Valeurs                                                         | Défaut | Effet                                                                                 |
| ----------- | --------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------- |
| `catalogue` | `full`, `limit:200`, `none`                                     | `full` | Catalogue entier, 200 produits par fournisseur, ou aucun import                       |
| `supplier`  | `all`, `pfconcept`, `passot`, `inspirion`, `makito`, `midocean` | `all`  | Tous les fournisseurs l'un après l'autre, ou un seul                                  |
| `exclude`   | liste séparée par des virgules (ex. `pfconcept,makito`)         | vide   | Avec `supplier=all` : fournisseurs à ne pas importer. Refusé avec un seul fournisseur |
| `demo`      | coché / décoché                                                 | coché  | Rejoue `MainSeeder` (rôles, catalogue fictif, comptes de démo) avant l'import         |

### Depuis un terminal, avec `gh`

Il faut le [CLI GitHub](https://cli.github.com/) connecté (`gh auth login`) et le droit de lancer des workflows sur le dépôt.

Import complet de MidOcean seul, sans rejouer la démo :

```bash
gh workflow run seed-staging.yml -f supplier=midocean -f catalogue=full -f demo=false
```

Les 5 fournisseurs, limités à 200 produits chacun :

```bash
gh workflow run seed-staging.yml -f supplier=all -f catalogue=limit:200 -f demo=true
```

Tous les fournisseurs sauf PF Concept et Makito :

```bash
gh workflow run seed-staging.yml -f supplier=all -f exclude=pfconcept,makito -f catalogue=full -f demo=false
```

Comptes de test et réindexation seulement, sans import :

```bash
gh workflow run seed-staging.yml -f catalogue=none -f demo=false
```

Depuis une autre branche que la branche par défaut, ajoute `--ref <branche>`. GitHub lit les inputs dans le fichier du workflow de cette branche : tant qu'une branche qui ajoute un input n'est pas mergée, lance-la avec `--ref`, sinon `gh` répond `Unexpected inputs provided`. Par exemple :

```bash
gh workflow run seed-staging.yml --ref claude/peaceful-cannon-9o06pp -f supplier=all -f exclude=pfconcept -f catalogue=full -f demo=false
```

Pour suivre le run :

```bash
gh run watch
```

Les inputs omis prennent leur valeur par défaut.

### Catalogue complet : un run par fournisseur

Avec `supplier=all`, les fournisseurs s'importent l'un après l'autre, dans cet ordre : `passot`, `inspirion`, `makito`, `midocean`, puis `pfconcept`. PF Concept passe en dernier : son catalogue complet a dépassé à lui seul 3 h le 15/12/2026, et MidOcean, alors importé après lui, n'a jamais été atteint. S'il dépasse encore le délai, seul PF Concept reste incomplet. Pour écarter un fournisseur d'un run, utilise `exclude`. Pour un import complet garanti, lance un run par fournisseur. Le premier run garde `demo` coché, les suivants le décochent :

```bash
gh workflow run seed-staging.yml -f supplier=pfconcept -f catalogue=full -f demo=true
```

```bash
gh workflow run seed-staging.yml -f supplier=midocean -f catalogue=full -f demo=false
```

Les runs se mettent en file dans le groupe de concurrence `deploy-staging` et s'exécutent l'un après l'autre, sans annulation.

## 2. Les scripts depuis un terminal

### Prérequis

- Docker, `jq`, `curl` ;
- [clever-tools](https://www.clever-cloud.com/developers/doc/cli/), connecté avec `clever login` (ou les variables `CLEVER_TOKEN` et `CLEVER_SECRET`) et un accès à l'application web du staging ;
- un accès à l'image privée sur ghcr.io : `docker login ghcr.io`, avec un jeton GitHub qui a le scope `read:packages` ;
- l'id de l'application web du staging (`app_…`), visible dans la console Clever Cloud ou dans la variable GitHub `CLEVER_APP_WEB` de l'environnement `staging`.

Lance les commandes depuis la racine du dépôt.

### Étape 1 : trouver l'image déployée

`deployed_image.sh <app_url> <owner/nom>` lit la version annoncée par `GET <app_url>/health` et affiche le tag GHCR correspondant. Le code de cette image correspond au schéma de la base.

```bash
image="$(scripts/deploy/deployed_image.sh https://ps-staging.cleverapps.io/ goodiz-print/promotionnal-sourcing)"
```

### Étape 2 : lancer le seed

`clever_seed.sh --app <app_id_web> --image <ref> [options]` enchaîne les étapes du seed et vise toujours l'application web du staging.

| Option                              | Défaut | Effet                                                                                                       |
| ----------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------- |
| `--app <app_id>`                    | —      | Obligatoire. Application Clever Cloud dont on lit les variables (base, clés des flux…)                      |
| `--image <ref>`                     | —      | Obligatoire. Image Docker dans laquelle tournent les commandes                                              |
| `--catalogue full\|limit:<n>\|none` | `full` | Catalogue entier, `<n>` produits par fournisseur (entier positif), ou aucun import                          |
| `--supplier <clé>`                  | `all`  | `all`, `pfconcept`, `passot`, `inspirion`, `makito` ou `midocean`                                           |
| `--exclude <clé>,<clé>…`            | —      | Avec `--supplier all` : fournisseurs à ne pas importer. Refusé avec un seul fournisseur ou une clé inconnue |
| `--skip-demo`                       | —      | Ne rejoue pas `MainSeeder`                                                                                  |
| `--dry-run`                         | —      | Affiche les commandes sans rien lancer, sans lire les variables ni contacter Clever Cloud                   |
| `-h`, `--help`                      | —      | Affiche l'aide                                                                                              |

Le script traduit ses options en une seule commande, lancée dans l'image : `node ace staging:seed --catalogue=… --supplier=… [--except=…] [--skip-demo]`. C'est elle qui valide les options et enchaîne les étapes (§ 3). Avec `--dry-run`, le script affiche cette commande.

Exemples, à essayer d'abord avec `--dry-run` :

```bash
scripts/deploy/clever_seed.sh --app <app_id_web_staging> --image "$image" --supplier midocean --skip-demo --dry-run
```

Catalogue MidOcean complet, sans la démo :

```bash
scripts/deploy/clever_seed.sh --app <app_id_web_staging> --image "$image" --supplier midocean --skip-demo
```

Tous les catalogues complets sauf PF Concept et Makito :

```bash
scripts/deploy/clever_seed.sh --app <app_id_web_staging> --image "$image" --exclude pfconcept,makito --skip-demo
```

50 produits de chaque fournisseur, démo comprise :

```bash
scripts/deploy/clever_seed.sh --app <app_id_web_staging> --image "$image" --catalogue limit:50
```

Comptes de test, visibilité et réindexation seulement :

```bash
scripts/deploy/clever_seed.sh --app <app_id_web_staging> --image "$image" --catalogue none --skip-demo
```

Le terminal doit rester ouvert jusqu'à la fin. Pour un import de plusieurs heures, utilise `tmux` ou `screen`.

### Commande sur mesure : `clever_exec.sh`

`clever_seed.sh` ne transmet pas toutes les options de `supplier:import` : `--supplier` et `--exclude` deviennent l'argument et `--except`, mais pas `--refresh`, `--skip-images`, `--skip-documents`, `--locale`, `--allow-mass-deactivation`…. Pour une commande précise, `clever_exec.sh` lance n'importe quelle commande ace dans l'image, avec les variables de l'application :

```
clever_exec.sh --app <app_id> --image <ref> [--require-url <motif>] [--keep-going] [--dry-run] -- '<commande 1>' ['<commande 2>' …]
```

| Option                  | Effet                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `--require-url <motif>` | Refuse si l'`APP_URL` de l'application ne contient pas `<motif>`. Toujours passer `staging` |
| `--keep-going`          | Une commande en échec n'arrête pas les suivantes ; sortie 1 à la fin                        |
| `--dry-run`             | Affiche les commandes sans les lancer                                                       |

Chaque commande est un seul argument entre guillemets. Les mots y sont séparés par des espaces : pas de valeur qui contient un espace.

Import MidOcean complet sans les PDF, puis rattachement aux comptes de test et réindexation :

```bash
scripts/deploy/clever_exec.sh --app <app_id_web_staging> --image "$image" --require-url staging --keep-going -- 'node ace supplier:import midocean --full --force --skip-documents' 'node ace db:seed --files=database/seeders/staging_account_seeder' 'node ace product:refresh-visibility' 'node ace search:reindex' 'node ace search:reindex-admin'
```

Bilan d'un import sans écrire en base :

```bash
scripts/deploy/clever_exec.sh --app <app_id_web_staging> --image "$image" --require-url staging -- 'node ace supplier:import midocean --full --dry-run --force'
```

Pour voir les étapes sans rien lancer sur le staging : `'node ace staging:seed --except=pfconcept --dry-run'`.

Après un import lancé hors de `staging:seed`, rejoue toujours `staging_account_seeder`, `product:refresh-visibility` et la réindexation. Sinon, les fiches importées restent sans organisation : elles ne sont pas publiées et n'apparaissent pas dans la recherche.

## 3. La commande `staging:seed`

`node ace staging:seed` enchaîne tout le seed dans un seul process. C'est elle que lancent le workflow et `clever_seed.sh`, et elle tourne aussi en local, sur ta base de dev (`.env`, avec les identifiants des flux qui y sont renseignés ; lance `node ace migration:run` avant).

| Option                              | Défaut | Effet                                                             |
| ----------------------------------- | ------ | ----------------------------------------------------------------- |
| `--catalogue=full\|limit:<n>\|none` | `full` | Catalogue entier, `<n>` produits par fournisseur, ou aucun import |
| `--supplier=<clé>`                  | `all`  | `all`, `pfconcept`, `passot`, `inspirion`, `makito` ou `midocean` |
| `--except=<clé>,<clé>…`             | —      | Avec `--supplier=all` : fournisseurs à ne pas importer            |
| `--skip-demo`                       | —      | Ne rejoue pas `MainSeeder`                                        |
| `--dry-run`                         | —      | Affiche les étapes sans rien lancer                               |

Étapes, dans l'ordre :

1. `db:seed --files=database/seeders/main_seeder` (sauf avec `--skip-demo`) ;
2. `supplier:import <supplier> [--except=…] --full --force` ou `--limit=<n> --force` (sauf avec `--catalogue=none`) ;
3. `db:seed --files=database/seeders/staging_account_seeder` ;
4. `product:refresh-visibility` ;
5. `search:reindex` puis `search:reindex-admin` (sans effet si `MEILISEARCH_HOST` est absent).

Les options sont validées avant la première étape : une clé inconnue, une limite invalide ou `--except` avec un seul fournisseur arrêtent la commande en code 1, sans rien lancer. Les clés acceptent majuscules et espaces (`--except="PFConcept, makito"`). Une étape en échec n'arrête pas les suivantes ; la commande sort alors en code 1 et liste les étapes en échec. En production (`NODE_ENV=production`), elle refuse de tourner si l'`APP_URL` ne contient pas `staging`.

Tous les fournisseurs sauf PF Concept, sans la démo :

```bash
node ace staging:seed --except=pfconcept --skip-demo
```

50 produits de chaque fournisseur, démo comprise :

```bash
node ace staging:seed --catalogue=limit:50
```

Voir les étapes sans rien lancer :

```bash
node ace staging:seed --supplier=midocean --dry-run
```

Pour une étape seule, avec des options que `staging:seed` ne transmet pas (`--refresh`, `--skip-images`, `--locale`…), lance la commande directement :

```bash
node ace supplier:import all --except=pfconcept,makito --full    # catalogues complets, sauf PF Concept et Makito
node ace supplier:import midocean --full --dry-run               # bilan sans écrire en base
```

Toutes les options de l'import sont dans [`supplier-feeds.md`](supplier-feeds.md).

## Correspondance des options

| Besoin                     | Workflow (`gh workflow run`)  | `clever_seed.sh`             | `node ace staging:seed`     |
| -------------------------- | ----------------------------- | ---------------------------- | --------------------------- |
| Un seul fournisseur        | `-f supplier=midocean`        | `--supplier midocean`        | `--supplier=midocean`       |
| Tous sauf certains         | `-f exclude=pfconcept,makito` | `--exclude pfconcept,makito` | `--except=pfconcept,makito` |
| Catalogue complet          | `-f catalogue=full`           | `--catalogue full`           | `--catalogue=full`          |
| N produits par fournisseur | `-f catalogue=limit:50`       | `--catalogue limit:50`       | `--catalogue=limit:50`      |
| Pas d'import               | `-f catalogue=none`           | `--catalogue none`           | `--catalogue=none`          |
| Sans rejouer la démo       | `-f demo=false`               | `--skip-demo`                | `--skip-demo`               |

## Dépannage

| Symptôme                                                 | Cause probable et solution                                                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Run annulé au bout de 6 h (`The operation was canceled`) | Import trop long : un run par fournisseur, ou lancement depuis un terminal                                       |
| Un fournisseur n'est jamais importé                      | Un fournisseur précédent a épuisé le délai : chercher la dernière ligne `[ info ] <clé> : import…` dans les logs |
| `[ error ] <clé> : HTTP 401` / `405`                     | Identifiants du flux absents ou invalides sur l'application web (`MIDOCEAN_API_KEY`…, voir `supplier-feeds.md`)  |
| `[ error ] <clé> : MIDOCEAN_API_KEY manquant dans .env`  | Clé absente des variables de l'application web Clever (lues par `clever_exec.sh`) : l'y ajouter, puis relancer   |
| `Command "staging:seed" is not defined`                  | Le staging sert une image antérieure à la commande : redéployer `main` (workflow Docker), puis relancer          |
| `Cannot read properties of undefined (reading 'use')`    | Seed des comptes dans une image antérieure au correctif du hasher de `User` : redéployer `main`                  |
| `DB_HOST absent des variables`                           | Mauvais `--app`, ou application pas encore provisionnée                                                          |
| `n'annonce aucune version`                               | `deployed_image.sh` : staging pas déployé ou URL erronée                                                         |
| `Unable to find image` puis `denied`                     | `docker login ghcr.io` manquant, ou jeton sans `read:packages`                                                   |
| `Unexpected inputs provided` (`gh workflow run`)         | Input absent du workflow de la branche visée : ajouter `--ref <branche>` (voir § 1)                              |
