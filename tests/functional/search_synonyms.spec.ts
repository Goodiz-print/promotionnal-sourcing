import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { CategoryFactory } from '#database/factories/category_factory'
import { CertificationFactory } from '#database/factories/certification_factory'
import { CertificationTranslationFactory } from '#database/factories/certification_translation_factory'
import { MarkingTechniqueFactory } from '#database/factories/marking_technique_factory'
import { MarkingTechniqueTranslationFactory } from '#database/factories/marking_technique_translation_factory'
import SearchSynonymService from '#services/search/search_synonym_service'
import { useDatabase } from '#tests/utils/setup'

/**
 * Synonymes métier de la recherche : groupes dérivés du référentiel (noms dans
 * toutes les langues + `synonyms`), poussés dans les réglages du moteur.
 */
test.group('Recherche — synonymes du référentiel', (group) => {
  useDatabase(group, { seed: 'none' })

  async function groups() {
    const service = await app.container.make(SearchSynonymService)
    return service.groups()
  }

  test('sans synonyme déclaré, aucun groupe', async ({ assert }) => {
    await MarkingTechniqueFactory.create()

    assert.deepEqual(await groups(), [])
  })

  test('une entité qui déclare des synonymes donne un groupe avec ses noms traduits', async ({
    assert,
  }) => {
    const technique = await MarkingTechniqueFactory.merge({
      synonyms: ['laser', 'gravure'],
    }).create()
    await MarkingTechniqueTranslationFactory.merge([
      { markingTechniqueId: technique.id, locale: 'fr', name: 'Gravure laser' },
      { markingTechniqueId: technique.id, locale: 'en', name: 'Laser engraving' },
    ]).createMany(2)
    // Sans synonyme : n'apporte aucun groupe, même avec des traductions.
    const silent = await MarkingTechniqueFactory.create()
    await MarkingTechniqueTranslationFactory.merge({
      markingTechniqueId: silent.id,
      locale: 'fr',
      name: 'Broderie',
    }).create()

    const result = await groups()

    assert.lengthOf(result, 1)
    assert.sameMembers(result[0], ['Gravure laser', 'Laser engraving', 'laser', 'gravure'])
  })

  test('catégories et certifications alimentent aussi les synonymes', async ({ assert }) => {
    await CategoryFactory.merge({ synonyms: ['gourde'] }).create()
    const certification = await CertificationFactory.merge({ synonyms: ['bio'] }).create()
    await CertificationTranslationFactory.merge({
      certificationId: certification.id,
      locale: 'fr',
      name: 'Coton biologique',
    }).create()

    const result = await groups()

    assert.lengthOf(result, 2)
    assert.isTrue(result.some((terms) => terms.includes('gourde')))
    assert.isTrue(
      result.some((terms) => terms.includes('bio') && terms.includes('Coton biologique'))
    )
  })
})
