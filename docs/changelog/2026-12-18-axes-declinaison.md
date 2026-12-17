# Axes de déclinaison dans les lignes de variante

> Date : 2026-12-18

Chaque ligne de déclinaison du formulaire produit fournisseur ne propose plus qu'un sélecteur par **axe de déclinaison** applicable au produit, au lieu d'une liste par attribut filtrable (une centaine).

- **Axes proposés** : attributs `is_variant_axis = true` que le produit peut porter, c'est-à-dire ceux de sa catégorie et de ses ancêtres, plus les attributs communs couleur et nuance. Sans catégorie : couleur et nuance seulement. Service : `ProductAttributeService.variantAxes`.
- **Formulaire** : la prop `attributes` des pages `supplier/products/create` et `supplier/products/edit` devient `variantAxes`. Changer de catégorie recharge `facets` **et** `variantAxes` (`router.reload({ only: ['facets', 'variantAxes'] })`).
- **Écriture** (`ProductVariantService`) : une valeur d'un attribut qui n'est pas un axe est **ignorée**, sans erreur, comme un attribut hors catégorie dans la saisie du produit. Raisons : une déclinaison saisie avant ce changement (avec une matière, par exemple) se réenregistre sans 422 que l'écran ne permettrait plus de corriger, et un axe décoché au back-office ne bloque pas l'import d'un flux. Une valeur inconnue reste refusée (422), deux valeurs d'un même axe aussi.
- **Inchangé** : l'import de flux écrit toujours couleur, nuance et taille sur les déclinaisons (ce sont des axes) et l'union des tailles et couleurs au niveau du produit ; les filtres lisent le produit.
- **Types** : `CategoryAttributeRangeType` et `ProductScalarAttributeInput` passent d'`interface` à `type`, comme l'exigent les props de page Inertia (le typecheck des pages produit échouait).
- **Tests** : `tests/unit/product_variants_helpers.spec.ts`, `tests/functional/product_attribute_service.spec.ts`, `tests/functional/product_variant_service.spec.ts`, `tests/functional/supplier_product_variant_axes.spec.ts`, `tests/inertia/product_variants.spec.ts`, `tests/browser/supplier/product_variant_axes.spec.ts`.
