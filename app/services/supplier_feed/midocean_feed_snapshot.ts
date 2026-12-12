/**
 * Midocean : état global de chaque flux à un import (`supplier_feed_snapshots`).
 * Fonctions pures, une par flux. Les données qui ne s'attachent à aucune fiche
 * sont gardées brutes dans `payload` (grille complète de `printpricelist`,
 * libellés multilingues des techniques de `printdata`) : rien n'est perdu.
 * Elles portent des prix nets : jamais transformées vers le front ni indexées.
 */
import { asNode, nodeList } from '#services/supplier_feed/feed_tree'
import { midoceanCurrency } from '#services/supplier_feed/midocean_feed_index'
import { earliestDate, isoDate, openEndedDate } from '#shared/helpers/supplier_feed'
import type { SupplierFeedSnapshotInput } from '#shared/types/supplier_feed'
import type { MidoceanPriceRow, MidoceanRawFeeds } from '#shared/types/supplier_feed_midocean'

/** État vide d'un flux : chaque constructeur surcharge ce que son flux annonce. */
function blankSnapshot(feed: string, recordCount: number): SupplierFeedSnapshotInput {
  return {
    feed,
    sourceDate: null,
    validFrom: null,
    validUntil: null,
    currency: null,
    recordCount,
    payload: null,
  }
}

/** `products/2.0` : nombre de fiches du flux complet (sans date globale). */
export function midoceanProductsSnapshot(products: unknown[]): SupplierFeedSnapshotInput {
  return blankSnapshot('products/2.0', products.length)
}

/**
 * `pricelist/2.0` : date du flux, devise, nombre de SKU et, en `validUntil`,
 * la plus proche des fins de validité des SKU (le détail par SKU est sur
 * `product_variants.price_valid_until`).
 */
export function midoceanPricesSnapshot(feed: unknown): SupplierFeedSnapshotInput {
  const node = asNode(feed)
  const rows = nodeList<MidoceanPriceRow>(node.price)
  return {
    ...blankSnapshot('pricelist/2.0', rows.length),
    sourceDate: isoDate(node.date),
    validUntil: earliestDate(rows.map((row) => openEndedDate(row.valid_until))),
    currency: midoceanCurrency(feed),
  }
}

/** `stock/2.0` : date de mise à jour du stock et nombre de SKU. */
export function midoceanStockSnapshot(feed: unknown): SupplierFeedSnapshotInput {
  const node = asNode(feed)
  return {
    ...blankSnapshot('stock/2.0', nodeList(node.stock).length),
    sourceDate: isoDate(node.modified_at),
  }
}

/** `printdata/1.0` : nombre de fiches marquables et libellés multilingues des techniques. */
export function midoceanPrintDataSnapshot(feed: unknown): SupplierFeedSnapshotInput {
  const node = asNode(feed)
  return {
    ...blankSnapshot('printdata/1.0', nodeList(node.products).length),
    payload: { printing_technique_descriptions: nodeList(node.printing_technique_descriptions) },
  }
}

/**
 * `printpricelist/2.0` : période de validité, devise et grille complète
 * (manutentions avec leur description, techniques avec `pricing_type`,
 * `next_colour_cost_indicator`, `setup_repeat`, `var_costs`, `next_price`).
 */
export function midoceanPrintPricesSnapshot(feed: unknown): SupplierFeedSnapshotInput {
  const node = asNode(feed)
  const techniques = nodeList(node.print_techniques)
  return {
    ...blankSnapshot('printpricelist/2.0', techniques.length),
    validFrom: isoDate(node.pricelist_valid_from),
    validUntil: openEndedDate(node.pricelist_valid_until),
    currency: midoceanCurrency(feed),
    payload: {
      print_manipulations: nodeList(node.print_manipulations),
      print_techniques: techniques,
    },
  }
}

/** États des flux lus ; un flux indisponible (`null`) n'en produit pas. */
export function midoceanFeedSnapshots(feeds: MidoceanRawFeeds): SupplierFeedSnapshotInput[] {
  const annexes: Array<[unknown, (feed: unknown) => SupplierFeedSnapshotInput]> = [
    [feeds.prices, midoceanPricesSnapshot],
    [feeds.stock, midoceanStockSnapshot],
    [feeds.printData, midoceanPrintDataSnapshot],
    [feeds.printPrices, midoceanPrintPricesSnapshot],
  ]
  return [
    midoceanProductsSnapshot(feeds.products),
    ...annexes.filter(([feed]) => feed !== null).map(([feed, build]) => build(feed)),
  ]
}
