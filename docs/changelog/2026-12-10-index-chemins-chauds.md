# Index des chemins chauds

> Date : 2026-12-10

Issue #335. PostgreSQL n'indexe pas les clés étrangères : plusieurs colonnes lues
à chaque page ou par les écrans les plus consultés étaient parcourues en entier.
La migration `1794000000050_add_hot_path_indexes` ajoute 14 index :

- **`organization_users_user_id_index`** (`user_id`) : adhésions de
  l'utilisateur, lues à chaque page (`OrganizationContextService.membershipsFor`).
  L'unique `(organization_id, user_id)` commence par l'organisation et ne sert
  pas une recherche par utilisateur.
- **`suppliers_organization_id_index`** (`organization_id`) : tableau de bord,
  filtre admin des produits, `organization.supplier`.
- **`products_created_at_id_index`** (`created_at, id`) : la page de la liste
  admin des produits se lit dans l'index (parcours inverse), sans trier la table.
- **`products_active_category_id_slug_index`** (`category_id, slug`
  `WHERE is_active`) : navigation du catalogue par catégorie, déjà triée par
  slug. `products(is_active)` était peu sélectif : une petite catégorie
  parcourait tout l'index du slug.
- **Dates des KPI admin** (`AdminKpiService`) : `organizations.created_at`,
  `users.created_at`, `users.last_login_at`, `rfqs.created_at`,
  `rfqs.published_at`, `rfq_suppliers.sent_at`, `quotes.submitted_at`,
  `quotes.decided_at`, `orders.created_at`, `orders.delivered_at`. Les dates
  facultatives sont indexées en partiel (`IS NOT NULL`) : un filtre par période
  exclut déjà les `NULL`, l'index reste petit.

**Sans verrou d'écriture** : la migration est hors transaction
(`static disableTransactions = true`) et construit puis retire chaque index
`CONCURRENTLY`, l'un après l'autre (`createIndexesConcurrently`,
`dropIndexesConcurrently`, `database/concurrent_index.ts`). Les imports et le
back-office continuent d'écrire dans `products` pendant le déploiement. Après un
échec, la migration se relance telle quelle : l'index invalide laissé par
l'échec est retiré avant d'être reconstruit. Aucune procédure manuelle.

Tests : `tests/functional/concurrent_index.spec.ts` (création en série,
prédicat de l'index partiel, rejeu sans erreur, retrait avec index absents).
Migration vérifiée par `migration:run` puis `migration:rollback --step=1`.
