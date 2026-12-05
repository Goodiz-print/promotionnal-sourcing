import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import SearchEngine from '#services/search/search_engine'
import SearchReferenceService from '#services/search/search_reference_service'
import { newProductThreshold } from '#services/new_product_window'
import { pickCeilings } from '#shared/helpers/catalogue_filters'
import { attributeSelectionsToFilters, bucketsToRanges } from '#shared/helpers/numeric_ranges'
import { buildSupplierFacets, facetSupplierIds } from '#shared/helpers/supplier_facet'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import { MOQ_BUCKETS, PRICE_BUCKETS, type ProductDirectoryFilters } from '#shared/types/product'
import {
  SUPPLIER_FACET_FIELD,
  SUPPLIER_FACET_LIMIT,
  type ProductSearchFilter,
} from '#shared/types/search'
import type { SupplierFacetBarType } from '#shared/types/supplier'

/**
 * Facette **fournisseur** du catalogue, transverse aux catégories.
 *
 * Le moteur compte les produits par fournisseur (`facetDistribution` sur
 * `supplierId`), cadré par les autres filtres : on propose les
 * `SUPPLIER_FACET_LIMIT` plus fournis, plus ceux déjà cochés. Seules les fiches
 * publiées sont nommées (`SearchReferenceService.supplierNames`) : l'index peut
 * être en retard sur la base, une fiche masquée n'apparaît donc jamais.
 *
 * Moteur indisponible : les premières fiches publiées par nom, sans compteur.
 */
@inject()
export default class CatalogueSupplierFacetService {
  constructor(
    private engine: SearchEngine,
    private reference: SearchReferenceService
  ) {}

  async forCatalogue(
    filters: ProductDirectoryFilters,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<SupplierFacetBarType> {
    const counts = await this.countsFor(filters)
    if (!counts) return this.withoutCounts(filters, locale)

    const ids = facetSupplierIds(counts, filters.supplierIds, SUPPLIER_FACET_LIMIT)
    const names = await this.reference.supplierNames(locale, { ids })
    return { suppliers: buildSupplierFacets(names, counts), hasCounts: true }
  }

  private async withoutCounts(
    filters: ProductDirectoryFilters,
    locale: Locale
  ): Promise<SupplierFacetBarType> {
    const [listed, selected] = await Promise.all([
      this.reference.supplierNames(locale, { limit: SUPPLIER_FACET_LIMIT }),
      this.reference.supplierNames(locale, { ids: filters.supplierIds }),
    ])
    return { suppliers: buildSupplierFacets({ ...listed, ...selected }, null), hasCounts: false }
  }

  /** Produits par fournisseur selon le moteur ; `null` : moteur inerte ou injoignable. */
  private async countsFor(
    filters: ProductDirectoryFilters
  ): Promise<Record<string, number> | null> {
    if (!this.engine.enabled) return null

    try {
      const distribution = await this.engine.facetDistribution({
        query: filters.search?.trim() || '',
        filter: this.scopingFilter(filters),
        facets: [SUPPLIER_FACET_FIELD],
      })
      return distribution[SUPPLIER_FACET_FIELD] ?? {}
    } catch (error) {
      logger.warn(
        { err: error },
        'supplier facet distribution unavailable, serving suppliers without counts'
      )
      return null
    }
  }

  /** Filtre de cadrage de la distribution : tous les critères sauf `supplierIds`. */
  private scopingFilter(filters: ProductDirectoryFilters): ProductSearchFilter {
    const threshold = newProductThreshold(filters.newOnly)
    return {
      categoryId: filters.categoryId,
      madeInEurope: filters.madeInEurope,
      attributeValueIds: filters.attributeValueIds,
      certificationIds: filters.certificationIds,
      markingTechniqueIds: filters.markingTechniqueIds,
      originZones: filters.originZones,
      stockStatuses: filters.stockStatuses,
      priceRanges: bucketsToRanges(filters.priceBuckets, PRICE_BUCKETS),
      moqRanges: bucketsToRanges(filters.moqBuckets, MOQ_BUCKETS),
      attributeRanges: attributeSelectionsToFilters(filters.attributeRanges),
      releasedAfter: threshold ? Math.trunc(threshold.toSeconds()) : null,
      isEco: filters.ecoOnly,
      ...pickCeilings(filters),
    }
  }
}
