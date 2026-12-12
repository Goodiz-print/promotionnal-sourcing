/**
 * Midocean : clés que nos types décrivent, par flux, et contrôles du flux réel
 * proposés par `node ace supplier:feed-keys midocean`. Fonctions pures.
 *
 * Chaque liste de champs est construite depuis un `Record<keyof Interface, true>` :
 * le compilateur refuse un champ oublié ou inventé, la liste suit donc
 * exactement `shared/types/supplier_feed_midocean.ts`.
 */
import { nodeList } from '#services/supplier_feed/feed_tree'
import { feedFieldNames } from '#shared/helpers/feed_keys'
import { cleanString } from '#shared/helpers/supplier_feed'
import type { FeedFieldSet, FeedKeySchema } from '#shared/types/supplier_feed'
import type {
  MidoceanCategoryLevel,
  MidoceanDigitalAsset,
  MidoceanPrintDataFeed,
  MidoceanPrintManipulation,
  MidoceanPrintPosition,
  MidoceanPrintPositionImage,
  MidoceanPrintPriceFeed,
  MidoceanPrintProduct,
  MidoceanPrintTechnique,
  MidoceanPrintTechniquePrice,
  MidoceanPrintVarCost,
  MidoceanPriceFeed,
  MidoceanPriceRow,
  MidoceanProduct,
  MidoceanRawFeeds,
  MidoceanScale,
  MidoceanStockFeed,
  MidoceanStockRow,
  MidoceanTechniqueDescription,
  MidoceanVariant,
} from '#shared/types/supplier_feed_midocean'

const ASSET: FeedFieldSet<MidoceanDigitalAsset> = {
  url: true,
  url_highress: true,
  type: true,
  subtype: true,
}

const VARIANT: FeedFieldSet<MidoceanVariant> = {
  variant_id: true,
  sku: true,
  release_date: true,
  discontinued_date: true,
  product_proposition_category: true,
  category_level1: true,
  category_level2: true,
  category_level3: true,
  color_description: true,
  color_group: true,
  color_code: true,
  pms_color: true,
  plc_status: true,
  plc_status_description: true,
  gtin: true,
  size_textile: true,
  digital_assets: true,
}

const PRODUCT: FeedFieldSet<MidoceanProduct> = {
  master_code: true,
  master_id: true,
  type_of_products: true,
  commodity_code: true,
  number_of_print_positions: true,
  country_of_origin: true,
  brand: true,
  product_name: true,
  category_code: true,
  product_class: true,
  dimensions: true,
  length: true,
  length_unit: true,
  width: true,
  width_unit: true,
  height: true,
  height_unit: true,
  diameter: true,
  diameter_unit: true,
  volume: true,
  volume_unit: true,
  gross_weight: true,
  gross_weight_unit: true,
  net_weight: true,
  net_weight_unit: true,
  inner_carton_quantity: true,
  outer_carton_quantity: true,
  carton_length: true,
  carton_length_unit: true,
  carton_width: true,
  carton_width_unit: true,
  carton_height: true,
  carton_height_unit: true,
  carton_volume: true,
  carton_volume_unit: true,
  carton_gross_weight: true,
  carton_gross_weight_unit: true,
  timestamp: true,
  digital_assets: true,
  short_description: true,
  long_description: true,
  commercial_description: true,
  gender: true,
  material: true,
  packaging_after_printing: true,
  printable: true,
  themes: true,
  liquid_volume: true,
  liquid_volume_unit: true,
  top_seller: true,
  sleeve: true,
  neck: true,
  details_textile: true,
  variants: true,
}

const SCALE: FeedFieldSet<MidoceanScale> = { minimum_quantity: true, price: true, next_price: true }

const PRICE_ROW: FeedFieldSet<MidoceanPriceRow> = {
  sku: true,
  variant_id: true,
  price: true,
  valid_until: true,
  scale: true,
}

const PRICE_FEED: FeedFieldSet<MidoceanPriceFeed> = { currency: true, date: true, price: true }

const STOCK_ROW: FeedFieldSet<MidoceanStockRow> = {
  sku: true,
  qty: true,
  first_arrival_date: true,
  first_arrival_qty: true,
  next_arrival_date: true,
  next_arrival_qty: true,
}

const STOCK_FEED: FeedFieldSet<MidoceanStockFeed> = { modified_at: true, stock: true }

const TECHNIQUE_DESCRIPTION: FeedFieldSet<MidoceanTechniqueDescription> = { id: true, name: true }

const PRINT_TECHNIQUE: FeedFieldSet<MidoceanPrintTechnique> = {
  id: true,
  default: true,
  max_colours: true,
}

const POSITION_IMAGE: FeedFieldSet<MidoceanPrintPositionImage> = {
  print_position_image_blank: true,
  print_position_image_with_area: true,
  variant_color: true,
}

const PRINT_POSITION: FeedFieldSet<MidoceanPrintPosition> = {
  position_id: true,
  print_size_unit: true,
  max_print_size_width: true,
  max_print_size_height: true,
  rotation: true,
  print_position_type: true,
  category: true,
  distance_of_mirror_position: true,
  points: true,
  printing_techniques: true,
  images: true,
}

const PRINT_PRODUCT: FeedFieldSet<MidoceanPrintProduct> = {
  master_code: true,
  master_id: true,
  item_color_numbers: true,
  print_manipulation: true,
  print_template: true,
  printing_positions: true,
}

const PRINT_DATA_FEED: FeedFieldSet<MidoceanPrintDataFeed> = {
  printing_technique_descriptions: true,
  products: true,
}

const VAR_COST: FeedFieldSet<MidoceanPrintVarCost> = {
  range_id: true,
  area_from: true,
  area_to: true,
  scales: true,
}

const TECHNIQUE_PRICE: FeedFieldSet<MidoceanPrintTechniquePrice> = {
  id: true,
  description: true,
  pricing_type: true,
  setup: true,
  setup_repeat: true,
  next_colour_cost_indicator: true,
  var_costs: true,
}

const MANIPULATION: FeedFieldSet<MidoceanPrintManipulation> = {
  code: true,
  description: true,
  price: true,
}

const PRINT_PRICE_FEED: FeedFieldSet<MidoceanPrintPriceFeed> = {
  currency: true,
  pricelist_valid_from: true,
  pricelist_valid_until: true,
  print_manipulations: true,
  print_techniques: true,
}

const assetSchema: FeedKeySchema = { fields: feedFieldNames(ASSET) }

/** Clés connues de chaque flux (un champ sans schéma enfant, comme `points`, est opaque). */
export const MIDOCEAN_FEED_SCHEMAS: Record<keyof MidoceanRawFeeds, FeedKeySchema> = {
  products: {
    fields: feedFieldNames(PRODUCT),
    children: {
      digital_assets: assetSchema,
      variants: { fields: feedFieldNames(VARIANT), children: { digital_assets: assetSchema } },
    },
  },
  prices: {
    fields: feedFieldNames(PRICE_FEED),
    children: {
      price: {
        fields: feedFieldNames(PRICE_ROW),
        children: { scale: { fields: feedFieldNames(SCALE) } },
      },
    },
  },
  stock: {
    fields: feedFieldNames(STOCK_FEED),
    children: { stock: { fields: feedFieldNames(STOCK_ROW) } },
  },
  printData: {
    fields: feedFieldNames(PRINT_DATA_FEED),
    children: {
      printing_technique_descriptions: { fields: feedFieldNames(TECHNIQUE_DESCRIPTION) },
      products: {
        fields: feedFieldNames(PRINT_PRODUCT),
        children: {
          printing_positions: {
            fields: feedFieldNames(PRINT_POSITION),
            children: {
              printing_techniques: { fields: feedFieldNames(PRINT_TECHNIQUE) },
              images: { fields: feedFieldNames(POSITION_IMAGE) },
            },
          },
        },
      },
    },
  },
  printPrices: {
    fields: feedFieldNames(PRINT_PRICE_FEED),
    children: {
      print_manipulations: { fields: feedFieldNames(MANIPULATION) },
      print_techniques: {
        fields: feedFieldNames(TECHNIQUE_PRICE),
        children: {
          var_costs: {
            fields: feedFieldNames(VAR_COST),
            children: { scales: { fields: feedFieldNames(SCALE) } },
          },
        },
      },
    },
  },
}

/**
 * Champs **non tarifaires** dont la commande affiche les valeurs distinctes,
 * par flux : la forme réelle de `themes`, `top_seller`, `printable`,
 * `type_of_products`, et les fins de validité (dates). Aucun prix n'y figure.
 */
export const MIDOCEAN_VALUE_CHECKS: Partial<Record<keyof MidoceanRawFeeds, readonly string[]>> = {
  products: ['[].themes', '[].top_seller', '[].printable', '[].type_of_products'],
  prices: ['price[].valid_until', 'date', 'currency'],
  printPrices: ['pricelist_valid_from', 'pricelist_valid_until', 'currency'],
}

/** Vrai si les déclinaisons d'une fiche annoncent plusieurs valeurs pour ce niveau. */
export function hasDivergentCategory(
  product: MidoceanProduct,
  level: MidoceanCategoryLevel
): boolean {
  const values = nodeList<MidoceanVariant>(product.variants).map((variant) =>
    cleanString(variant[level])
  )
  return new Set(values).size > 1
}

/**
 * Nombre de fiches dont les déclinaisons divergent, par niveau de catégorie :
 * le connecteur ne lit que la catégorie de la première déclinaison.
 */
export function midoceanCategoryDivergences(
  products: unknown[]
): Record<MidoceanCategoryLevel, number> {
  const list = nodeList<MidoceanProduct>(products)
  const count = (level: MidoceanCategoryLevel) =>
    list.filter((product) => hasDivergentCategory(product, level)).length
  return {
    category_level1: count('category_level1'),
    category_level2: count('category_level2'),
    category_level3: count('category_level3'),
  }
}
