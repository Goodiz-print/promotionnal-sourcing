import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import supplierFeedsConfig from '#config/supplier_feeds'
import SupplierConnector from '#services/supplier_feed/supplier_connector'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { nodeList } from '#services/supplier_feed/feed_tree'
import { buildMidoceanIndex } from '#services/supplier_feed/midocean_feed_index'
import { midoceanProductWithExtras } from '#services/supplier_feed/midocean_feed_extras'
import { midoceanFeedSnapshots } from '#services/supplier_feed/midocean_feed_snapshot'
import { SupplierConnectorNotConfiguredException } from '#exceptions/supplier_feed_errors'
import type {
  FeedRequestContext,
  FetchCatalogueOptions,
  NormalizedProduct,
  SupplierFeedLocale,
} from '#shared/types/supplier_feed'
import type {
  MidoceanFeedPaths,
  MidoceanProduct,
  MidoceanRawFeeds,
} from '#shared/types/supplier_feed_midocean'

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
 * `midocean_feed_mapper.ts`, les champs sans colonne (archivés dans
 * `product_feed_extras`) dans `midocean_feed_extras.ts`, l'état global de
 * chaque flux (dates, grille de marquage complète) dans
 * `midocean_feed_snapshot.ts` (fonctions pures, testées une à une).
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
    onFeedSnapshot,
  }: FetchCatalogueOptions): Promise<NormalizedProduct[]> {
    const context: FeedRequestContext = { cache: { refresh: refresh ?? false }, onMissingFeed }
    const feeds = await this.loadFeeds(locale, context)
    midoceanFeedSnapshots(feeds).forEach((snapshot) => onFeedSnapshot?.(snapshot))

    const today = DateTime.now().toFormat('yyyy-MM-dd')
    const index = buildMidoceanIndex({ ...feeds, locale, today })
    return nodeList<MidoceanProduct>(feeds.products)
      .slice(0, limit ?? undefined)
      .map((product) => midoceanProductWithExtras(product, index))
  }

  /**
   * Chemins des cinq flux (`products/2.0` dans la langue demandée), par nom :
   * aussi lus depuis le cache local par `node ace supplier:feed-keys`.
   */
  feedPaths(locale: SupplierFeedLocale): MidoceanFeedPaths {
    return {
      products: `products/2.0?language=${locale}`,
      prices: 'pricelist/2.0',
      stock: 'stock/2.0',
      printData: 'printdata/1.0',
      printPrices: 'printpricelist/2.0',
    }
  }

  /** En-têtes d'authentification ; lève sans `MIDOCEAN_API_KEY`. */
  requestHeaders(): Record<string, string> {
    const { apiKey } = supplierFeedsConfig.midocean
    if (!apiKey) {
      throw new SupplierConnectorNotConfiguredException('MIDOCEAN_API_KEY manquant dans .env')
    }
    return { 'x-Gateway-APIKey': apiKey }
  }

  /** Lit les fiches, puis les quatre flux annexes en parallèle (indisponible = `null`). */
  private async loadFeeds(
    locale: SupplierFeedLocale,
    context: FeedRequestContext
  ): Promise<MidoceanRawFeeds> {
    const headers = this.requestHeaders()
    const paths = this.feedPaths(locale)
    const get = (path: string) =>
      this.http.getJson(`${supplierFeedsConfig.midocean.baseUrl}/${path}`, headers, context.cache)
    const read = (feed: string, path: string) => this.optional(feed, context, () => get(path))
    const products = nodeList(await get(paths.products))
    const [prices, stock, printData, printPrices] = await Promise.all([
      read('prix', paths.prices),
      read('stock', paths.stock),
      read('marquage', paths.printData),
      read('prix de marquage', paths.printPrices),
    ])
    return { products, prices, stock, printData, printPrices }
  }
}
