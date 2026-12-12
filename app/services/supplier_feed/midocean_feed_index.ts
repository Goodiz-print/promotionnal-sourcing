/**
 * Midocean : indexation des flux annexes (`pricelist`, `stock`, `printdata`,
 * `printpricelist`). Fonctions pures, une par flux, jointes aux fiches par
 * `sku`, `master_code`, identifiant de technique ou code de manutention.
 *
 * Formats : prix à virgule décimale (« 0,45 »), quantités de `printpricelist`
 * à points de milliers (« 1.000 » = 1 000), bornes de surface en cm².
 */
import { asNode, nodeList } from '#services/supplier_feed/feed_tree'
import {
  cleanString,
  indexBy,
  isPresent,
  isoDate,
  openEndedDate,
  parseDecimal,
  parseGroupedInt,
  parsePositiveInt,
  sortedPriceTiers,
} from '#shared/helpers/supplier_feed'
import type { NormalizedPriceTier, SupplierFeedLocale } from '#shared/types/supplier_feed'
import type {
  MidoceanCatalogueIndex,
  MidoceanFeeds,
  MidoceanPriceEntry,
  MidoceanPriceRow,
  MidoceanPrintManipulation,
  MidoceanPrintPriceRange,
  MidoceanPrintProduct,
  MidoceanPrintTechniquePrice,
  MidoceanPrintVarCost,
  MidoceanScale,
  MidoceanStockEntry,
  MidoceanStockRow,
  MidoceanTechniqueDescription,
  MidoceanTechniquePricing,
  MidoceanText,
} from '#shared/types/supplier_feed_midocean'

/**
 * Paliers d'une liste `[{ minimum_quantity, price }]`, triés ; les lignes sans
 * quantité ou sans prix strictement positif sont écartées.
 */
export function midoceanScaleTiers(scales: unknown): NormalizedPriceTier[] {
  return sortedPriceTiers(
    nodeList<MidoceanScale>(scales).flatMap((scale) => {
      const minQuantity = parseGroupedInt(scale.minimum_quantity)
      const unitPrice = parseDecimal(scale.price)
      const isUsable = isPresent(minQuantity) && minQuantity > 0 && (unitPrice ?? 0) > 0
      return isUsable ? [{ minQuantity, unitPrice: unitPrice as number }] : []
    })
  )
}

/** Paliers d'un SKU : ceux de `scale` s'il en a, sinon un palier unique dès 1 pièce. */
export function midoceanPriceTiers(row: MidoceanPriceRow): NormalizedPriceTier[] {
  const scale = midoceanScaleTiers(row.scale)
  if (scale.length > 0) return scale
  const unitPrice = parseDecimal(row.price)
  return unitPrice !== null && unitPrice > 0 ? [{ minQuantity: 1, unitPrice }] : []
}

/**
 * Prix d'un SKU : paliers et fin de validité (`valid_until`, `9999-12-31` et
 * date illisible ramenés à `null`). `null` sans prix exploitable.
 */
export function midoceanPriceEntry(row: MidoceanPriceRow): MidoceanPriceEntry | null {
  const tiers = midoceanPriceTiers(row)
  return tiers.length > 0 ? { tiers, validUntil: openEndedDate(row.valid_until) } : null
}

/** `pricelist/2.0` : paliers et validité par SKU ; un SKU sans prix exploitable est absent. */
export function indexMidoceanPrices(feed: unknown): MidoceanCatalogueIndex['prices'] {
  return indexBy(
    nodeList<MidoceanPriceRow>(asNode(feed).price),
    (row) => cleanString(row.sku),
    midoceanPriceEntry
  )
}

/** Fin de validité de `printpricelist/2.0` (`pricelist_valid_until`), `null` sans échéance. */
export function midoceanMarkingPriceValidUntil(feed: unknown): string | null {
  return openEndedDate(asNode(feed).pricelist_valid_until)
}

/** Devise de `pricelist/2.0`, `EUR` par défaut. */
export function midoceanCurrency(feed: unknown): string {
  return cleanString(asNode(feed).currency)?.toUpperCase() ?? 'EUR'
}

/**
 * Stock d'un SKU et son prochain réassort : la première des deux arrivées
 * annoncées (`first_arrival_*`, puis `next_arrival_*`) datée de `today` ou
 * après ; si toutes sont passées, la première reste renseignée.
 */
export function midoceanStockEntry(row: MidoceanStockRow, today: string): MidoceanStockEntry {
  const arrivals = [
    { date: isoDate(row.first_arrival_date), quantity: row.first_arrival_qty },
    { date: isoDate(row.next_arrival_date), quantity: row.next_arrival_qty },
  ].filter((arrival) => arrival.date !== null)
  const next = arrivals.find((arrival) => (arrival.date as string) >= today) ?? arrivals[0]
  const quantity = parseDecimal(row.qty)
  return {
    quantity: quantity === null ? null : Math.max(0, Math.round(quantity)),
    nextArrivalDate: next?.date ?? null,
    nextArrivalQty: parsePositiveInt(next?.quantity),
  }
}

/** `stock/2.0` : stock et prochain réassort par SKU. */
export function indexMidoceanStock(feed: unknown, today: string): MidoceanCatalogueIndex['stock'] {
  return indexBy(
    nodeList<MidoceanStockRow>(asNode(feed).stock),
    (row) => cleanString(row.sku),
    (row) => midoceanStockEntry(row, today)
  )
}

/** `stock/2.0` : lignes brutes par SKU (réassorts archivés tels quels dans les extras). */
export function indexMidoceanStockRows(feed: unknown): MidoceanCatalogueIndex['stockRows'] {
  return indexBy(
    nodeList<MidoceanStockRow>(asNode(feed).stock),
    (row) => cleanString(row.sku),
    (row) => row
  )
}

/**
 * Libellé d'une technique (`name: [{ fr: … }, { en: … }]`) dans la langue du
 * flux, en anglais à défaut ; `null` sans aucun des deux.
 */
export function midoceanTechniqueLabel(
  description: MidoceanTechniqueDescription,
  locale: SupplierFeedLocale
): string | null {
  const names: Record<string, MidoceanText> = Object.assign(
    {},
    ...nodeList<Record<string, MidoceanText>>(description.name)
  )
  return cleanString(names[locale]) ?? cleanString(names.en)
}

/** `printdata/1.0` : libellé traduit par identifiant de technique. */
export function indexMidoceanTechniqueLabels(
  feed: unknown,
  locale: SupplierFeedLocale
): MidoceanCatalogueIndex['techniqueLabels'] {
  return indexBy(
    nodeList<MidoceanTechniqueDescription>(asNode(feed).printing_technique_descriptions),
    (description) => cleanString(description.id),
    (description) => midoceanTechniqueLabel(description, locale)
  )
}

/** `printdata/1.0` : marquage (positions, manutention, gabarit) par `master_code`. */
export function indexMidoceanPrintData(feed: unknown): MidoceanCatalogueIndex['printData'] {
  return indexBy(
    nodeList<MidoceanPrintProduct>(asNode(feed).products),
    (product) => cleanString(product.master_code),
    (product) => product
  )
}

/** Borne de surface en cm² (« 999.999 » = 999 999, « 12,5 » = 12,5), 0 si illisible. */
export function midoceanArea(value: unknown): number {
  return parseGroupedInt(value) ?? parseDecimal(value) ?? 0
}

/** Tranche de surface d'une technique et sa grille ; `null` sans palier exploitable. */
export function midoceanPrintPriceRange(
  cost: MidoceanPrintVarCost
): MidoceanPrintPriceRange | null {
  const tiers = midoceanScaleTiers(cost.scales)
  if (tiers.length === 0) return null
  return { areaFrom: midoceanArea(cost.area_from), areaTo: midoceanArea(cost.area_to), tiers }
}

/**
 * Prix d'une technique : frais fixes (`setup`) et tranches par surface
 * croissante. Seul le prix d'une couleur / une position est lu : `next_price`
 * (couleur supplémentaire) et `setup_repeat` (réassort) sont ignorés.
 */
export function midoceanTechniquePricing(
  technique: MidoceanPrintTechniquePrice
): MidoceanTechniquePricing {
  const setup = parseDecimal(technique.setup)
  return {
    setupCharge: setup !== null && setup >= 0 ? setup : null,
    ranges: nodeList<MidoceanPrintVarCost>(technique.var_costs)
      .map(midoceanPrintPriceRange)
      .filter(isPresent)
      .sort((a, b) => a.areaFrom - b.areaFrom),
  }
}

/** `printpricelist/2.0` : prix par identifiant de technique. */
export function indexMidoceanPrintPrices(feed: unknown): MidoceanCatalogueIndex['techniquePrices'] {
  return indexBy(
    nodeList<MidoceanPrintTechniquePrice>(asNode(feed).print_techniques),
    (technique) => cleanString(technique.id),
    midoceanTechniquePricing
  )
}

/** `printpricelist/2.0` : prix de manutention par pièce, par code (`A` … `E`, `Z`). */
export function indexMidoceanManipulations(
  feed: unknown
): MidoceanCatalogueIndex['manipulationPrices'] {
  return indexBy(
    nodeList<MidoceanPrintManipulation>(asNode(feed).print_manipulations),
    (manipulation) => cleanString(manipulation.code),
    (manipulation) => {
      const price = parseDecimal(manipulation.price)
      return price !== null && price >= 0 ? price : null
    }
  )
}

/** Indexe tous les flux annexes d'un import (un flux indisponible donne des index vides). */
export function buildMidoceanIndex(feeds: MidoceanFeeds): MidoceanCatalogueIndex {
  return {
    currency: midoceanCurrency(feeds.prices),
    prices: indexMidoceanPrices(feeds.prices),
    markingPriceValidUntil: midoceanMarkingPriceValidUntil(feeds.printPrices),
    stock: indexMidoceanStock(feeds.stock, feeds.today),
    stockRows: indexMidoceanStockRows(feeds.stock),
    printData: indexMidoceanPrintData(feeds.printData),
    techniqueLabels: indexMidoceanTechniqueLabels(feeds.printData, feeds.locale),
    techniquePrices: indexMidoceanPrintPrices(feeds.printPrices),
    manipulationPrices: indexMidoceanManipulations(feeds.printPrices),
  }
}
