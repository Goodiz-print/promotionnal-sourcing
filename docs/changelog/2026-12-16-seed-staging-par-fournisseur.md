# Seed staging : choix et exclusion des fournisseurs

> Date : 2026-12-16

Le workflow **Seed staging** prend un nouvel input `supplier` : `all` (par défaut, comportement inchangé) ou un seul connecteur (`pfconcept`, `passot`, `inspirion`, `makito`, `midocean`). `scripts/deploy/clever_seed.sh` reçoit la même option, `--supplier`, et refuse toute autre valeur.

Pourquoi : les fournisseurs s'importent l'un après l'autre, et le catalogue complet de PF Concept dépassait seul le timeout de 3 h du job. MidOcean, importé en dernier, n'était jamais atteint. Un run par fournisseur lève ce blocage.

Exclure des fournisseurs : `node ace supplier:import all --except=pfconcept,makito` n'importe pas les connecteurs listés (clés inconnues refusées, option refusée avec un seul connecteur). Le workflow le propose avec l'input `exclude` et `clever_seed.sh` avec `--exclude`.

`supplier:import all` importe désormais PF Concept en dernier (Passot, Inspirion, Makito, MidOcean, puis PF Concept) : si son catalogue complet épuise le délai, les autres fournisseurs sont déjà importés.

Le timeout du job passe de 3 h à 6 h, le maximum d'un runner hébergé par GitHub.

Nouvelle page `docs/seed-staging.md` : lancement du workflow depuis l'interface ou avec `gh workflow run`, lancement des scripts depuis un terminal (`deployed_image.sh`, `clever_seed.sh`, `clever_exec.sh`), toutes les options, des exemples et un tableau de dépannage.
