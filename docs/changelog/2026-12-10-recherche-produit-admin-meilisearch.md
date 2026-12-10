# Recherche produit du back-office par Meilisearch

> Date : 2026-12-10

Issue #340. La recherche de la liste des produits du back-office (`GET /:locale/admin/products?search=…`, `AdminProductService#list`) combinait en `OR` des `ILIKE '%…%'` sur `products`, `product_translations`, `product_variants` et `organizations` : aucun index ne pouvait servir ces motifs, chaque recherche parcourait les trois tables, deux fois avec le `COUNT` de la pagination. Option retenue : Meilisearch (index déjà en place, même comportement que le catalogue), plutôt que `pg_trgm`.

- **Nouvel index** `admin_products_<NODE_ENV>` (`config/search.ts`, `adminIndex`), séparé de l'index public : **tous** les produits, publiés ou non. Document : `id`, `slug`, `reference`, `supplierReference`, `names` (toutes langues), `skus`. Mots-clés seuls (aucun embedder), pas de tolérance aux fautes sur les identifiants.
- **Abstraction** `AdminProductSearchEngine` (classe abstraite) liée dans `providers/search_provider.ts` à `MeilisearchAdminProductEngine` (avec `MEILISEARCH_HOST`) ou `NullAdminProductSearchEngine`. Service `AdminProductIndexService` : `sync`, `reindexAll`, `matchingIds`.
- **Liste** : le moteur renvoie jusqu'à 5000 identifiants (`ADMIN_PRODUCT_SEARCH_MAX_HITS`) ; PostgreSQL applique les autres filtres, le tri par date et la pagination sur `products.id IN (…)`. Le nom d'organisation est cherché dans la table `organizations` (petite) puis par `products.supplier_id` : il n'est pas dans l'index, un renommage ne demande aucune réindexation.
- **Repli** : sans `MEILISEARCH_HOST`, moteur injoignable ou index pas encore construit, la liste refait les `ILIKE` d'origine (panne loggée en `warn`). La recherche admin ne tombe jamais.
- **Synchronisation** : `IndexProductJob` (événement `ProductChanged`) met aussi l'index admin à jour. Tant que l'index admin n'existe pas, ces écritures sont ignorées (pas d'index partiel pris pour complet).
- **Nouvelle commande** `node ace search:reindex-admin` : construit l'index à côté puis l'échange (renommage au premier passage), sans vecteurs. **À lancer une fois au déploiement**, puis après une perte de l'index ou un changement de ses réglages. Ajoutée au seed du staging (`scripts/deploy/clever_seed.sh`).
- **Changement visible** : recherche par mots (préfixe sur le dernier mot) et non plus par sous-chaîne ; un fragment pris au milieu d'un mot ne trouve plus rien, les noms tolèrent les fautes de frappe. Interface inchangée (la recherche part à la validation du formulaire, pas à chaque frappe).
- **Aucune migration**, aucune nouvelle variable d'environnement.
- Tests : `tests/unit/{admin_product_search,meilisearch_admin_product_engine,search_engine_errors}.spec.ts`, `tests/functional/admin_product_search.spec.ts`, groupe « Recherche admin » de `tests/functional/search_reference.spec.ts` (vrai Meilisearch, job CI `test-search`). Détail : `docs/search.md` § « Recherche produit du back-office ».
