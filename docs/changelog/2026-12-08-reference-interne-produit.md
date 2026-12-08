# Référence interne et référence fournisseur des produits

> Date : 2026-12-08

Chaque produit porte désormais **deux références** :

- **Référence fournisseur** (`products.supplier_reference`, 100 caractères) : la référence du produit chez le fournisseur. Obligatoire dans le formulaire produit de l'espace fournisseur (champ « Référence fournisseur », sans espaces autour), reprise telle quelle de l'identifiant du flux (`external_id`) pour les imports. Unique par fournisseur (index `(supplier_id, supplier_reference)`, règle `unique` du validateur ; une saisie concurrente qui passe la validation est rendue comme la même erreur du champ). **Jamais montrée aux acheteurs** : ni catalogue public, ni fiche produit, ni recherche.
- **Référence interne** (`products.reference`, unique) : `<PRÉFIXE>-<NUMÉRO>`, par exemple `PFC-000123`. Le numéro est séquentiel **par fournisseur**, sur 6 chiffres au moins. Il ne contient rien de la référence du fournisseur : un acheteur ne peut pas s'en servir pour retrouver le produit directement chez le fournisseur. Attribuée à la création, puis figée (changer la référence fournisseur ne la modifie pas).

## Préfixe et numéro

`suppliers.reference_prefix` (8 caractères, unique) est calculé **une seule fois**, à la création de la fiche fournisseur, puis figé (un changement de nom ne le modifie pas) :

- les 3 premiers caractères alphanumériques du nom, sans accents, en majuscules (`PF Concept` → `PFC`, `Ébène & Co` → `EBE`) ;
- 4, puis 5… caractères seulement si les 3 sont déjà pris par un autre fournisseur (`PFCO`) ; en dernier recours, numérotation (`PFC2`) ;
- un nom trop court est complété par `X` (`3M` → `3MX`), un nom sans caractère exploitable donne `SUP` ;
- deux créations simultanées qui choisiraient le même préfixe : l'index unique rejette la seconde, rejouée une fois avec un préfixe recalculé.

`suppliers.reference_counter` est le dernier numéro attribué chez ce fournisseur. Un hook `@beforeCreate` du modèle `Product` l'incrémente atomiquement (`UPDATE … RETURNING`, dans la transaction de l'insertion) : deux créations simultanées reçoivent deux numéros, une création annulée rend le sien. Toutes les voies de création (formulaire, import de flux, seeders, factories) passent par ce hook.

Calcul pur dans `shared/helpers/product_reference.ts` ; choix du préfixe et création de la fiche dans `SupplierReferencePrefixService`, appelé par `SupplierProductService.resolveSupplier` (premier produit d'une organisation), `SupplierReferenceService.upsertSupplier` (import de flux) et le seeder.

## Écrans

- **Formulaire produit fournisseur** (`/supplier/products/new`, `/supplier/products/:id/edit`) : champ « Référence fournisseur » en tête des détails. À la création, l'aide rappelle que la référence n'est pas montrée aux acheteurs ; à l'édition, elle affiche la référence interne attribuée.
- **Liste des produits fournisseur** : `PFC-000123 · réf. fournisseur 10234500` sous le nom (`SupplierProductListTransformer`, seul transformer fournisseur qui ajoute la référence du fournisseur ; `ProductTransformer`, utilisé par toutes les pages acheteurs, ne l'expose pas).
- **Back-office** : la fiche produit affiche les deux références ; la recherche de la liste porte aussi sur elles.
- **Mails de demande de devis** (lus par le fournisseur) : une ligne sans variante affiche sa référence suivie de la référence interne (`10234500 (PFC-000123)`).

## Recherche

Le document Meilisearch porte la référence interne ; la référence du fournisseur n'est pas indexée.

## Migration et déploiement

Migration `1794000000048_add_internal_and_supplier_references` (avec `down()`) :

1. préfixe attribué à chaque fournisseur existant, par `id` croissant (nom `fr`, sinon `en`, sinon une autre langue, sinon le slug) ;
2. `supplier_reference` repris de `external_id`, sinon de l'ancienne `reference`, sinon du slug en majuscules ; un doublon chez un même fournisseur est suffixé par l'id du produit (`-<id>`, puis `-<id>-2`… si ce suffixe est lui-même pris) ;
3. colonnes passées en `NOT NULL` et index uniques posés.

Migration `1794000000049_number_internal_product_references` (avec `down()`), ajoutée après le déploiement de la 048 en staging (une migration déployée n'est jamais modifiée) :

1. colonne `suppliers.reference_counter` (entier, 0 par défaut) ;
2. produits renumérotés de 1 à n chez chaque fournisseur, par `id` croissant (`planReferenceNumbering`), en passant par une référence temporaire `~<id>` pour ne jamais heurter l'index unique ;
3. compteur du fournisseur positionné à n.

Le `down()` rétablit l'ancien format `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>` et supprime le compteur. La colonne `products.reference` garde sa largeur (120) : l'ancien code, qui tourne quelques minutes sur le nouveau schéma pendant le déploiement, peut encore y écrire l'ancien format.

Après déploiement, lancer `node ace search:reindex` pour pousser les nouvelles références internes.

## Tests

- `tests/unit/product_reference.spec.ts` : préfixes (accents, noms courts, collisions), numéro, numérotation des produits existants (`planReferenceNumbering`), backfill (doublons, suffixes, numérotation par fournisseur).
- `tests/unit/transformers/product_reference_transformers.spec.ts` : référence fournisseur absente de `ProductTransformer`, présente pour le fournisseur et l'admin, identifiant de flux jamais exposé.
- `tests/functional/product_references.spec.ts` : création, validation (absente, en doublon, doublon concurrent), référence interne figée à la mise à jour, pages acheteurs sans référence fournisseur, refus d'autorisation, préfixe (collision, création concurrente, fournisseur de flux renommé), numérotation par fournisseur.
- `tests/functional/supplier_feed_import.spec.ts`, `tests/functional/quote_cart.spec.ts` : références d'un produit importé, ligne de mail fournisseur.
- `tests/browser/supplier/products.spec.ts` : aide du formulaire, liste après rechargement, persistance en base, référence interne rappelée à l'édition.
