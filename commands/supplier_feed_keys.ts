import { inject } from '@adonisjs/core'
import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import supplierFeedsConfig from '#config/supplier_feeds'
import MidoceanConnector from '#services/supplier_feed/midocean_connector'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import {
  MIDOCEAN_FEED_SCHEMAS,
  MIDOCEAN_VALUE_CHECKS,
  midoceanCategoryDivergences,
} from '#services/supplier_feed/midocean_feed_keys'
import {
  feedKeyStats,
  feedValueStats,
  feedValuesAt,
  formatFeedKeyStats,
  formatFeedValueStats,
  unknownFeedKeys,
} from '#shared/helpers/feed_keys'
import { SupplierConnectorNotConfiguredException } from '#exceptions/supplier_feed_errors'
import { SUPPLIER_FEED_LOCALES, type SupplierFeedLocale } from '#shared/types/supplier_feed'
import type {
  MidoceanCachedFeeds,
  MidoceanFeedPaths,
  MidoceanRawFeeds,
} from '#shared/types/supplier_feed_midocean'

/** Valeurs distinctes affichées par champ contrôlé. */
const VALUES_SHOWN = 10

/**
 * Inventaire des clés **réelles** des flux d'un fournisseur, pour vérifier nos
 * types en local : `node ace supplier:feed-keys midocean`. Lecture seule : lit
 * la copie locale des flux (`tmp/supplier_feeds/`, écrite par un import,
 * `--dry-run` suffit), n'appelle jamais l'API et n'écrit rien.
 *
 * Pour chaque flux : chaque clé, sa fréquence et la nature de ses valeurs ;
 * les clés que nos types ignorent ; les valeurs distinctes de quelques champs
 * **non tarifaires** (fins de validité, `themes`, `top_seller`, `printable`,
 * `type_of_products`) ; les fiches dont les déclinaisons divergent sur
 * `category_level*`. Aucune valeur de prix n'est jamais affichée.
 */
export default class SupplierFeedKeys extends BaseCommand {
  static commandName = 'supplier:feed-keys'
  static description =
    'Liste les clés réelles des flux en cache d’un fournisseur (lecture seule, sans valeur de prix)'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Fournisseur : midocean (seul pris en charge)' })
  declare supplier: string

  @flags.string({
    description: `Langue du flux products (${SUPPLIER_FEED_LOCALES.join(', ')})`,
    default: 'fr',
  })
  declare locale: string

  @inject()
  async run(connector: MidoceanConnector, http: SupplierHttpClient) {
    const headers = this.checkedHeaders(connector)
    if (headers === null) return
    const paths = connector.feedPaths(this.locale as SupplierFeedLocale)
    const feeds = await this.readFeeds(paths, http, headers)
    const cached = (Object.keys(feeds) as Array<keyof MidoceanRawFeeds>).filter(
      (name) => feeds[name] !== null
    )
    if (cached.length === 0) {
      this.fail(
        'Aucun flux en cache : lancez d’abord `node ace supplier:import midocean --dry-run`'
      )
      return
    }
    cached.forEach((name) => this.reportFeed(name, paths[name], feeds[name]))
    if (feeds.products !== null) this.reportCategories(feeds.products)
  }

  /** En-têtes du compte (clé de cache), après contrôle des arguments ; `null` = refusé. */
  private checkedHeaders(connector: MidoceanConnector): Record<string, string> | null {
    if (this.supplier !== 'midocean') {
      this.fail(`Fournisseur non pris en charge « ${this.supplier} » (attendu : midocean)`)
      return null
    }
    if (!(SUPPLIER_FEED_LOCALES as readonly string[]).includes(this.locale)) {
      this.fail(
        `Langue inconnue « ${this.locale} » (attendues : ${SUPPLIER_FEED_LOCALES.join(', ')})`
      )
      return null
    }
    try {
      return connector.requestHeaders()
    } catch (error) {
      if (!(error instanceof SupplierConnectorNotConfiguredException)) throw error
      this.fail(`${error.message} (la clé désigne la copie locale des flux)`)
      return null
    }
  }

  /** Copie locale de chacun des cinq flux (`null` si jamais téléchargé). */
  private async readFeeds(
    paths: MidoceanFeedPaths,
    http: SupplierHttpClient,
    headers: Record<string, string>
  ): Promise<MidoceanCachedFeeds> {
    const { baseUrl } = supplierFeedsConfig.midocean
    const feeds = await Promise.all(
      Object.entries(paths).map(async ([name, path]) => [
        name,
        await http.readCachedJson(`${baseUrl}/${path}`, headers),
      ])
    )
    return Object.fromEntries(feeds) as MidoceanCachedFeeds
  }

  /** Clés d'un flux, clés inconnues de nos types et valeurs des champs contrôlés. */
  private reportFeed(name: keyof MidoceanRawFeeds, path: string, feed: unknown) {
    const stats = feedKeyStats(feed)
    this.logger.info(`${name} (${path}) : ${stats.length} clé(s)`)
    formatFeedKeyStats(stats).forEach((line) => this.logger.log(`  ${line}`))
    const root = Array.isArray(feed) ? '[]' : ''
    const unknown = unknownFeedKeys(stats, MIDOCEAN_FEED_SCHEMAS[name], root)
    const unknownLine = `Clés absentes de nos types : ${unknown.join(', ') || 'aucune'}`
    if (unknown.length > 0) this.logger.warning(unknownLine)
    else this.logger.success(unknownLine)
    const checked = MIDOCEAN_VALUE_CHECKS[name] ?? []
    checked.forEach((fieldPath) => {
      const values = feedValueStats(feedValuesAt(feed, fieldPath))
      const shown = formatFeedValueStats(values, VALUES_SHOWN)
      this.logger.log(`  ${fieldPath} : ${values.length} valeur(s) distincte(s) : ${shown}`)
    })
  }

  /** Fiches dont les déclinaisons divergent sur un niveau de catégorie. */
  private reportCategories(products: unknown) {
    const divergences = midoceanCategoryDivergences(Array.isArray(products) ? products : [])
    Object.entries(divergences).forEach(([level, count]) =>
      this.logger.log(`  ${level} : ${count} fiche(s) dont les déclinaisons divergent`)
    )
  }

  private fail(message: string) {
    this.logger.error(message)
    this.exitCode = 1
  }
}
