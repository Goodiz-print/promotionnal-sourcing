# Listes paginées : demandes, devis, fournisseurs et produits d'un fournisseur

> Date : 2026-12-10

Issue #339. Les listes qui chargeaient toutes leurs lignes sont désormais
paginées côté serveur (`?page=N`, page 1 par défaut ; une valeur invalide ramène à
la page 1, une valeur démesurée est plafonnée à 100 000, une page au-delà de la
dernière affiche la dernière) et n'exposent plus qu'une page à la fois.

- **Mes demandes** (`GET /:locale/rfqs`) : 20 demandes par page (`LIST_PER_PAGE`).
  Les filtres `status` et `authorId` sont conservés d'une page à l'autre ; changer
  de filtre revient à la page 1. Nouvelle prop `meta` (pagination) ; les lots de
  panier sont regroupés **au sein d'une page**.
- **Demandes reçues** (`GET /:locale/supplier/rfqs`) : 20 par page, prop `rfqs`
  devenue `{ data, meta }` ; le filtre `status` est conservé.
- **Mes devis** (`GET /:locale/supplier/quotes`) : 20 par page, prop `quotes`
  devenue `{ data, meta }` ; colonnes explicites et relations préchargées pour la
  seule page affichée.
- **Fiche fournisseur** (`GET /:locale/suppliers/:slug`) : les produits actifs sont
  servis par pages de 24 dans une prop `products` (`{ data, meta }`) ; ils ne font
  plus partie de `supplier`. Le changement de page ne recharge que `products`.
- **Destinataires d'une demande** : `RfqService#eligibleSuppliers` lit
  uniquement `id`, `name`, `slug`, `logoUrl` et au plus 100 organisations. Le
  sélecteur a une recherche par nom (`?supplierSearch=`, rechargement partiel de
  `supplierOptions`) pour atteindre les autres ; le fournisseur d'un produit
  pré-sélectionné (`?productId=`) et les destinataires déjà ajoutés sont toujours
  proposés, et les fournisseurs cochés restent affichés d'une recherche à l'autre.
- `BasePagination` : libellés par défaut `common.pagination.previous|next`
  (9 langues).
- Helpers : `parsePageParam`, `pageQuery`, `toPaginated` dans
  `shared/helpers/pagination.ts` (tests unitaires).

Tests : fonctionnels (`tests/functional/list_pagination.spec.ts` : page 1, page 2,
page hors limite, organisation sans donnée, cloisonnement), Vitest (pages) et
navigateur (`tests/browser/quotes/list_pagination.spec.ts`).
