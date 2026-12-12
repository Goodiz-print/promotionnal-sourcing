import { inject } from '@adonisjs/core'
import SearchReferenceService from '#services/search/search_reference_service'
import { buildSupplierFacets, facetSupplierIds } from '#shared/helpers/supplier_facet'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import {
  SUPPLIER_FACET_FIELD,
  SUPPLIER_FACET_LIMIT,
  type FacetDistribution,
} from '#shared/types/search'
import type { SupplierFacetBarType } from '#shared/types/supplier'

/**
 * Facette **fournisseur** du catalogue, transverse aux catégories : mise en
 * forme seule. `CatalogueFacetCountService` a compté les produits par
 * fournisseur (champ `supplierId`, sans les fournisseurs cochés : ils se
 * combinent en OU) ; on propose les `SUPPLIER_FACET_LIMIT` plus fournis, plus
 * ceux déjà cochés. Seules les fiches publiées sont nommées
 * (`SearchReferenceService.supplierNames`) : l'index peut être en retard sur la
 * base, une fiche masquée n'apparaît donc jamais.
 *
 * `distribution` `null` (moteur indisponible) : les premières fiches publiées
 * par nom, sans compteur.
 */
@inject()
export default class CatalogueSupplierFacetService {
  constructor(private reference: SearchReferenceService) {}

  async forCatalogue(
    selectedIds: number[],
    distribution: FacetDistribution | null,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<SupplierFacetBarType> {
    if (!distribution) return this.withoutCounts(selectedIds, locale)

    const counts = distribution[SUPPLIER_FACET_FIELD] ?? {}
    const ids = facetSupplierIds(counts, selectedIds, SUPPLIER_FACET_LIMIT)
    const names = await this.reference.supplierNames(locale, { ids })
    return { suppliers: buildSupplierFacets(names, counts), hasCounts: true }
  }

  private async withoutCounts(
    selectedIds: number[],
    locale: Locale
  ): Promise<SupplierFacetBarType> {
    const [listed, selected] = await Promise.all([
      this.reference.supplierNames(locale, { limit: SUPPLIER_FACET_LIMIT }),
      this.reference.supplierNames(locale, { ids: selectedIds }),
    ])
    return { suppliers: buildSupplierFacets({ ...listed, ...selected }, null), hasCounts: false }
  }
}
