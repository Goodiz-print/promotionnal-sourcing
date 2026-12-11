# Connecteur de flux Midocean (lot 2)

> Date : 2026-12-12

Nouveau connecteur `midocean` de l'import des catalogues fournisseurs : `node ace supplier:import midocean` (et `all`, `pnpm db:populate`). Détail des flux, du mapping et des limites : [`docs/supplier-feeds.md` § Midocean](../supplier-feeds.md#midocean).

## Configuration

- `MIDOCEAN_API_KEY` (secret, optionnel) : clé de l'API « gateway », envoyée dans l'en-tête `x-Gateway-APIKey`. Sans elle le connecteur est ignoré par `supplier:import all`.
- La base `https://api.midocean.com/gateway` est fixée dans `config/supplier_feeds.ts`. Les variables `MIDOCEAN_PRODUCTS_URL`, `MIDOCEAN_PRINTDATA_URL` et `MIDOCEAN_STOCK_URL`, jamais utilisées, sont **supprimées** de `start/env.ts` : les retirer des `.env` qui les portent.

## Flux lus

`products/2.0` (fiches `master_code` et déclinaisons `sku`), `pricelist/2.0`, `stock/2.0`, `printdata/1.0` et `printpricelist/2.0`. Les quatre derniers sont des flux annexes : en échec, ils sont listés au bilan et un import intégral est annulé.

## Ce que le connecteur renseigne

- Fiche : nom (désignation + nom de modèle), description sans HTML, marque, code douane, pays d'origine, matière, catégorie brute sur trois niveaux, statut (nouveauté / fin de série / standard), date de sortie, dimensions, poids net, contenance, genre, conditionnement (emballage, poids brut, cartons intérieur et maître, volume).
- Déclinaisons : SKU, GTIN, couleur (libellé, code, Pantone, famille), taille textile, stock, prochain réassort (date et quantité), prix (palier unique ou paliers dégressifs), images haute résolution dans un ordre stable.
- Marquage : une position par zone (dimensions maximales, photos de zone, gabarit), techniques traduites avec technique par défaut et nombre maximal de couleurs, **prix d'appel** (frais fixes + grille une couleur / une position de la tranche de surface de la zone, majorée du prix de manutention).
- `certificationLabels` et `documents` d'après les documents PDF de la fiche (renseignés, persistés au lot 4).

## Modèle et importeur

- `NormalizedVariant.colorGroupLabel` (nouveau, `null` pour les autres connecteurs) : famille de couleur annoncée par le flux. `SupplierCatalogueImporter` s'y replie quand le libellé de couleur n'est pas reconnu (« Royal » → « Bleu ») ; le libellé du fournisseur reste celui de la déclinaison. Aucune colonne ajoutée.
- Helpers communs (`shared/helpers/supplier_feed.ts`) : `lengthToMm` lit aussi les mètres et décimètres, `volumeToMl`, `roundTo`, `httpUrl` ; `nodeList` dans `feed_tree.ts`.
- Un compte fournisseur fictif `fournisseur-midocean@…` s'ajoute aux comptes du staging (`STAGING_SUPPLIER_ACCOUNTS`).

## Non repris

`themes`, la grille complète des prix de marquage (couleur supplémentaire, réassort) et les champs sans place dans le modèle, listés dans la doc.

## Tests

- `tests/unit/supplier_feed_midocean.spec.ts` : chaque fonction d'index et de traduction (cas nominal et replis).
- `tests/unit/supplier_feed_connectors.spec.ts` : connecteur sur fixture anonymisée à prix fictifs (`tests/fixtures/supplier_feed/midocean/feeds.json`), en-tête et langue, flux annexes en échec, flux produits en échec, connecteur non configuré.
- `tests/unit/supplier_feed_helpers.spec.ts` : nouveaux helpers.
- `tests/functional/supplier_feed_import.spec.ts` : repli sur la famille de couleur, registre à cinq connecteurs.

Aucun écran n'est modifié.
