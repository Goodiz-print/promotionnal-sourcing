# Documents PDF des flux fournisseurs (lot 4b)

> Date : 2026-12-13

Les PDF annoncés par les flux fournisseurs (`documents` : chez Midocean, certificats, tests, déclarations de conformité, guides des tailles, notices) sont copiés dans Cellar et listés sur la fiche produit. Détail : [`docs/supplier-feeds.md` § « Documents PDF »](../supplier-feeds.md#documents-pdf).

## Base de données

- Migration `1794000000080_add_source_url_to_product_documents` : colonne `product_documents.source_url` (nullable, 2048 caractères), unique par fiche `(product_id, source_url)`, indexée seule pour retrouver une URL déjà copiée. `NULL` = document déposé à la main.

## Import

- Chaque URL est copiée **une fois** dans Cellar, toutes fiches confondues : une URL déjà connue est réutilisée sans être retéléchargée. Le PDF est compressé par Ghostscript, comme un dépôt manuel.
- Plafond de 20 Mo (`DOCUMENT_MAX_BYTES`), vérifié sur `Content-Length` avant lecture puis sur le contenu reçu. Un PDF trop lourd, injoignable ou sans en-tête `%PDF-` est écarté avec un warning, sans bloquer la fiche.
- Au réimport, le type et le nom sont mis à jour, et un document dont l'URL a disparu du flux est retiré, son fichier purgé s'il n'est plus référencé. Un document déposé à la main n'est jamais touché, et une URL encore annoncée mais en échec garde sa ligne.
- Nouvelle option `supplier:import --skip-documents`. Le dry-run ne télécharge rien.
- `SupplierHttpClient.getBuffer` accepte `maxBytes` et `timeoutMs` (`SupplierFeedFileTooLargeException`) ; `config/supplier_feeds.ts` : `http.documentTimeoutMs` (2 min).

## Affichage

- Section « Fiche technique » de la fiche produit, inchangée : le document importé y apparaît avec son type et un lien vers sa copie Cellar.

## Code

- `app/services/supplier_feed/supplier_document_service.ts` (nouveau) : `resolve` (copies hors transaction) et `syncFromFeed` (rattachement dans la transaction de la fiche), injecté dans `SupplierCatalogueImporter`.
- `shared/helpers/feed_document.ts` : `urlFileName`, `feedDocumentName`, `uniqueFeedDocuments`, `feedDocumentChanges`.
- `shared/helpers/supplier_feed.ts` : `exceedsMaxBytes`.
- `shared/types/supplier_feed.ts` : `ResolvedFeedDocument(s)`, `FeedDocumentRow`, `FeedDocumentChanges`, `FeedDocumentCopy`, `FeedFileDownloadOptions`, `SupplierProductDownloads`, option `skipDocuments`.

## Tests

- `tests/unit/feed_document_helpers.spec.ts`, `tests/unit/supplier_feed_helpers.spec.ts` (`exceedsMaxBytes`), `tests/unit/supplier_http_client.spec.ts` (plafond `maxBytes`).
- `tests/functional/supplier_document_service.spec.ts` : copie unique, réutilisation sans téléchargement, PDF écartés, libération sur échec de stockage, rattachement, retrait, document manuel gardé, fichier partagé non purgé.
- `tests/functional/supplier_feed_import.spec.ts` : rattachement par l'import, réimport sans téléchargement, retrait, `--skip-documents` et dry-run.
- `tests/browser/products/imported_documents.spec.ts` : PDF importé visible dans « Fiche technique », lien vers Cellar, retrouvé au rechargement.
