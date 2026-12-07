# Catalogue : tri par prix décroissant et filtre fournisseur

> Date : 2026-12-05

Deux éléments prévus par l'issue #50 et absents de la refonte de la recherche.

## Tri « Prix décroissant »

- Nouvelle valeur `sort=price_desc` (`PRODUCT_SEARCH_SORTS`), proposée dans le sélecteur « Trier par » du catalogue.
- Avec un terme : tri par le moteur sur `priceMin:desc`. Sans terme : PostgreSQL, prix du premier palier décroissant, produits sans prix en fin de liste.
- Libellé `products.index.sort.price_desc` dans les 9 langues.

## Filtre « Fournisseur »

- Paramètre d'URL `supplierIds` (répété). Les fournisseurs cochés se combinent en **OU** ; le filtre reste en ET avec les autres. Valeur illisible ignorée ; identifiant inconnu : aucun produit, sans erreur.
- Moteur : clause `supplierId IN […]` (`supplierClauses`, `buildProductFilter`). Base : `whereIn('supplierId', …)` dans `ProductCatalogueService` (navigation sans terme) et dans le rechargement de `ProductSearchService`.
- Facette `supplierFacet` (prop de `products/index`), servie par `CatalogueSupplierFacetService` : les 100 fournisseurs les plus fournis pour les filtres en cours (compteurs du moteur sur `supplierId`), plus ceux déjà cochés. L'écran en affiche 8 d'emblée ; au-delà, un champ « Rechercher un fournisseur » filtre la liste par nom. Moteur indisponible : les 100 premiers par nom, sans compteur.
- Réglage d'index `faceting.sortFacetValuesBy.supplierId = count` : le plafond de 1000 valeurs par facette garde les fournisseurs les plus fournis. À appliquer par `node ace search:reindex`.
- Listes d'identifiants de l'URL (`supplierIds`, `attributeValueIds`, `certificationIds`, `markingTechniqueIds`) : 100 valeurs lues au plus (`MAX_FILTER_IDS`), les suivantes sont ignorées.
- Seules les fiches publiées (organisation ni archivée ni rejetée) sont nommées : `SearchReferenceService.supplierNames`. Champs exposés : identifiant, nom public, compteur.
- Pastille retirable par fournisseur dans la barre de recherche (`kind: 'supplier'`), proposée aussi au relâchement en zéro résultat.
- Composant `inertia/components/catalogue/supplier_facet.vue` ; libellés `products.index.supplier.title` et `common.search.chips.supplier` dans les 9 langues.
- Les compteurs des autres facettes (certifications, marquage, prix, MOQ, provenance, stock) tiennent compte du fournisseur coché.

Aucune migration, aucune réindexation : `supplierId` était déjà un champ filtrable de l'index.

## Décision consignée

ADR 0002, addendum du 2026-12-05 : la proposition de l'issue #304 (démarrer sans vecteurs) n'est pas retenue.

## Tests

- Unitaires : `meilisearch_engine`, `product_search_params`, `search_chips`, `supplier_facet`.
- Fonctionnels : `catalogue_supplier_facet`, `product_search`, `product_variants`.
- Vitest : `catalogue_toolbar` (tri, `SupplierFacet`).
- Navigateur : `tests/browser/search/supplier_filter.spec.ts`, `global_search.spec.ts`.
