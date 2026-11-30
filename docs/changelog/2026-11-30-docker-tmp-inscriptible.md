# Dossier `tmp/` inscriptible dans l'image Docker

> Date : 2026-11-30

- **Correctif** : `node ace supplier:import` échouait dans l'image avec
  `EACCES: permission denied, mkdir '/app/tmp'`. `/app` appartient à root et
  l'application tourne sous l'utilisateur non root `app` : elle ne pouvait pas
  créer le cache disque des flux (`tmp/supplier_feeds/`, `config/supplier_feeds.ts`).
- Le `Dockerfile` crée `/app/tmp` et le donne à `app` avant `USER app`.
- Effet visible : le workflow **Seed staging** importe de nouveau les catalogues
  réels des fournisseurs.
- Tests : aucun test automatisé possible sur le `Dockerfile` ; vérifié à la main
  avec une image de même structure (`mkdir -p /app/tmp/supplier_feeds` refusé
  avant, accepté après).
