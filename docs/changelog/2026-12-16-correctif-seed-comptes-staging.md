# Correctif : seed des comptes de test lancé par `staging:seed`

> Date : 2026-12-16

Dans `node ace staging:seed`, l'étape `db:seed --files=database/seeders/staging_account_seeder`
échouait avec `Cannot read properties of undefined (reading 'use')`.

Cause : une commande ace de l'application charge tous les fichiers de `commands/` avant
le boot ; le modèle `User` était alors évalué avant que le service `hash` soit résolu, et
`withAuthFinder(hash)` gardait `undefined`. Lancée seule, `node ace db:seed` n'était pas
touchée (commande de paquet, modèle évalué après le boot).

Correctif : `User` passe une fabrique à `withAuthFinder(() => hash.use())`, qui relit le
service à chaque hachage. Même hasher par défaut, aucun changement pour les mots de passe
existants.

Dépannage du seed complété (`docs/seed-staging.md`) : clé `MIDOCEAN_API_KEY` absente de
l'application web Clever, image du staging antérieure à `staging:seed` ou à ce correctif.

Tests : pas de test automatisé du chargement avant le boot (la suite Japa démarre l'app
avant d'importer les modèles) ; vérifié en lançant `node ace staging:seed --catalogue=none
--skip-demo` contre une base locale (l'étape des comptes passe), et suites `auth`,
`password_reset` et `staging_seed_command` au vert.
