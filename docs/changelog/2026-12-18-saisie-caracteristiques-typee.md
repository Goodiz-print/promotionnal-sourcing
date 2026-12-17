# Saisie typée des caractéristiques produit par catégorie

> Date : 2026-12-18

Le formulaire fournisseur affiche les caractéristiques de la catégorie choisie (et de ses ancêtres), avec une saisie selon leur type : liste, nombre avec unité, oui / non / non renseigné, texte.

- **Formulaire** : changer de catégorie recharge la prop `facets` ; les filtres de recherche s'affichent avant les champs de fiche.
- **Requête** : `attributeScalars` (nombre, oui / non, texte) s'ajoute à `attributeValueIds` dans la création et la mise à jour d'un produit. Les attributs hors catégorie sont ignorés ; une valeur hors type renvoie 422.
- **Import de flux** : les valeurs de liste écrites par l'import sont marquées `feed`. Elles remplacent seulement les lignes du flux et ne recouvrent plus une saisie manuelle (auparavant, un import effaçait toutes les valeurs saisies).
- **Fiche publique** : nombres avec leur unité, oui / non traduits.
- **Tests** : `tests/functional/product_attribute_service.spec.ts`, `tests/unit/product_attributes_helpers.spec.ts`, `tests/unit/transformers/product_scalar_attribute_transformers.spec.ts`, `tests/inertia/supplier_products.spec.ts`, `tests/browser/supplier/product_attributes.spec.ts`.

Non traité dans cette version : complétude, repli de provenance, données de démonstration typées, axes de déclinaison. Voir `docs/catalogue-filters.md`.
