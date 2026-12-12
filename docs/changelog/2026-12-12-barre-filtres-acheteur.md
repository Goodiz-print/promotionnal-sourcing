# Barre de filtres de l'acheteur (filtres du catalogue, incrément 4)

> Date : 2026-12-12

La barre de filtres du catalogue (`/:locale/products`) affiche désormais tous les filtres communs sans catégorie, dans l'ordre du classeur, puis les filtres de la sous-catégorie choisie. Détail : [`docs/catalogue-filters.md` § Barre acheteur](../catalogue-filters.md#barre-acheteur-incrément-4). Aucune migration, aucune réindexation, aucune route nouvelle.

## Ce qui change à l'écran

- **Catégorie** : un arbre catégorie > sous-catégorie remplace la liste déroulante. Choisir une catégorie de premier niveau la déplie et retient aussi les produits de ses sous-catégories. Avec le moteur, chaque ligne porte son compteur et une catégorie sans produit pour les filtres en cours est masquée.
- **Provenance** : trois cases (inchangé). « Europe » inclut la France ; une origine inconnue ne tombe sous aucune case.
- **Couleur** : les familles en pastilles, « Plus de couleurs » déplie les nuances. Disponible sans catégorie.
- **Matière** : cases, disponible sans catégorie ; avec le moteur, seules les matières présentes sont proposées.
- **Prix unitaire HT** : les tranches, plus deux champs « Min » et « Max » (pas de curseur). La saisie s'applique à la touche Entrée ou à la sortie du champ.
- **Quantité minimum** : seuils « ≤ N » en boutons radio (un seul choix), « Toutes les quantités » en tête.
- **Éco-responsable**, **Fournisseur** : inchangés.
- **Plus de filtres** : bloc replié qui range « Labels de conformité » (mention « Tous les critères cochés »), « Nouveautés » et les filtres de catégorie non « affichés par défaut ». Il s'ouvre de lui-même quand l'un d'eux est posé.
- **Stock** : toujours masqué (#325).
- **Filtres de la sous-catégorie**, dans l'ordre reçu : cases pour une liste (mention « Tous les critères cochés » quand l'attribut se combine en ET), case « Oui » pour un oui / non, cases pour un nombre à tranches, champs « Min » et « Max » pour un nombre sans tranches. Couleur et matière, liées aussi à la catégorie, ne s'affichent qu'une fois.
- **Pastilles** de la barre de recherche : le prix minimum (« Prix min. 2 € ») et chaque attribut oui / non coché ont maintenant la leur, retirable.

## Code

- **Registre des filtres communs** : `COMMON_FILTER_REGISTRY` (`shared/types/catalogue_filters.ts`) fixe l'ordre et la place de chaque filtre (`default`, `more`, `hidden`) et déclare les slugs `color`, `color-shade` et `material`. `MATERIAL_ATTRIBUTE_SLUG` de `shared/types/certification.ts` et de `shared/helpers/catalogue_spec.ts`, et l'attribut matière de `SearchReferenceService`, le relisent.
- Helpers purs `shared/helpers/catalogue_filter_bar.ts` : `commonFilterKeys`, `layoutBarAttributes` (dédoublonnage couleur / matière), `facetControl`, `buildCategoryTree`, `expandedCategoryId`, `countMoreFilters`, `moqThresholdChoices`, `normalizeBounds`, `attributeBounds`, `withAttributeBounds`, `isFacetOptionVisible` ; `missingParentIds` dans `category_tree.ts`.
- Composants `inertia/components/catalogue/` : `category_tree` (+ `category_tree_item`), `color_swatches` (+ `color_swatch`), `threshold_facet`, `range_inputs`, `more_filters`, `common_filter`, `attribute_filters` ; `facet_group` gère les trois contrôles ; `facet_section` reçoit une mention (`hint`). Nouveau composant du design system : `BaseRadio`.
- `useCatalogueFilters` : `onCategory(id | null)`, `setAttributeBounds(slug, bornes)` ; `toggleAttributeFlag` et `setPriceBounds` sont branchés.
- `ProductCatalogueService.availableCategories` ajoute les parents des sous-catégories qui ont des produits (prop `categories`) ; `featuredCategories` (accueil) continue de ne proposer que des catégories qui ont des produits à elles.
- `SearchReferenceService.labels` rend `attributeFlags` (noms des attributs oui / non cochés) ; types de pastille `priceFrom` et `attributeFlag`.

## Traductions

Clés ajoutées dans les 9 langues : `products.index.color.{title,more,less,shades}`, `allCriteria`, `yes`, `bounds.{min,max}`, `moreFilters`, `lessFilters`, `common.search.chips.{priceFrom,attributeFlag}`. `products.index.price.title` devient « Prix unitaire HT ». Clé retirée : `products.index.quickFilters`.

## Limites connues

- L'intervalle libre d'un attribut numérique passe par `attributeRanges` (`slug:min:max`), comme une tranche : le maximum est **exclu** (`[min, max[`), alors que les bornes de prix sont incluses.
- Sans moteur de recherche, la barre n'a aucun compteur : toutes les options sont proposées, y compris les matières sans produit.

## Tests

`tests/unit/{catalogue_filter_bar,category_tree,search_chips}.spec.ts`, `tests/inertia/{catalogue_filters,catalogue_filter_components,products,use_catalogue_filters,search_filter_chips}.spec.ts`, `tests/functional/{reference_data_version_store,search_interpretation}.spec.ts`, `tests/browser/products/{catalogue_filter_bar,catalogue_filters}.spec.ts`.
