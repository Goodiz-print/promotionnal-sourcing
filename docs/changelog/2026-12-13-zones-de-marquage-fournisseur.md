# Photos et gabarits des zones de marquage (lot 4c)

> Date : 2026-12-13

Les photos et gabarits PDF des zones de marquage annoncés par les flux fournisseurs (Midocean : `printing_positions[]`) sont copiés dans Cellar et affichés dans la section « Marquage » de la fiche produit. Détail : [`docs/supplier-feeds.md` § « Zones de marquage »](../supplier-feeds.md#zones-de-marquage).

## Base de données

- Migration `1794000000081_add_image_to_product_marking_positions` : colonnes `product_marking_positions.image_storage_object_id` (référence `storage_objects`, `SET NULL`) et `image_source_url` (2048 caractères, indexée). Nouvelle entrée de `STORAGE_REFERENCES`, rattachée au fournisseur de la fiche dans la supervision du stockage.

## Import

- Gabarit : ajouté aux documents du flux en `marking_template` (copie unique, 20 Mo, retrait quand il disparaît, comme au lot 4b), puis pointé par la zone (`template_document_id`).
- Photo : une par zone, la zone dessinée d'abord, sinon la photo simple. Copiée une seule fois dans Cellar toutes fiches confondues ; une photo injoignable ou qui n'est pas une image est écartée avec un warning, la zone garde alors sa photo connue.
- `--skip-images` laisse aussi les photos de zone telles quelles, `--skip-documents` les gabarits.
- Les documents sont écrits avant les zones, dans la même transaction.

## Zones réécrites

- `ProductMarkingService.sync` renvoie désormais les pierres tombales des photos libérées. Une zone sans photo fournie (formulaire fournisseur compris) reprend celle de la zone de même nom ; une zone renommée ou retirée perd la sienne, purgée après le commit si plus rien ne la référence.
- `SupplierProductService.update` purge ces photos ; `delete` libère les photos de zone du produit avec sa galerie.
- Le gabarit d'une saisie est contrôlé avant la réécriture des zones (même erreur de validation qu'avant).

## Affichage

- Fiche produit, section « Marquage » : vignette de la photo (lien vers l'image) et lien « Gabarit » vers le PDF, tous deux servis depuis Cellar. `ProductMarkingPositionType` gagne `imageUrl` et `templateUrl` (`null` hors fiche publique).
- Traductions `products.show.markingImageAlt` et `products.show.markingTemplate` dans les 9 langues.

## Code

- `app/services/supplier_feed/supplier_marking_image_service.ts` (nouveau), injecté dans `SupplierCatalogueImporter`.
- `SupplierDocumentService.templateIds` : gabarits de la fiche par URL.
- `ProductMarkingPosition` : relation `image`, scope `forProductPage` (préchargements de la fiche).
- `shared/helpers/feed_marking.ts` (nouveau) : `markingImageUrl`, `markingImageUrls`, `markingTemplateDocuments`, `markingImageInput`, `markingPositionMedia`.
- `shared/helpers/marking.ts` : `positionImage`, `markingImageObjectIds`.
- `shared/helpers/supplier_feed.ts` : `feedImageExtension` (remplace la table locale de l'importeur), `downloadedObjectIds`.
- `shared/types/supplier_feed.ts` : `ResolvedMarkingImages`, `SupplierMarkingMedia`, `SupplierMarkingSync`, `FeedImageFile`, `FEED_IMAGE_EXTENSIONS` ; `SupplierProductDownloads.markingImages`.
- `shared/types/marking.ts` : `MarkingPositionImage`, `PreviousMarkingPosition`, champs photo de `ProductMarkingPositionInput`.

## Tests

- `tests/unit/feed_marking_helpers.spec.ts`, `tests/unit/marking_helpers.spec.ts`, `tests/unit/supplier_feed_helpers.spec.ts`.
- `tests/unit/transformers/product_marking_position_transformer.spec.ts` (nouveau) : forme exacte, URL Cellar, aucune URL ni id d'objet fournisseur exposé.
- `tests/functional/supplier_marking_image_service.spec.ts` : copie unique, repli sur la photo simple, réutilisation sans téléchargement, photos écartées, libération sur échec de stockage.
- `tests/functional/product_marking_service.spec.ts` : photo gardée par le formulaire, remplacée ou perdue (pierre tombale), photo partagée jamais libérée.
- `tests/functional/supplier_product_images.spec.ts` : purge à la mise à jour, libération à la suppression.
- `tests/functional/supplier_document_service.spec.ts` : `templateIds`.
- `tests/functional/supplier_feed_import.spec.ts` : photo et gabarit rattachés, réimport sans téléchargement, `--skip-images` / `--skip-documents`, retrait par le flux.
- `tests/browser/products/imported_marking.spec.ts` : vignette et lien « Gabarit » servis depuis Cellar, retrouvés au rechargement.
