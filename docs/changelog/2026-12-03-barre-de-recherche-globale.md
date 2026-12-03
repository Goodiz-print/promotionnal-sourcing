# Barre de recherche globale (refonte de la recherche, lot 1)

> Date : 2026-12-03

La recherche de produits quitte la colonne de filtres du catalogue : elle se fait désormais depuis **une barre unique**, dans la barre du haut de toutes les pages et sur la page d'accueil. Premier des trois lots de la refonte (lot 2 : compréhension du langage naturel et aide en cas de zéro résultat ; lot 3 : similarité visuelle).

## Ce qui change pour l'utilisateur

- **Barre du haut partout** : hors catalogue, taper affiche un aperçu de 6 produits sous la barre (flèches pour choisir, Entrée pour ouvrir le catalogue) ; sur le catalogue, la grille se met à jour pendant la frappe, en conservant filtres et tri.
- **Mobile** : une loupe ouvre la recherche en plein écran ; les filtres du catalogue passent dans un tiroir ouvert par « Filtres (n) ».
- **Tri** au-dessus de la grille : pertinence, prix croissant, nouveautés, quantité minimum.
- **Résultats plus justes** : un seuil de pertinence écarte les résultats trop éloignés de la demande (auparavant la recherche complétait toujours la liste avec des produits vaguement proches).
- **On trouve plus de choses** : marque, mots-clés, arguments marketing, SKU et code-barres (GTIN) des variantes, techniques de marquage ; les synonymes saisis dans le back-office (catégories, valeurs d'attribut, certifications, techniques) sont compris par la recherche.
- **Nouveau filtre** « Techniques de marquage ».

## Technique

- **Route** : `GET /:locale/search/preview?q=` (`search.preview`, JSON, sans authentification, 120 requêtes/min) → `SearchPreviewController` → `ProductSearchService#preview`. Réponse `SearchPreviewType` : `{ products: [{ id, slug, name, imageUrl, priceMin, currency }], total, unavailable }`.
- **Catalogue** (`GET /:locale/products`) : nouveaux paramètres `sort` (`relevance` | `price_asc` | `newest` | `moq_asc`) et `markingTechniqueIds[]` ; nouvelles props Inertia `sort` et `markingFacet`. La query string est lue de façon tolérante (`shared/helpers/product_search_params.ts`).
- **Index Meilisearch** : champs `brand`, `keywords`, `marketingPoints`, `skus`, `gtins`, `markingTechniques`, `markingTechniqueIds`, `leadTimeDays` ; `sortableAttributes` (`priceMin`, `releasedAt`, `moq`) ; synonymes ; seuil `rankingScoreThreshold`.
- **Configuration** : `SEARCH_RANKING_SCORE_THRESHOLD` (0,3 par défaut, 0 pour désactiver).
- **Scores sémantiques recalés** : réglage `distribution` de l'embedder (déjà réglé pour le modèle par défaut ; `SEARCH_EMBEDDER_SCORE_MEAN` / `SEARCH_EMBEDDER_SCORE_SIGMA` pour un autre modèle). Une correspondance exacte par mots-clés (marque, SKU) ne passe plus derrière des voisins sémantiques. `search:evaluate` affiche le score de chaque fiche.
- **Journal des recherches** : colonne `search_events.session_key` (empreinte de session) ; les frappes successives d'une même recherche sont fusionnées en une seule ligne ; l'aperçu n'est pas journalisé.
- **Interface** : `inertia/components/search/` (`global_search_bar`, `search_box`, `search_preview_panel`), `base_drawer`, `catalogue/catalogue_toolbar`, `catalogue/marking_facet` ; composables `use_global_search`, `use_search_preview`, `use_catalogue_visit`.

## Au déploiement

1. Migration `add_session_key_to_search_events`.
2. **Réindexation complète obligatoire** : `node ace search:reindex` (nouveaux champs et réglages de l'index).
3. Calibrer le seuil avec `node ace search:evaluate` sur le catalogue réel.

Détail : `docs/search.md`, section « Barre de recherche globale (lot 1) ».
