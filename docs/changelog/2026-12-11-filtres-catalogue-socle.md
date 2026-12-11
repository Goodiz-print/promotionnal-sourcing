# Filtres du catalogue : socle de données

> Date : 2026-12-11

Premier incrément du chantier « filtres communs et filtres par catégorie » ([ADR 0009](../adr/0009-filtres-catalogue-par-categorie.md), [`docs/catalogue-filters.md`](../catalogue-filters.md)). Aucun changement visible à l'écran.

- **Migrations `1794000000070` à `074`** (ajouts seuls, défauts en base, `down()`) :
  - `attributes` : `is_multiple`, `filter_mode` (`any` / `all`), `is_variant_axis`, `managed_by` (`admin` / `spec`) ;
  - `attribute_values` : `position`, `managed_by` ;
  - `category_attributes` : `is_default_visible`, `managed_by` ;
  - `product_attributes` : `value_boolean`, `source` (`manual` / `feed`, rétro-remplie à `feed` pour les produits venus d'un flux) ;
  - `product_attributes` : une ligne porte exactement une valeur (`CHECK`), un attribut scalaire n'a qu'une ligne par produit (index unique partiel), posés hors transaction.
- **Types** (`shared/types/attribute.ts`, `category.ts`) et **transformers** d'attribut, de valeur et de lien de catégorie étendus. `managedBy` n'est exposé qu'au back-office.
- **Ordre des valeurs** : par `position`, puis par identifiant (facettes) ou par slug (édition admin). Inchangé tant que les positions valent `0`.
- **Factories de test** : `AttributeFactory`, `AttributeValueFactory`.
- **Tests** : `tests/functional/product_attribute_constraints.spec.ts`, `tests/unit/transformers/attribute_transformers.spec.ts`, cas ajoutés à `catalogue_facets.spec.ts` et `admin_attributes.spec.ts`.
