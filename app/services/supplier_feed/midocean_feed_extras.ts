/**
 * Midocean : champs bruts sans colonne, archivés dans `product_feed_extras`.
 * Calcul **par soustraction** : tout ce qui n'est pas dans
 * `MIDOCEAN_PERSISTED_KEYS` (ni traité à part dans `MIDOCEAN_PARTIAL_KEYS`) est
 * gardé tel quel. Les flux de prix (`pricelist`, `printpricelist`) n'y entrent
 * jamais. Fonctions pures.
 */
import { nodeList } from '#services/supplier_feed/feed_tree'
import {
  midoceanPantone,
  normalizeMidoceanProduct,
} from '#services/supplier_feed/midocean_feed_mapper'
import { cleanString } from '#shared/helpers/supplier_feed'
import { compactFeedNode, feedExtras } from '#shared/helpers/feed_extras'
import type { FeedNode, NormalizedProduct, ProductFeedExtras } from '#shared/types/supplier_feed'
import type {
  MidoceanCatalogueIndex,
  MidoceanDigitalAsset,
  MidoceanKeysByLevel,
  MidoceanPrintPosition,
  MidoceanPrintProduct,
  MidoceanPrintTechnique,
  MidoceanProduct,
  MidoceanStockRow,
  MidoceanVariant,
} from '#shared/types/supplier_feed_midocean'

/**
 * Clés persistées sans perte par le mapper (colonnes, ou clés de jointure et
 * listes redistribuées : `variants`, `printing_positions`). Une clé lue mais
 * transformée avec perte (nom concaténé, code douanier réduit, libellé traduit,
 * catégorie agrégée…) n'y figure pas : elle reste archivée brute.
 * `digital_assets` de la fiche (documents PDF) en est écarté jusqu'au lot 4.
 */
export const MIDOCEAN_PERSISTED_KEYS = {
  product: [
    'master_code',
    'country_of_origin',
    'brand',
    'dimensions',
    'length',
    'length_unit',
    'width',
    'width_unit',
    'height',
    'height_unit',
    'diameter',
    'diameter_unit',
    'gross_weight',
    'gross_weight_unit',
    'net_weight',
    'net_weight_unit',
    'inner_carton_quantity',
    'outer_carton_quantity',
    'carton_length',
    'carton_length_unit',
    'carton_width',
    'carton_width_unit',
    'carton_height',
    'carton_height_unit',
    'carton_volume',
    'carton_volume_unit',
    'carton_gross_weight',
    'carton_gross_weight_unit',
    'commercial_description',
    'gender',
    'packaging_after_printing',
    'liquid_volume',
    'liquid_volume_unit',
    'digital_assets',
    'variants',
  ],
  variant: ['sku', 'color_description', 'color_code', 'gtin'],
  stock: ['sku', 'qty'],
  printProduct: ['master_code', 'printing_positions'],
  position: ['position_id', 'print_size_unit', 'max_print_size_width', 'max_print_size_height'],
  technique: ['default', 'max_colours'],
} as const satisfies MidoceanKeysByLevel

/**
 * Clés persistées **en partie**, archivées par une règle dédiée :
 * `pms_color` seulement quand il vaut `SKIP` (écarté du Pantone), les images
 * de `digital_assets` d'une déclinaison (sans les documents), et
 * `printing_techniques` réduit à ce que la technique n'a pas en colonne.
 */
export const MIDOCEAN_PARTIAL_KEYS = {
  product: [],
  variant: ['pms_color', 'digital_assets'],
  stock: [],
  printProduct: [],
  position: ['printing_techniques'],
  technique: [],
} as const satisfies MidoceanKeysByLevel

/** Clés retirées d'un nœud avant soustraction : persistées ou traitées à part. */
function excludedKeys(level: keyof MidoceanKeysByLevel): string[] {
  return [...MIDOCEAN_PERSISTED_KEYS[level], ...MIDOCEAN_PARTIAL_KEYS[level]]
}

/** Images d'une déclinaison (`subtype`, `url`, `url_highress`), documents exclus. */
export function midoceanImageAssets(assets: unknown): FeedNode[] {
  return nodeList<MidoceanDigitalAsset>(assets)
    .filter((asset) => cleanString(asset.type) === 'image')
    .map((asset) =>
      compactFeedNode({ subtype: asset.subtype, url: asset.url, url_highress: asset.url_highress })
    )
}

/** Extras d'une déclinaison et de sa ligne de stock (sous-clé `stock`). */
export function midoceanVariantExtras(
  variant: MidoceanVariant,
  stock: MidoceanStockRow | undefined
): FeedNode {
  const isSkippedPantone = midoceanPantone(variant.pms_color) === null
  return compactFeedNode({
    ...feedExtras(variant, excludedKeys('variant')),
    pms_color: isSkippedPantone ? variant.pms_color : null,
    digital_assets: midoceanImageAssets(variant.digital_assets),
    stock: stock ? feedExtras(stock, MIDOCEAN_PERSISTED_KEYS.stock) : null,
  })
}

/** Extras d'une position, dont le code brut et les champs sans colonne de ses techniques. */
export function midoceanPositionExtras(position: MidoceanPrintPosition): FeedNode {
  return compactFeedNode({
    ...feedExtras(position, excludedKeys('position')),
    printing_techniques: nodeList<MidoceanPrintTechnique>(position.printing_techniques).map(
      (technique) => feedExtras(technique, MIDOCEAN_PERSISTED_KEYS.technique)
    ),
  })
}

/** Extras non vides indexés par clé ; une clé absente est remplacée par `#<rang>`. */
export function extrasByKey<T extends object>(
  nodes: T[],
  keyOf: (node: T) => unknown,
  extrasOf: (node: T) => FeedNode
): Record<string, FeedNode> {
  return compactFeedNode(
    Object.fromEntries(
      nodes.map((node, rank) => [cleanString(keyOf(node)) ?? `#${rank}`, extrasOf(node)])
    )
  ) as Record<string, FeedNode>
}

/**
 * Extras d'une fiche : champs de la fiche (et de son marquage, sous-clé
 * `printdata`), de ses déclinaisons par SKU (stock compris) et de ses
 * positions de marquage par `position_id`.
 */
export function midoceanExtras(
  product: MidoceanProduct,
  print: MidoceanPrintProduct | undefined,
  stock: Map<string, MidoceanStockRow>
): ProductFeedExtras {
  const variants = nodeList<MidoceanVariant>(product.variants)
  const positions = nodeList<MidoceanPrintPosition>(print?.printing_positions)
  return {
    product: compactFeedNode({
      ...feedExtras(product, excludedKeys('product')),
      printdata: print ? feedExtras(print, excludedKeys('printProduct')) : null,
    }),
    variants: extrasByKey(
      variants,
      (variant) => variant.sku,
      (variant) => midoceanVariantExtras(variant, stock.get(cleanString(variant.sku) ?? ''))
    ),
    positions: extrasByKey(positions, (position) => position.position_id, midoceanPositionExtras),
  }
}

/** Fiche normalisée (`normalizeMidoceanProduct`) accompagnée de ses extras. */
export function midoceanProductWithExtras(
  product: MidoceanProduct,
  index: MidoceanCatalogueIndex
): NormalizedProduct {
  const print = index.printData.get(cleanString(product.master_code) ?? '')
  return {
    ...normalizeMidoceanProduct(product, index),
    feedExtras: midoceanExtras(product, print, index.stockRows),
  }
}
