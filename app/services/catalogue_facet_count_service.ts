import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import SearchEngine from '#services/search/search_engine'
import CatalogueFilterService from '#services/catalogue_filter_service'
import CatalogueFacetBarService from '#services/catalogue_facet_bar_service'
import CatalogueCertificationFacetService from '#services/catalogue_certification_facet_service'
import CatalogueSupplierFacetService from '#services/catalogue_supplier_facet_service'
import { toEngineFilter } from '#shared/helpers/catalogue_engine_filter'
import { groupAttributeFilters } from '#shared/helpers/catalogue_filters'
import {
  attributeFacetBar,
  categoryTreeCounts,
  countedFacets,
  enumFacets,
  facetCountCalls,
  numericFacets,
} from '#shared/helpers/catalogue_facet_counts'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import type { CatalogueFacetsType } from '#shared/types/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { FacetDistribution } from '#shared/types/search'

/**
 * **Le** comptage des facettes du catalogue (ADR 0009) : toutes les barres de
 * filtres d'une page, en un minimum d'appels au moteur.
 *
 * - une facette en **OU** (catégorie, provenance, prix, quantité minimum,
 *   fournisseur, couleur, attribut en mode `any`, tranches) est comptée avec
 *   tous les autres filtres, **sans sa propre sélection** ;
 * - une facette en **ET** (certifications, attribut en mode `all`) est comptée
 *   **avec** sa sélection ;
 * - un appel groupé (`facetDistribution` sur plusieurs champs) sert toutes les
 *   facettes sans sélection en OU, puis un appel par facette en OU filtrée
 *   (`facetCountCalls`) ; le stock, masqué, n'est pas compté.
 *
 * Chaque appel reçoit le filtre résolu par la traduction unique
 * (`toEngineFilter`), moins la facette comptée. Les services de facettes ne font
 * que la mise en forme. Moteur inerte ou injoignable : aucune barre n'a de
 * compteur (`hasCounts: false`), l'écran affiche toutes les options.
 */
@inject()
export default class CatalogueFacetCountService {
  constructor(
    private engine: SearchEngine,
    private catalogueFilters: CatalogueFilterService,
    private bar: CatalogueFacetBarService,
    private certifications: CatalogueCertificationFacetService,
    private suppliers: CatalogueSupplierFacetService
  ) {}

  async forCatalogue(
    filters: ProductDirectoryFilters,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<CatalogueFacetsType> {
    const attributes = await this.bar.attributes(filters.categoryId, locale)
    const slugs = [...attributes.category, ...attributes.common].map((attribute) => attribute.slug)
    const distribution = await this.distribution(filters, slugs)
    const [context, certificationFacet, supplierFacet] = await Promise.all([
      this.catalogueFilters.context(),
      this.certifications.forCatalogue(distribution, locale),
      this.suppliers.forCatalogue(filters.supplierIds, distribution, locale),
    ])

    return {
      categoryFacet: categoryTreeCounts(distribution, context.referential.categories),
      facetBar: attributeFacetBar(attributes.category, distribution),
      commonFacetBar: attributeFacetBar(attributes.common, distribution),
      certificationFacet,
      supplierFacet,
      numericFacets: numericFacets(distribution),
      enumFacets: enumFacets(distribution),
    }
  }

  /**
   * Distributions du moteur pour ces filtres, tous champs réunis (chaque champ
   * n'est demandé que par un appel). `attributeSlugs` : attributs à compter en
   * plus des facettes transverses. `null` : moteur inerte ou injoignable.
   */
  async distribution(
    filters: ProductDirectoryFilters,
    attributeSlugs: readonly string[]
  ): Promise<FacetDistribution | null> {
    if (!this.engine.enabled) return null

    const context = await this.catalogueFilters.context()
    const groups = groupAttributeFilters(filters, context.referential)
    const calls = facetCountCalls(countedFacets(filters, groups, attributeSlugs))
    try {
      const distributions = await Promise.all(
        calls.map((call) =>
          this.engine.facetDistribution({
            query: filters.search?.trim() || '',
            filter: toEngineFilter(filters, context, call.excluded),
            facets: call.fields,
          })
        )
      )
      return Object.assign({}, ...distributions)
    } catch (error) {
      logger.warn({ err: error }, 'facet distribution unavailable, serving filters without counts')
      return null
    }
  }
}
