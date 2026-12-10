# Visibilité publique des produits stockée

> Date : 2026-12-10

Issue #337. Chaque requête publique sur les produits (catalogue, fiche,
recherche, enchères sponsorisées, panier de devis, RFQ, rattrapage des
traductions) réévaluait la visibilité ligne par ligne : jointure
`suppliers` → `organizations` (organisation archivée ?) et deux sous-requêtes
`ORDER BY decided_at DESC LIMIT 1` sur `moderation_decisions` (produit et
organisation rejetés ?). Le `COUNT(*)` de la pagination refaisait tout ce
travail.

- **Colonne `products.is_publicly_visible`** (`boolean NOT NULL DEFAULT false`,
  migration `1794000000055_add_is_publicly_visible_to_products`). Règle
  inchangée, en fonction pure `isProductPubliclyVisible`
  (`shared/helpers/product_visibility.ts`) : actif, fiche rattachée à une
  organisation ni archivée ni rejetée (#54, #240), produit non rejeté. Une cible
  sans décision reste visible.
- **Scope `Product.publiclyVisible`** : un simple `where`, qui remplace les
  scopes `Product.fromLiveOrganization` et `Product.notRejected` (retirés) et le
  `where('isActive', true)` qui les accompagnait. `Supplier.fromLiveOrganization`
  (annuaire) ne change pas.
- **Maintien dans la transaction de chaque événement**
  (`ProductVisibilityService`, appelé par les hooks des modèles) : création du
  produit, changement de `is_active` ou de fiche fournisseur ; décision de
  modération sur le produit ou l'organisation ; archivage, restauration et
  suppression de l'organisation ; rattachement et détachement de la fiche. La
  désactivation de masse des imports fournisseurs écrit la colonne elle-même.
- **Index partiels** `products_public_category_slug_index`
  (`category_id, slug WHERE is_publicly_visible`) et `products_public_slug_index`
  (`slug WHERE is_publicly_visible`), construits `CONCURRENTLY`. Ils remplacent
  `products_active_category_id_slug_index` (#335), retiré par la même migration
  (recréé au rollback) : le catalogue ne filtre plus sur `is_active`.
- **Commande `node ace product:refresh-visibility`** : recalcul complet par lots
  de 1000, n'écrit que les valeurs périmées, réindexe les produits corrigés
  (`ProductChanged`). Idempotente. À lancer **une fois après le déploiement**
  (l'ancien code ne maintient pas la colonne pendant la bascule) et après toute
  écriture SQL à la main ; ajoutée à `scripts/deploy/clever_seed.sh`
  (`docs/deploiement.md`).
- **Mesure** (PostgreSQL local, 100 000 produits, 500 fiches, 400
  organisations, 5 500 décisions de modération ; médiane de 7 `EXPLAIN ANALYZE`) :

  | Requête                    | Avant    | Après  |
  | -------------------------- | -------- | ------ |
  | Page 1, sans catégorie     | 1,7 ms   | 0,2 ms |
  | Page 1, une catégorie      | 3,1 ms   | 0,1 ms |
  | `COUNT(*)`, sans catégorie | 186,9 ms | 9,2 ms |
  | `COUNT(*)`, une catégorie  | 8,3 ms   | 0,4 ms |
  | Page 200, sans catégorie   | 165,8 ms | 3,8 ms |

  Avec une catégorie, le comptage devient un `Index Only Scan` de l'index
  partiel, sans lecture de la table.

- **Hors périmètre** : le prix minimum dénormalisé pour les tris par prix et
  l'estimation du `COUNT` (points 4 et 5 de l'issue) restent à traiter.

Tests : `tests/unit/product_visibility.spec.ts` (règle, plan d'écriture,
conversion, requêtes), `tests/functional/product_visibility_service.spec.ts`
(un test par événement, rollback de transaction, méthodes publiques, recalcul
complet idempotent, commande), assertion ajoutée dans
`tests/functional/supplier_feed_import.spec.ts` (désactivation de masse). Les
specs existantes de modération, d'archivage (#54) et de fiches non rattachées
(#240) passent sans changement de comportement.
