# Suppression d'un produit : fichiers des documents libérés

> Date : 2026-12-13

Supprimer un produit (`DELETE` de la fiche côté fournisseur) laissait les fichiers de ses documents PDF (`product_documents`) sur Cellar : les lignes partaient en cascade, mais leurs objets `storage_objects` restaient `ready` et la reprise planifiée ne les touche jamais.

- `SupplierProductService.delete` libère désormais, dans la transaction de suppression, les fichiers des documents en plus de ceux de la galerie, puis planifie leur purge. Chaque objet n'est libéré qu'une fois, même porté par plusieurs lignes ; un fichier encore utilisé par un autre produit reste en place.
- Tests : `tests/functional/supplier_product_images.spec.ts` (fichier libéré une seule fois, fichier partagé conservé).
- Les fichiers déjà orphelins avant ce correctif ne sont pas rattrapés.
