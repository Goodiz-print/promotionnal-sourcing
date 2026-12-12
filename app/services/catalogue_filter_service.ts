import { inject } from '@adonisjs/core'
import ReferenceDataService from '#services/reference_data_service'
import { newProductWindowStart } from '#services/new_product_window'
import { toEngineFilter } from '#shared/helpers/catalogue_engine_filter'
import { sanitizeAttributeFilters } from '#shared/helpers/catalogue_filters'
import { parseProductDirectoryFilters } from '#shared/helpers/product_search_params'
import type {
  CatalogueFacetKey,
  CatalogueFilterContext,
  CatalogueFilterReferential,
} from '#shared/types/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { ProductSearchFilter } from '#shared/types/search'

/**
 * Filtres du catalogue (ADR 0009) : lecture de l'URL et **traduction unique**
 * vers le filtre résolu que rendent Meilisearch (`buildProductFilter`) et
 * PostgreSQL (`applyProductFilter`).
 *
 * Le service n'apporte que le contexte — le référentiel en cache (attributs,
 * valeurs, catégories) et le début de la fenêtre « Nouveautés » ; la règle vit
 * dans les fonctions pures `sanitizeAttributeFilters` et `toEngineFilter`.
 */
@inject()
export default class CatalogueFilterService {
  constructor(private referenceData: ReferenceDataService) {}

  /**
   * Filtres lus dans la query string, tolérants (jamais d'erreur), débarrassés
   * des tranches et des oui / non dont l'attribut est inconnu du référentiel.
   */
  async read(qs: Record<string, unknown>): Promise<ProductDirectoryFilters> {
    return sanitizeAttributeFilters(parseProductDirectoryFilters(qs), await this.referential())
  }

  /** Contexte de la traduction : référentiel en cache et seuil « Nouveautés ». */
  async context(): Promise<CatalogueFilterContext> {
    return {
      referential: await this.referential(),
      newProductsSince: Math.trunc(newProductWindowStart().toSeconds()),
    }
  }

  /**
   * Filtre résolu pour ces filtres de catalogue. `excluded` : facette en OU dont
   * on compte les valeurs, retirée du filtre.
   */
  async engineFilter(
    filters: ProductDirectoryFilters,
    excluded: CatalogueFacetKey | null = null
  ): Promise<ProductSearchFilter> {
    return toEngineFilter(filters, await this.context(), excluded)
  }

  /**
   * Jeux du cache des données de référence, indexés par identifiant : lus tels
   * quels, sans copie (les modèles portent les champs attendus).
   */
  private async referential(): Promise<CatalogueFilterReferential> {
    const [attributes, values, categories] = await Promise.all([
      this.referenceData.attributes(),
      this.referenceData.attributeValues(),
      this.referenceData.categories(),
    ])
    return { attributes, values, categories }
  }
}
