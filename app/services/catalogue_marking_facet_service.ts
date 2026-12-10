import { pickCeilings } from '#shared/helpers/catalogue_filters'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import SearchEngine from '#services/search/search_engine'
import ReferenceDataService from '#services/reference_data_service'
import { newProductThreshold } from '#services/new_product_window'
import MarkingTechniqueTransformer from '#transformers/marking_technique_transformer'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import { MOQ_BUCKETS, PRICE_BUCKETS, type ProductDirectoryFilters } from '#shared/types/product'
import {
  MARKING_TECHNIQUE_FACET_FIELD,
  type FacetDistribution,
  type ProductSearchFilter,
} from '#shared/types/search'
import { attributeSelectionsToFilters, bucketsToRanges } from '#shared/helpers/numeric_ranges'
import type { MarkingFacetBarType, MarkingFacetType } from '#shared/types/marking'

/**
 * Barre de filtres **techniques de marquage** du catalogue.
 *
 * Contrairement aux attributs EAV (dependants de la categorie, assembles par
 * `CatalogueFacetBarService`), les techniques de marquage sont **transverses aux
 * categories** : la barre est donc **globale** — disponible sans categorie
 * selectionnee — et pilotee depuis le controleur, pas par `forCategory`. Elle
 * part du referentiel ferme (`marking_techniques`, ~18 techniques) enrichi des
 * **compteurs** issus de la distribution de facettes du moteur
 * (`facetDistribution` sur le champ `markingTechniqueIds`).
 *
 * Moteur de recherche indisponible (inerte ou injoignable) : les techniques sont
 * renvoyees sans compteur (`hasCounts: false`, `count: null`), l'UI les affiche
 * toutes.
 */
@inject()
export default class CatalogueMarkingFacetService {
  constructor(
    private engine: SearchEngine,
    private referenceData: ReferenceDataService
  ) {}

  async forCatalogue(
    filters: ProductDirectoryFilters,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<MarkingFacetBarType> {
    // Référentiel lu depuis le cache des données de référence (#338), trié par slug.
    const byId = await this.referenceData.markingTechniques()
    const techniques = [...byId.values()]
    if (techniques.length === 0) return { techniques: [], hasCounts: false }

    const { distribution, hasCounts } = await this.distributionFor(filters)
    const counts = distribution[MARKING_TECHNIQUE_FACET_FIELD] ?? {}

    return {
      techniques: techniques.map((technique) => {
        const transformed = new MarkingTechniqueTransformer(technique, locale).toObject()
        return {
          id: transformed.id,
          slug: transformed.slug,
          name: transformed.name,
          family: transformed.family,
          count: hasCounts ? (counts[String(transformed.id)] ?? 0) : null,
        } satisfies MarkingFacetType
      }),
      hasCounts,
    }
  }

  /**
   * Compteurs par technique depuis le moteur. La distribution est cadree par les
   * autres filtres de navigation (categorie, terme, made-in-Europe, provenance,
   * nouveautes, eco, certifications) **sans** les techniques deja cochees : une
   * technique cochee garde ainsi un compteur, et les autres restent non nulles
   * (meme raisonnement que la barre de certifications).
   */
  private async distributionFor(
    filters: ProductDirectoryFilters
  ): Promise<{ distribution: FacetDistribution; hasCounts: boolean }> {
    if (!this.engine.enabled) return { distribution: {}, hasCounts: false }

    try {
      const distribution = await this.engine.facetDistribution({
        query: filters.search?.trim() || '',
        filter: this.scopingFilter(filters),
        facets: [MARKING_TECHNIQUE_FACET_FIELD],
      })
      return { distribution, hasCounts: true }
    } catch (error) {
      logger.warn(
        { err: error },
        'marking facet distribution unavailable, serving techniques without counts'
      )
      return { distribution: {}, hasCounts: false }
    }
  }

  /** Filtre de cadrage de la distribution — tous les criteres sauf `markingTechniqueIds`. */
  private scopingFilter(filters: ProductDirectoryFilters): ProductSearchFilter {
    const threshold = newProductThreshold(filters.newOnly)
    return {
      categoryId: filters.categoryId,
      madeInEurope: filters.madeInEurope,
      attributeValueIds: filters.attributeValueIds,
      certificationIds: filters.certificationIds,
      supplierIds: filters.supplierIds,
      originZones: filters.originZones,
      // Statut de stock (plan L98) : cadre aussi la distribution des techniques.
      stockStatuses: filters.stockStatuses,
      // Tranches numeriques (plan L125) : cadrent aussi la distribution des techniques.
      priceRanges: bucketsToRanges(filters.priceBuckets, PRICE_BUCKETS),
      moqRanges: bucketsToRanges(filters.moqBuckets, MOQ_BUCKETS),
      attributeRanges: attributeSelectionsToFilters(filters.attributeRanges),
      releasedAfter: threshold ? Math.trunc(threshold.toSeconds()) : null,
      isEco: filters.ecoOnly,
      ...pickCeilings(filters),
    }
  }
}
