# Catalogue : 24 produits par page

> Date : 2026-12-08

La page catalogue et ses résultats de recherche (`products.index`) affichent désormais
**24 produits par page** au lieu de 12 (constante `CATALOGUE_PER_PAGE`, `shared/types/product.ts`).

- La grille passe à **4 colonnes** sur très grand écran (`2xl`), 3 en `xl`, 2 en `sm`.
- Le squelette de chargement affiche 8 cartes.
- La pagination (`?page=`) et la recherche Meilisearch reprennent la même taille de page.
