# Script de release `pnpm release`

> Date : 2026-12-24

La mise en production se lançait avec `git tag` et `git push` à la main. Le dépôt reçoit le script de release commun à plusieurs dépôts.

- **Commande** : `pnpm release <fix|feat|major|X.Y.Z> [--commit <ref>] [--dry-run] [--yes]`. Elle pose le tag `vX.Y.Z` sur `origin/main`, le pousse, puis crée la Release GitHub en français (commits classés par type, fiches changelog liées). `release.yml` déploie ensuite après approbation, comme avant.
- **Staging facultatif** : `pnpm deploy:staging` ne change pas. Pour publier le commit validé en staging : `pnpm release X.Y.Z --commit vX.Y.Z-rc.N`.
- **Fichiers** : `scripts/release.mjs` et `scripts/release_notes.mjs` (communs, à garder identiques), `scripts/release_config.mjs` (réglages de ce dépôt).

Tests : `tests/unit/release.spec.ts` (version, options, releases complètes dans des dépôts jetables) et `tests/unit/release_notes.spec.ts`.
