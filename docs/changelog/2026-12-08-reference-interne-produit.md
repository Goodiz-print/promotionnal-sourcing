# Référence interne et référence fournisseur des produits

> Date : 2026-12-08

Chaque produit porte désormais **deux références** :

- **Référence fournisseur** (`products.supplier_reference`, 100 caractères) : la référence du produit chez le fournisseur. Obligatoire dans le formulaire produit de l'espace fournisseur (champ « Référence fournisseur », sans espaces autour), reprise telle quelle de l'identifiant du flux (`external_id`) pour les imports. Unique par fournisseur (index `(supplier_id, supplier_reference)`, règle `unique` du validateur : message « Cette valeur de référence fournisseur est déjà utilisée »).
- **Référence interne** (`products.reference`, 120 caractères, unique) : `<PRÉFIXE>-<référence fournisseur>`, par exemple `PFC-10234500`. Jamais saisie : un hook `@beforeSave` du modèle `Product` la recalcule dès que la référence fournisseur ou le fournisseur change, quelle que soit la voie d'écriture (formulaire, import de flux, seeders, factories).

## Préfixe fournisseur

`suppliers.reference_prefix` (8 caractères, unique) est calculé **une seule fois**, à la création de la fiche fournisseur, puis figé (un changement de nom ne le modifie pas) :

- les 3 premiers caractères alphanumériques du nom, sans accents, en majuscules (`PF Concept` → `PFC`, `Ébène & Co` → `EBE`) ;
- 4, puis 5… caractères seulement si les 3 sont déjà pris par un autre fournisseur (`PFCO`) ; en dernier recours, numérotation (`PFC2`) ;
- un nom trop court est complété par `X` (`3M` → `3MX`), un nom sans caractère exploitable donne `SUP`.

Calcul pur dans `shared/helpers/product_reference.ts`, lecture des préfixes existants dans `SupplierReferencePrefixService`, appelé à la création d'une fiche : premier produit d'une organisation (`SupplierProductService.resolveSupplier`), import de flux (`SupplierReferenceService.upsertSupplier`), seeder.

## Écrans

- **Formulaire produit fournisseur** (`/supplier/products/new`, `/supplier/products/:id/edit`) : champ « Référence fournisseur » en tête des détails, avec l'aperçu de la référence interne recalculé à la saisie (`Référence interne : PFC-…`). La page de création reçoit la prop `referencePrefix` (préfixe de la fiche, ou celui qu'elle recevra au premier produit) ; l'édition le lit dans `product.referencePrefix`.
- **Liste des produits fournisseur** : `PFC-10234500 · réf. fournisseur 10234500` sous le nom.
- **Back-office** : la fiche produit affiche les deux références ; la recherche de la liste porte aussi sur elles.
- **Mails de demande de devis** : une ligne sans variante affiche la référence du fournisseur suivie de la référence interne (`10234500 (PFC-10234500)`).

## Recherche

`supplierReference` est ajouté au document Meilisearch et aux attributs cherchables, juste après `reference`.

## Migration et déploiement

Migration `1794000000048_add_internal_and_supplier_references` (avec `down()`) :

1. préfixe attribué à chaque fournisseur existant, par `id` croissant (nom `fr`, sinon `en`, sinon une autre langue, sinon le slug) ;
2. `supplier_reference` repris de `external_id`, sinon de l'ancienne `reference`, sinon du slug en majuscules ; un doublon chez un même fournisseur est suffixé par l'id du produit (`-<id>`) ;
3. `reference` recalculée, puis colonnes passées en `NOT NULL` et index uniques posés.

Après déploiement, lancer `node ace search:reindex` pour pousser les nouvelles références et le nouvel attribut cherchable.

## Tests

- `tests/unit/product_reference.spec.ts` : préfixes (accents, noms courts, collisions), référence interne, backfill.
- `tests/unit/transformers/product_reference_transformers.spec.ts` : références exposées, identifiant de flux jamais exposé.
- `tests/functional/product_references.spec.ts` : création, validation (absente, en doublon), recalcul à la mise à jour, refus d'autorisation, préfixe (collision, aperçu, fournisseur de flux renommé), hook du modèle.
- `tests/functional/supplier_feed_import.spec.ts`, `tests/functional/quote_cart.spec.ts` : références d'un produit importé, ligne de mail fournisseur.
- `tests/browser/supplier/products.spec.ts` : aperçu à la saisie, liste après rechargement, persistance en base.
