# Seed staging : import d'un seul fournisseur

> Date : 2026-12-16

Le workflow **Seed staging** prend un nouvel input `supplier` : `all` (par défaut, comportement inchangé) ou un seul connecteur (`pfconcept`, `passot`, `inspirion`, `makito`, `midocean`). `scripts/deploy/clever_seed.sh` reçoit la même option, `--supplier`, et refuse toute autre valeur.

Pourquoi : les fournisseurs s'importent l'un après l'autre, et le catalogue complet de PF Concept dépassait seul le timeout de 3 h du job. MidOcean, importé en dernier, n'était jamais atteint. Un run par fournisseur lève ce blocage.

La procédure pour lancer le seed depuis un terminal est documentée dans `docs/deploiement.md` § Données du staging.
