import { test } from '@japa/runner'
import {
  NO_IMAGE_FILTERS,
  facetFilters,
  imageDescriptionInstructions,
  imageDescriptionSchema,
  imageSearchAccess,
  imageSearchQuery,
  imageVocabularyMessage,
  parseImageDescription,
  parseImageFilters,
  parseImageSearchId,
  pickImageVocabulary,
  sanitizeImageDescription,
} from '#shared/helpers/image_search'
import type { SearchVocabulary } from '#shared/types/search_interpretation'

const VOCABULARY: SearchVocabulary = {
  categories: [{ id: 3, label: 'Gourdes' }],
  materials: [{ id: 7, label: 'Inox' }],
  colors: [{ id: 9, label: 'Bleu' }],
  certifications: [{ id: 20, label: 'FSC' }],
  markingTechniques: [{ id: 30, label: 'Gravure' }],
  originZones: ['france', 'europe', 'other'],
}
const UUID = '0b0f7c1e-5a52-4c7e-9d0a-2f6f3f1c9a10'

test.group('Helpers recherche par image', () => {
  test('parseImageSearchId : un UUID, rien d’autre', ({ assert }) => {
    assert.equal(parseImageSearchId(UUID), UUID)
    assert.equal(parseImageSearchId(UUID.toUpperCase()), UUID)
    assert.isNull(parseImageSearchId('1'))
    assert.isNull(parseImageSearchId(`${UUID}' OR 1=1`))
    assert.isNull(parseImageSearchId([UUID]))
    assert.isNull(parseImageSearchId(undefined))
  })

  test('pickImageVocabulary : catégories, matières et couleurs seulement', ({ assert }) => {
    assert.deepEqual(pickImageVocabulary(VOCABULARY), {
      categories: VOCABULARY.categories,
      materials: VOCABULARY.materials,
      colors: VOCABULARY.colors,
    })
  })

  test('imageDescriptionSchema : tous les champs requis, aucun autre admis', ({ assert }) => {
    const schema = imageDescriptionSchema()
    assert.deepEqual(schema.required, ['query', 'categoryId', 'materialIds', 'colorIds'])
    assert.isFalse(schema.additionalProperties)
  })

  test('la consigne cite la langue et interdit de suivre le contenu de la photo', ({ assert }) => {
    const instructions = imageDescriptionInstructions('de')
    assert.include(instructions, 'code "de"')
    assert.include(instructions, 'never')
    assert.include(instructions, 'vocabulary')
  })

  test('imageVocabularyMessage : le référentiel en JSON', ({ assert }) => {
    const vocabulary = pickImageVocabulary(VOCABULARY)
    assert.deepEqual(JSON.parse(imageVocabularyMessage(vocabulary)), { vocabulary })
  })

  test('parseImageDescription : exige des mots-clés non vides', ({ assert }) => {
    assert.deepEqual(parseImageDescription({ query: 'gourde', categoryId: 3 }), {
      query: 'gourde',
      categoryId: 3,
      materialIds: undefined,
      colorIds: undefined,
    })
    assert.isNull(parseImageDescription({ query: '  ' }))
    assert.isNull(parseImageDescription({ categoryId: 3 }))
    assert.isNull(parseImageDescription(['gourde']))
    assert.isNull(parseImageDescription(null))
  })

  test('sanitizeImageDescription : seuls les identifiants du référentiel passent', ({ assert }) => {
    const description = sanitizeImageDescription(
      { query: '  gourde   inox ', categoryId: 3, materialIds: [7, 999], colorIds: [9, 'x'] },
      VOCABULARY
    )
    assert.deepEqual(description, {
      query: 'gourde inox',
      filters: { categoryId: 3, attributeValueIds: [7, 9] },
    })
  })

  test('sanitizeImageDescription : identifiants inconnus ou absents, aucun filtre', ({
    assert,
  }) => {
    const description = sanitizeImageDescription(
      { query: 'gourde', categoryId: 42, materialIds: 'inox', colorIds: undefined },
      VOCABULARY
    )
    assert.deepEqual(description, { query: 'gourde', filters: NO_IMAGE_FILTERS })
  })

  test('sanitizeImageDescription : une matière ne passe pas pour une couleur', ({ assert }) => {
    const description = sanitizeImageDescription(
      { query: 'gourde', materialIds: [9], colorIds: [7] },
      VOCABULARY
    )
    assert.deepEqual(description.filters.attributeValueIds, [])
  })

  test('sanitizeImageDescription : les mots-clés sont bornés à 200 caractères', ({ assert }) => {
    const description = sanitizeImageDescription({ query: 'a'.repeat(500) }, VOCABULARY)
    assert.lengthOf(description.query, 200)
  })

  test('parseImageFilters : forme inattendue, aucun filtre', ({ assert }) => {
    assert.deepEqual(parseImageFilters({ categoryId: 3, attributeValueIds: [7, '9', 2.5] }), {
      categoryId: 3,
      attributeValueIds: [7],
    })
    assert.deepEqual(parseImageFilters({ categoryId: '3' }), NO_IMAGE_FILTERS)
    assert.deepEqual(parseImageFilters(null), NO_IMAGE_FILTERS)
    assert.deepEqual(parseImageFilters('{}'), NO_IMAGE_FILTERS)
  })

  test('imageSearchQuery : similarité, jeton et filtres déduits sans terme', ({ assert }) => {
    const query = imageSearchQuery({
      sessionId: UUID,
      mode: 'similarity',
      query: null,
      filters: { categoryId: 3, attributeValueIds: [7, 9] },
    })
    assert.equal(query.image, UUID)
    assert.equal(query.categoryId, 3)
    assert.deepEqual(query.attributeValueIds, [7, 9])
    assert.isUndefined(query.search)
  })

  test('imageSearchQuery : repli par mots-clés, la description devient le terme', ({ assert }) => {
    const query = imageSearchQuery({
      sessionId: UUID,
      mode: 'keywords',
      query: 'gourde inox',
      filters: NO_IMAGE_FILTERS,
    })
    assert.equal(query.search, 'gourde inox')
    assert.equal(query.image, UUID)
    assert.isUndefined(query.categoryId)
  })

  test('imageSearchAccess : éteint, invitation à se connecter, actif', ({ assert }) => {
    const visitor = { available: true, authenticated: true, verified: true }
    assert.equal(imageSearchAccess(visitor), 'enabled')
    assert.equal(imageSearchAccess({ ...visitor, authenticated: false, verified: false }), 'login')
    assert.equal(imageSearchAccess({ ...visitor, verified: false }), 'off')
    assert.equal(imageSearchAccess({ ...visitor, available: false }), 'off')
  })

  test('facetFilters : par similarité, le terme ne cadre pas les compteurs', ({ assert }) => {
    const filters = { search: 'cadeau client', categoryId: 3 }
    assert.deepEqual(facetFilters(filters, true), { search: null, categoryId: 3 })
    assert.equal(facetFilters(filters, false), filters)
  })
})
