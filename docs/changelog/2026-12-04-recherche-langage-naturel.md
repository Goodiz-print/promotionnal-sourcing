# Recherche en langage naturel, zéro résultat, recherches récentes et populaires (lot 2)

> Date : 2026-12-04

Suite de la barre de recherche globale (lot 1, `2026-12-03-barre-de-recherche-globale.md`). Détail : `docs/search.md`, section « Barre de recherche globale (lot 2) ».

## Interprétation de la requête à la validation

- **Quand** : à la validation seulement (Entrée, loupe, suggestion choisie), jamais pendant la frappe, et seulement pour une requête d'au moins 3 mots. La barre ajoute alors `interpret=1` à l'URL du catalogue.
- **Comment** : `GET /:locale/products?search=…&interpret=1` fait interpréter la phrase (`SearchInterpretationService`), puis **redirige** vers l'URL du catalogue qui porte le terme résiduel et les filtres extraits. Exemple : « mug céramique moins de 2 € fabriqué en Europe » → `search=mug céramique&categoryId=…&priceMax=2&originZones=france&originZones=europe`. L'URL reste la source de vérité : rechargement, retour arrière et partage du lien fonctionnent sans nouvel appel IA.
- **Abstraction** `SearchQueryInterpreter` (`app/services/search/query_interpreter/`) : drivers Claude et Mistral en sortie structurée (schéma JSON), liés dans `providers/ai_provider.ts` selon la clé d'API présente. La réponse du modèle est toujours revalidée contre le référentiel (`sanitizeInterpretation`) : identifiant inconnu, zone invalide ou nombre négatif sont écartés.
- **Garde-fous** : délai maximal de 3 s puis repli sur la recherche simple ; cache en mémoire par (requête normalisée, langue), 1 h, 500 entrées ; chaque appel tracé dans `ai_calls` (service `search_interpretation`, jamais le texte de la requête).
- **Limite de débit** : 10 appels au modèle par minute et par visiteur (compte, ou adresse IP) ; au-delà, recherche simple.
- **Activation** : `AI_SEARCH_INTERPRETATION_ENABLED=true` + une clé de fournisseur (`ANTHROPIC_API_KEY`, sinon `MISTRAL_API_KEY`). Modèle : `CLAUDE_SEARCH_MODEL` (défaut `claude-haiku-5-5`) ou `MISTRAL_SEARCH_MODEL` (défaut `mistral-small-latest`). Désactivée par défaut ; la prop partagée `searchInterpretation` dit à la barre si elle peut la demander.

## Nouveaux filtres libres

- `priceMax`, `moqMax`, `leadTimeMax` dans `ProductDirectoryFilters` et dans l'URL du catalogue : plafonds à bornes incluses sur le prix du premier palier, la quantité minimale de commande et le délai de production (jours). Appliqués par le moteur (`ceilingClauses`), revérifiés sur PostgreSQL (`applyProductCeilings`), servis aussi en navigation sans terme et pris en compte par les compteurs de facettes. Un produit sans la donnée est écarté ; une valeur supérieure à un milliard est ignorée. Aucune réindexation nécessaire (`priceMin`, `moq` et `leadTimeDays` étaient déjà filtrables).

## Pastilles de filtres

- Prop `searchChips` de la page catalogue (`SearchReferenceService#chips`) : catégorie, plafonds, provenance, valeurs d'attribut, certifications, techniques de marquage, éco-responsable — libellés dans la langue de l'interface.
- Affichées sous la barre de recherche (`search_filter_chips.vue`, second rang de la topbar, mobile compris). Retirer une pastille retire le paramètre de l'URL (`catalogueUrlWithoutChip`).

## Zéro ou peu de résultats

- Prop `searchFallback` (`SearchFallbackService`), calculée seulement pour une recherche par terme, en première page, qui trouve au plus 3 produits :
  - **filtres à relâcher** (`ProductSearchService#relaxations`) : un comptage du moteur par filtre retiré (8 au plus) et un pour « sans aucun filtre » ; seules les variantes qui trouvent des produits sont proposées ;
  - **produits proches** (`ProductSearchService#nearby`) : la même requête sans le seuil de pertinence, 6 produits au plus ; plancher réglable par `SEARCH_NEARBY_SCORE_THRESHOLD` (0 par défaut) ;
  - **catégories suggérées** (`ProductSearchService#categoryDistribution`) : distribution `categoryId` de la requête sans filtre, 4 au plus.
- Écran : `inertia/components/catalogue/search_empty_state.vue` (zéro résultat) et `nearby_products.vue` (sous la grille quand il y a peu de résultats).

## Recherches récentes et populaires

- `GET /:locale/search/suggestions` (JSON, sans authentification, même limite de débit que l'aperçu) → `{ authenticated, recent, popular }`.
- **Récentes** : `search_events` de l'utilisateur connecté (source `catalogue`) ; pour un anonyme, `localStorage` du navigateur (clé `search:recent`, 5 termes, effaçables depuis la barre).
- **Populaires** : nouvelle table `popular_searches` (migration `1794000000045`), recalculée chaque nuit à 4 h 20 par `RefreshPopularSearchesJob` : termes du catalogue des 30 derniers jours ayant trouvé des résultats et saisis par au moins 5 sessions distinctes, par langue, 20 termes gardés par langue.
- Affichées à l'ouverture de la barre vide (`search_suggestions_panel.vue`), navigables aux flèches.

## À faire au déploiement

- `node ace migration:run` (table `popular_searches`). La liste des recherches populaires se remplit au premier passage du job nocturne.
- Avant d'activer l'interprétation en production : compléter la politique de confidentialité (les phrases saisies sont alors transmises au fournisseur du modèle de langage).

## Tests

- Unitaires : `tests/unit/{search_interpretation,search_chips,search_fallback_helper,recent_searches,async_helpers,search_interpretation_cache,claude_search_query_interpreter,mistral_search_query_interpreter}.spec.ts`, compléments dans `catalogue_filters`, `product_search_params`, `search_bar`, `meilisearch_engine`.
- Fonctionnels : `tests/functional/{product_ceiling_filters,search_interpretation,search_fallback,search_suggestions}.spec.ts`, `container_wiring.spec.ts`.
- Vitest : `tests/inertia/{search_box,search_filter_chips,search_suggestions_panel,search_empty_state}.spec.ts`.
- Navigateur : `tests/browser/search/{natural_language,zero_results,suggestions}.spec.ts`.
