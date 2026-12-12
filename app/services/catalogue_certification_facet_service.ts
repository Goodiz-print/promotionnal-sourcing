import { inject } from '@adonisjs/core'
import ReferenceDataService from '#services/reference_data_service'
import CertificationTransformer from '#transformers/certification_transformer'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import { CERTIFICATION_FACET_FIELD, type FacetDistribution } from '#shared/types/search'
import type { CertificationFacetBarType, CertificationFacetType } from '#shared/types/certification'

/**
 * Barre de filtres **certifications** du catalogue : mise en forme seule. Les
 * labels de conformité sont transverses aux catégories ; la barre part du
 * référentiel fermé (`certifications`, cache des données de référence) enrichi
 * des compteurs que `CatalogueFacetCountService` a obtenus du moteur (champ
 * `certificationIds`, compté **avec** les labels cochés : ils se combinent en ET).
 *
 * `distribution` `null` (moteur inerte ou injoignable) : labels sans compteur
 * (`hasCounts: false`, `count: null`), l'UI les affiche tous.
 */
@inject()
export default class CatalogueCertificationFacetService {
  constructor(private referenceData: ReferenceDataService) {}

  async forCatalogue(
    distribution: FacetDistribution | null,
    locale: Locale = DEFAULT_LOCALE
  ): Promise<CertificationFacetBarType> {
    // Référentiel lu depuis le cache des données de référence (#338), trié par slug.
    const cached = await this.referenceData.certifications()
    const certifications = [...cached.values()]
    if (certifications.length === 0) return { certifications: [], hasCounts: false }

    const counts = distribution ? (distribution[CERTIFICATION_FACET_FIELD] ?? {}) : null
    return {
      certifications: certifications.map((certification) => {
        const label = new CertificationTransformer(certification, locale).toObject()
        return {
          id: label.id,
          slug: label.slug,
          name: label.name,
          domain: label.domain,
          count: counts ? (counts[String(label.id)] ?? 0) : null,
        } satisfies CertificationFacetType
      }),
      hasCounts: counts !== null,
    }
  }
}
