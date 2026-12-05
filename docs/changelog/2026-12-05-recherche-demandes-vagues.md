# Recherche : demandes vagues élargies à des produits

**Date** : 5 décembre 2026

## Pourquoi

« Un cadeau pour un salon écolo » ne nomme aucun produit : ni les mots-clés ni l'embedding ne savent quoi remonter. L'interprétation en langage naturel propose désormais des produits concrets à chercher à la place.

## Ce qui change

- **Interprétation** : nouveau champ `suggestedTerms` dans la réponse du modèle (`interpretationSchema`, `interpretationInstructions`), 3 à 5 noms de produits dans la langue de la phrase, gardés seulement quand la phrase ne laisse aucun terme (`sanitizeInterpretation`). Aucun appel supplémentaire.
- **URL** : `GET /:locale/products?search=<phrase>&interpret=1` redirige vers `search=tote bag, gourde, carnet&expandedFrom=<phrase>` (plus les filtres extraits). Nouveau champ `expandedFrom` dans `ProductDirectoryFilters` : il suit les visites du catalogue et n'est lu qu'avec un terme.
- **Journal des recherches** : la phrase tapée est gardée sous la clé `expandedFrom` de `search_events.filters` (`query` porte les produits cherchés) ; le rapport de demande (`/admin/demand`) ne la compte pas parmi les filtres utilisés.
- **Écran** : prop `searchExpansion` (`{ from, terms }` ou `null`) et bandeau `SearchExpansionNotice` — « Recherche élargie à : … » et bouton « Revenir à « … » ». Saisir un autre terme retire l'annonce. Clés `products.searchExpansion.*` dans les 9 langues.
- **Activation** : `AI_SEARCH_INTERPRETATION_ENABLED` (éteint par défaut), comme le reste de l'interprétation.

## Limites

La qualité des propositions dépend du modèle et n'a pas été mesurée avec un vrai modèle ; l'effet d'une recherche élargie a été mesuré sur 4 phrases et 12 fiches de démo (`docs/search.md`, « Demandes vagues »). La phrase est envoyée au fournisseur d'IA : mention de confidentialité à faire avant activation.

## Tests

`tests/unit/{search_interpretation,search_bar,product_search_params,catalogue_filters}.spec.ts`, `tests/functional/search_interpretation.spec.ts`, `tests/inertia/search_expansion_notice.spec.ts`, `tests/browser/search/vague_query.spec.ts`.
