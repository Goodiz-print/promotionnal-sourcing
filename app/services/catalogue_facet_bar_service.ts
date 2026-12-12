import { inject } from '@adonisjs/core'
import CatalogueFacetsService from '#services/catalogue_facets_service'
import ReferenceDataService from '#services/reference_data_service'
import AttributeValueTransformer from '#transformers/attribute_value_transformer'
import { commonFilterAttributes } from '#shared/helpers/catalogue_facet_counts'
import { resolveTranslation } from '#shared/helpers/translations'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import type { CatalogueBarAttributes, FacetAttributeSource } from '#shared/types/catalogue_filters'

/**
 * Attributs filtrables de la barre du catalogue, **sans compteur** (la mise en
 * forme avec compteurs est `attributeFacetBar`, le comptage
 * `CatalogueFacetCountService`) :
 *
 * - `category` : ceux de la catégorie choisie (propres + hérités,
 *   `CatalogueFacetsService.resolveFilters`) ; vide sans catégorie ;
 * - `common` : couleur (familles, nuances) et matière, communs à tout le
 *   catalogue — lus dans le cache des données de référence, donc disponibles
 *   sans catégorie.
 */
@inject()
export default class CatalogueFacetBarService {
  constructor(
    private facets: CatalogueFacetsService,
    private referenceData: ReferenceDataService
  ) {}

  async attributes(
    categoryId: number | null,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<CatalogueBarAttributes> {
    const [category, common] = await Promise.all([
      categoryId === null ? [] : this.facets.resolveFilters(categoryId, locale),
      this.common(locale),
    ])
    return { category, common }
  }

  /** Couleur et matière depuis le cache, valeurs dans l'ordre du référentiel. */
  private async common(locale: Locale): Promise<FacetAttributeSource[]> {
    const [attributes, values] = await Promise.all([
      this.referenceData.attributes(),
      this.referenceData.attributeValues(),
    ])
    return commonFilterAttributes([...attributes.values()], [...values.values()]).map(
      ({ attribute, values: own }, position) => ({
        attributeId: attribute.id,
        slug: attribute.slug,
        name:
          resolveTranslation(attribute.translations, locale, {
            sourceLocale: attribute.sourceLocale,
          })?.name ?? null,
        type: attribute.type,
        unit: attribute.unit,
        position,
        isDefaultVisible: true,
        isMultiple: attribute.isMultiple,
        filterMode: attribute.filterMode,
        values: own.map((value) => new AttributeValueTransformer(value, locale).toObject()),
        ranges: [],
      })
    )
  }
}
