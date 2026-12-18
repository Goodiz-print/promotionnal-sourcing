# Mise en place de Clever Cloud

> À faire une fois par environnement. Fonctionnement courant : [`deploiement.md`](deploiement.md). Décisions : [ADR 0005](adr/0005-environnements-et-deploiement.md).

`scripts/deploy/clever_provision.sh` crée les applications, les add-ons et les variables. Ce qui suit est ce qu'il ne peut pas faire à ta place, dans l'ordre.

## 1. Organisation et accès (manuel)

1. Tout vit dans l'organisation Clever Cloud « Promotional Sourcing » (`CLEVER_ORG` dans `scripts/deploy/environments/*.env`). La créer dans la console si elle n'existe pas : le script ne le fait pas.
2. Créer un utilisateur Clever de CI, membre de cette organisation. Se connecter avec lui (`clever login`) et relever `token` et `secret` dans `~/.config/clever-cloud/clever-tools.json`.
3. Créer un jeton GitHub `read:packages` (compte de service de préférence) : il permet aux applications Clever de tirer l'image sur GHCR.

## 2. Provisioning (script)

Prérequis sur le poste : `clever-tools` (`npm install --global clever-tools`), `jq`, `openssl`.

```bash
clever login                                        # avec un compte qui administre l'organisation
scripts/deploy/clever_provision.sh staging --dry-run   # affiche les commandes, ne touche à rien
scripts/deploy/clever_provision.sh staging
```

Pour la production : `clever_provision.sh production` (domaine `promotional-sourcing.eu`, voir « Base, stockage et DNS »).

Le script :

- crée `<préfixe>-web`, `<préfixe>-worker` et `<préfixe>-worker-bulk` (Docker), `<préfixe>-pg` (PostgreSQL) et `<préfixe>-cellar`, et lie les add-ons aux trois applications ;
- pose `QUEUE_NAMES` et `QUEUE_CONCURRENCY` sur chaque worker (`critical,default` / `bulk`, #333) et règle l'autoscaling du worker bulk ;
- règle tailles, nombre d'instances, HTTPS forcé et domaine ;
- pose les variables non secrètes (`PORT=8080`, `HOST=0.0.0.0`, `APP_URL`, `QUEUE_DRIVER=database`, `LIMITER_STORE=database`, `CC_DOCKER_LOGIN_SERVER=ghcr.io`…) et `TRANSMIT_TRANSPORT=postgres` dès qu'il y a plusieurs instances web ;
- recopie les identifiants des add-ons vers `DB_*` et `CELLAR_*` ;
- génère `APP_KEY` si elle n'existe pas, identique sur le web et les workers, sans jamais l'afficher ni la régénérer ;
- liste les secrets manquants et les valeurs à reporter dans GitHub.

Il est idempotent : le relancer après avoir modifié `environments/<environnement>.env` réaligne l'environnement. Une variable modifiée ne s'applique qu'au redémarrage suivant de l'application (le prochain déploiement suffit).

Les identifiants de plan PostgreSQL (`PG_PLAN`) sont à vérifier avant le premier lancement : `clever addon providers show postgresql-addon`.

## 3. Secrets des applications (manuel)

Le script affiche les commandes exactes. Sur **web, worker et worker bulk** :

| Variable                                                                 | Valeur                                                      |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `CC_DOCKER_LOGIN_USERNAME`                                               | Compte GitHub du jeton `read:packages`                      |
| `CC_DOCKER_LOGIN_PASSWORD`                                               | Le jeton `read:packages`                                    |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`                                  | Staging : un SMTP bac à sable, jamais le SMTP de production |
| `SMTP_USERNAME`, `SMTP_PASSWORD`                                         | Selon le fournisseur SMTP                                   |
| `MISTRAL_API_KEY`, `MEILISEARCH_*`, `HEALTH_TOKEN`, `MAIL_ALERT_ADDRESS` | Optionnels, voir `.env.example`                             |

Sans `MEILISEARCH_HOST`, la recherche fonctionne sur PostgreSQL seul.

## 4. Base, stockage et DNS (manuel)

1. **Extensions PostgreSQL** : demander au support Clever Cloud l'activation de `vector`, `pg_trgm` et `unaccent` sur l'add-on. Ne pas lancer `CREATE EXTENSION` sans son accord. Les migrations échouent tant que ce n'est pas fait.
2. **Bucket Cellar** : créer le bucket nommé dans `CELLAR_BUCKET` (console Clever, ou tout client S3 avec les identifiants de l'add-on).
3. **DNS de la production** : `promotional-sourcing.eu` est un domaine nu, un CNAME y est impossible. Créer chez le registrar les enregistrements **A** vers les adresses que la console Clever affiche pour le domaine (ou un ALIAS/ANAME s'il en propose). Vérifier avec `clever domain diag --app <id web>`. Le certificat HTTPS est généré une fois le DNS en place. Pour que `www.promotional-sourcing.eu` réponde aussi, le rediriger vers le domaine nu chez le registrar.
4. Le staging utilise `ps-staging.cleverapps.io` : aucun DNS à configurer.

## 5. GitHub (manuel)

Dans Settings → Environments, créer `staging` et `production` :

| Élément                                                                  | Valeur                                                                |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Secret `CLEVER_TOKEN`, `CLEVER_SECRET`                                   | Ceux de l'utilisateur de CI (les mêmes dans les deux environnements)  |
| Variable `CLEVER_APP_WEB`, `CLEVER_APP_WORKER`, `CLEVER_APP_WORKER_BULK` | Identifiants `app_…` affichés par le script                           |
| Variable `APP_URL`                                                       | `https://<domaine>`, sans barre finale                                |
| `production` uniquement                                                  | « Required reviewers » ; déploiement limité à `main` et aux tags `v*` |
| `staging` uniquement                                                     | Déploiement limité à `main` et aux tags `v*-rc.*`                     |

Les règles « Deployment branches and tags » (Settings → Environments → `<environnement>`) empêchent un lancement manuel depuis une branche de travail, dont les scripts pourraient avoir été modifiés, de viser l'environnement. Les workflows **Seed staging** et **Admin plateforme**, lancés depuis `main`, restent autorisés.

Puis, dans Settings → Secrets and variables → Actions → Variables du dépôt : `DEPLOY_STAGING=true`. Tant que cette variable est absente, un tag `vX.Y.Z-rc.N` ne déploie rien (`staging.yml`) ; `docker.yml` pousse l'image sur GHCR dans tous les cas.

## 6. Premier déploiement

1. Une fois le workflow **Docker** passé sur le dernier commit de `main`, lancer `pnpm deploy:staging` : migrations, web, worker, worker bulk, puis `GET /health`.
2. Données de test du staging : définir `SEED_DEMO_PASSWORD`, `SEED_ADMIN_EMAILS` et les identifiants des flux fournisseurs sur l'application web, puis lancer le workflow **Seed staging** (Actions → Seed staging → Run workflow). Voir [`deploiement.md` § Données du staging](deploiement.md#données-du-staging).
3. Production : `git tag v0.1.0 && git push origin v0.1.0`, approuver le job `production`. Le référentiel (rôles, catégories…) est semé par l'étape de migrations ; aucune donnée de démo.
4. Premier admin de la production : s'inscrire sur le site, puis lancer le workflow **Admin plateforme** (`production`, son e-mail, `grant`) et l'approuver. Voir [`deploiement.md` § Admins plateforme](deploiement.md#admins-plateforme).
5. Essayer un rollback une fois (Actions → Release → Run workflow avec le tag précédent) : critère d'acceptation de #78.

## Ce qui n'a pas encore été vérifié en conditions réelles

Les scripts ont été testés à blanc et contre un faux `clever`, pas contre Clever Cloud. Au premier passage, surveiller :

- le tirage de l'image privée par Clever (`CC_DOCKER_LOGIN_*`) ;
- l'accès à la base depuis les runners GitHub pour les migrations ;
- les identifiants de plan PostgreSQL et le plan par défaut de Cellar ;
- la mémoire d'une instance XS pour le web (SSR) et le worker `critical,default`, et la taille du worker bulk pendant un import (`sharp`, Ghostscript).

## Passage à deux workers (#333)

Sur un environnement déjà en place :

1. Relancer `scripts/deploy/clever_provision.sh <environnement>` : il crée `<préfixe>-worker-bulk`, le lie aux add-ons, et pose `QUEUE_NAMES=critical,default` sur le worker existant et `QUEUE_NAMES=bulk` sur le nouveau.
2. Poser les secrets listés pour `<préfixe>-worker-bulk` (mêmes valeurs que le worker), puis la variable GitHub `CLEVER_APP_WORKER_BULK`.
3. Relancer le déploiement : le worker bulk reçoit l'image.

Les variables Clever ne s'appliquent qu'au redémarrage : jusqu'au déploiement de l'étape 3, le worker existant continue de tout traiter. S'il redémarre entre-temps, les jobs `bulk` attendent en base sans être perdus. Les jobs mis en file avant le passage restent sur `default` et sont traités par le worker principal.
