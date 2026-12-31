# Staging déployé par tag de pré-version

> Date : 2026-12-18

Le staging n'est plus déployé à chaque push sur `main`. Un push sur `main` construit toujours l'image du commit (`docker.yml`), mais ne déploie plus rien.

- **Staging** : un tag `vX.Y.Z-rc.N` déploie le commit tagué (nouveau workflow `.github/workflows/staging.yml`, sans approbation, toujours conditionné par la variable de dépôt `DEPLOY_STAGING`). Lancement manuel possible avec un tag `-rc` existant.
- **Production** : inchangée, tag `vX.Y.Z` + approbation (`release.yml`).
- **Nouveau script** `pnpm deploy:staging` (`scripts/deploy/tag_staging.sh`) : calcule le tag de pré-version suivant (pré-version en cours, sinon dernière version + 1 au patch, sinon `v0.1.0`), demande confirmation puis le pousse. Options : version explicite (`v1.5.0`), `--commit <sha>`, `--dry-run`, `--yes`. Refuse une version déjà publiée ou inférieure à la dernière version en production, et un commit hors de `main`. Une pré-version abandonnée puis dépassée par une release n'est jamais reprise. Si le push du tag échoue, le tag local est retiré : le lancement suivant reprend le même numéro.

Un tag de staging ne peut pas partir en production, et inversement :

- `scripts/deploy/release_tag.sh` est la seule règle tag → environnement : `vX.Y.Z` → production, `vX.Y.Z-rc.N` → staging, tout autre tag refusé ;
- `release.yml` exclut les tags `v*-*` de son déclencheur, `staging.yml` ne se déclenche que sur `vX.Y.Z-rc.N` ;
- `scripts/deploy/resolve_release_image.sh`, partagé par les deux workflows, revérifie le tag avant tout déploiement, y compris lancé à la main ;
- chaque workflow code son environnement GitHub en dur.

Si le tag est poussé alors que le build Docker du commit tourne encore, le déploiement attend l'image (50 min au plus, le temps d'une CI complète rejouée puis du build) au lieu d'échouer.

Tests : `scripts/ci/test_release_tags.sh` (classement des tags, calcul et pose du tag de pré-version dans des dépôts jetables), lancé par la CI.

Le message d'échec distingue un build Docker encore en cours au bout du délai (relancer le déploiement plus tard) d'un commit sans image ni build (relancer le workflow Docker).

À régler à la main dans GitHub : limiter l'environnement `staging` à `main` et aux tags `v*-rc.*` (`docs/deploiement-clever-setup.md` § 5).

Doc : `docs/deploiement.md` § Règles, § Release, § Déployer en staging ; note de mise à jour dans l'ADR 0005.
