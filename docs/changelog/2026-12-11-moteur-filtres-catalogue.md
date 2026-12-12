# Moteur des filtres du catalogue : OU dans un filtre, ET entre filtres

> Date : 2026-12-11

Incrément 3 du chantier « filtres du catalogue » (ADR 0009, détail dans `docs/catalogue-filters.md`).

## Comportement

- **OU dans un filtre, ET entre filtres** : cocher deux couleurs, deux matières ou deux fournisseurs élargit la liste ; deux filtres différents la resserrent. Les certifications et les listes multiples en mode `all` exigent toujours toutes les valeurs cochées.
- **Couleur** : une famille cochée retient aussi les produits qui ne portent qu'une de ses nuances ; familles et nuances cochées forment un seul groupe en OU.
- **Provenance** : « Europe » inclut la France. **Catégorie** : une catégorie parente inclut ses sous-catégories.
- **Nouveautés** : fenêtre en mois (6 par défaut), réglable par `CATALOGUE_NEW_PRODUCT_MONTHS` (`config/catalogue.ts`, validée dans `start/env.ts`).
- **Prix** : tranches `< 1 · 1-3 · 3-5 · 5-10 · 10-25 · > 25 €`, et nouveau paramètre `priceFrom` (prix minimum, borne incluse).
- **Quantité minimum** : les tranches `moqBuckets` disparaissent, le plafond `moqMax` les remplace ; l'écran propose les seuils ≤ 25, 50, 100, 250, 500, 1000.
- **Oui / non** : nouveau paramètre `attributeFlagIds` (identifiants des attributs oui / non cochés).

## Filtres retirés

- `madeInEurope` : la case « Fabriqué en Europe » disparaît. Un ancien lien `madeInEurope=1` (ou `=true`) est lu comme la provenance « Europe ».
- `markingTechniqueIds` : la facette « Techniques de marquage » disparaît (service `CatalogueMarkingFacetService`, composant `marking_facet.vue`, prop `markingFacet`). Le paramètre est ignoré.
- Clés de traduction retirées dans les 9 langues : `products.index.madeInEurope`, `products.index.marking`, `common.search.chips.markingTechnique`. Ajoutées : `products.index.moq.any`, `products.index.moq.atMost`.

La colonne `made_in_europe` (zone d'origine, badge, formulaire), le référentiel des techniques de marquage et les positions de marquage ne changent pas.

## Sous le capot

- Une seule traduction des filtres : `CatalogueFilterService` (`read`, `engineFilter`) + `toEngineFilter` (`shared/helpers/catalogue_engine_filter.ts`). Le filtre résolu est rendu par `buildProductFilter` (Meilisearch) et par `applyProductFilter` (`app/services/product_filter_query.ts`, seul constructeur de requête PostgreSQL).
- Compteurs : `CatalogueFacetCountService` remplace les six appels du contrôleur — un appel groupé au moteur, plus un appel par facette en OU filtrée (comptée sans sa propre sélection). Le stock, masqué, n'est plus compté.
- Props de la page catalogue : `categoryFacet` et `commonFacetBar` s'ajoutent ; `numericFacets.moq` porte des seuils (`thresholds`) ; chaque attribut de barre porte `isDefaultVisible`, `isMultiple`, `filterMode`, `flagCount`.
- Interprétation d'une phrase : les techniques de marquage sortent du vocabulaire ; « fabriqué en Europe » pose la zone `europe`.
- Index : aucun champ nouveau, **pas de réindexation**. Un oui vaut `[1]` dans `attributes.<slug>`.

## Tests

Spec de parité `tests/functional/search_filter_parity.spec.ts` contre un vrai Meilisearch (job CI `test-search`) : le moteur et PostgreSQL doivent rendre les mêmes produits pour chaque cas. Parcours navigateur : `tests/browser/products/catalogue_filters.spec.ts`.
