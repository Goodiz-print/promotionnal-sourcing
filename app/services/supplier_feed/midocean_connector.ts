import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import supplierFeedsConfig from '#config/supplier_feeds'
import SupplierConnector from '#services/supplier_feed/supplier_connector'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { nodeList } from '#services/supplier_feed/feed_tree'
import { buildMidoceanIndex } from '#services/supplier_feed/midocean_feed_index'
import { normalizeMidoceanProduct } from '#services/supplier_feed/midocean_feed_mapper'
import { SupplierConnectorNotConfiguredException } from '#exceptions/supplier_feed_errors'
import type {
  FeedRequestContext,
  FetchCatalogueOptions,
  NormalizedProduct,
  SupplierFeedLocale,
} from '#shared/types/supplier_feed'
import type { MidoceanCatalogueIndex, MidoceanProduct } from '#shared/types/supplier_feed_midocean'

/**
 * Midocean : API « gateway » (`https://api.midocean.com/gateway`). Toutes les
 * routes exigent l'en-tête `x-Gateway-APIKey` (secret `MIDOCEAN_API_KEY`) ;
 * les prix sont ceux du compte. `products` et `stock` répondent par une
 * redirection vers un fichier pré-signé, suivie par le client HTTP.
 *
 * - `products/2.0?language=` : fiches (`master_code`) et déclinaisons
 *   (`variants[].sku`), sans pagination (~36 Mo) ;
 * - `pricelist/2.0`, `stock/2.0` : par `sku` ;
 * - `printdata/1.0` (positions et techniques par `master_code`, libellés des
 *   techniques dans toutes les langues) joint à `printpricelist/2.0` par
 *   identifiant de technique et code de manutention.
 *
 * Ce connecteur ne fait que lire les flux : l'indexation des flux annexes est
 * dans `midocean_feed_index.ts`, la traduction des fiches dans
 * `midocean_feed_mapper.ts` (fonctions pures, testées une à une).
 */
@inject()
export default class MidoceanConnector extends SupplierConnector {
  readonly key = 'midocean' as const

  readonly identity = {
    slug: 'midocean',
    name: 'Midocean',
    country: 'NL',
    website: 'https://www.midocean.com',
  }

  constructor(protected http: SupplierHttpClient) {
    super()
  }

  isConfigured(): boolean {
    return Boolean(supplierFeedsConfig.midocean.apiKey)
  }

  async fetchCatalogue({
    limit,
    locale,
    refresh,
    onMissingFeed,
  }: FetchCatalogueOptions): Promise<NormalizedProduct[]> {
    const { apiKey, baseUrl } = supplierFeedsConfig.midocean
    if (!apiKey) {
      throw new SupplierConnectorNotConfiguredException('MIDOCEAN_API_KEY manquant dans .env')
    }
    const headers = { 'x-Gateway-APIKey': apiKey }
    const context: FeedRequestContext = { cache: { refresh: refresh ?? false }, onMissingFeed }

    const productsFeed = await this.http.getJson(
      `${baseUrl}/products/2.0?language=${locale}`,
      headers,
      context.cache
    )
    const products = nodeList<MidoceanProduct>(productsFeed).slice(0, limit ?? undefined)

    const index = await this.loadIndex(locale, headers, context)

    return products.map((product) => normalizeMidoceanProduct(product, index))
  }

  /** Lit les quatre flux annexes en parallèle et les indexe. */
  private async loadIndex(
    locale: SupplierFeedLocale,
    headers: Record<string, string>,
    context: FeedRequestContext
  ): Promise<MidoceanCatalogueIndex> {
    const { baseUrl } = supplierFeedsConfig.midocean
    const read = (feed: string, path: string) =>
      this.optional(feed, context, () =>
        this.http.getJson(`${baseUrl}/${path}`, headers, context.cache)
      )
    const [prices, stock, printData, printPrices] = await Promise.all([
      read('prix', 'pricelist/2.0'),
      read('stock', 'stock/2.0'),
      read('marquage', 'printdata/1.0'),
      read('prix de marquage', 'printpricelist/2.0'),
    ])
    const today = DateTime.now().toFormat('yyyy-MM-dd')
    return buildMidoceanIndex({ locale, today, prices, stock, printData, printPrices })
  }
}
