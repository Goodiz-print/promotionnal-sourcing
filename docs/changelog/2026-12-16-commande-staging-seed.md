# Commande `staging:seed`

> Date : 2026-12-16

Nouvelle commande `node ace staging:seed` : elle enchaîne tout le seed du staging dans un seul process. Étapes : démo (`MainSeeder`), import des catalogues fournisseurs (`supplier:import`), comptes de test (`StagingAccountSeeder`), recalcul de la visibilité publique (`product:refresh-visibility`), puis réindexation (`search:reindex`, `search:reindex-admin`).

Options : `--catalogue=full|limit:<n>|none` (défaut `full`), `--supplier=<clé>` (défaut `all`), `--except=<clé>,<clé>…` (avec `all`), `--skip-demo`, `--dry-run` (affiche les étapes sans rien lancer).

Comportements notables :

- les options sont validées avant la première étape : une faute de frappe arrête la commande en code 1 sans rien lancer ;
- une étape en échec n'arrête pas les suivantes ; la commande sort alors en code 1 et liste les étapes en échec ;
- en production (`NODE_ENV=production`), elle refuse de tourner si l'`APP_URL` ne contient pas `staging` ;
- elle tourne aussi en local, sur une base de dev.

`scripts/deploy/clever_seed.sh` (et donc le workflow **Seed staging**) garde les mêmes options, mais lance désormais cette seule commande dans un seul conteneur, au lieu d'un conteneur par étape. `pnpm db:populate` est inchangé.

Doc : `docs/seed-staging.md` § 3.
