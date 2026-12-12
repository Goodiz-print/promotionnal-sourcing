import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Certification from '#models/certification'
import CatalogueCertificationFacetService from '#services/catalogue_certification_facet_service'
import { CERTIFICATION_FACET_FIELD } from '#shared/types/search'
import { useDatabase } from '#tests/utils/setup'

/**
 * Barre de filtres certifications : mise en forme du référentiel fermé avec les
 * compteurs que `CatalogueFacetCountService` a obtenus du moteur (champ
 * `certificationIds`) ; sans distribution, labels sans compteur.
 */
test.group('Barre de filtres certifications', (group) => {
  useDatabase(group, { seed: 'full' })

  async function service() {
    return app.container.make(CatalogueCertificationFacetService)
  }

  test('expose le référentiel des labels, groupés par domaine via leur colonne', async ({
    assert,
  }) => {
    const svc = await service()
    const bar = await svc.forCatalogue({})

    // Le référentiel fermé est renvoyé en entier (~29 labels), avec slug + domaine.
    assert.isAbove(bar.certifications.length, 10)
    const gots = bar.certifications.find((certification) => certification.slug === 'gots')!
    assert.equal(gots.domain, 'textile')
  })

  test('fusionne les compteurs de la distribution dans les labels', async ({ assert }) => {
    const gots = await Certification.findByOrFail('slug', 'gots')
    const fsc = await Certification.findByOrFail('slug', 'fsc')
    const svc = await service()
    const bar = await svc.forCatalogue({ [CERTIFICATION_FACET_FIELD]: { [String(gots.id)]: 5 } })

    assert.isTrue(bar.hasCounts)
    assert.equal(bar.certifications.find((c) => c.id === gots.id)!.count, 5)
    // Un label absent de la distribution est à 0 (masqué côté UI).
    assert.equal(bar.certifications.find((c) => c.id === fsc.id)!.count, 0)
  })

  test('sans distribution (moteur inerte ou injoignable) : labels sans compteur', async ({
    assert,
  }) => {
    const svc = await service()
    const bar = await svc.forCatalogue(null)

    assert.isFalse(bar.hasCounts)
    assert.isAbove(bar.certifications.length, 0)
    assert.isTrue(bar.certifications.every((certification) => certification.count === null))
  })
})
