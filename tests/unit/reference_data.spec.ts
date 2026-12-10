import { test } from '@japa/runner'
import {
  freezeSharedModel,
  indexById,
  isReferenceEntryFresh,
  isReferenceEntryReloadable,
  labelsById,
  productReferenceIds,
  referenceKindsOf,
  sourceLocaleLabel,
} from '#shared/helpers/reference_data'
import type { ProductReferenceLinks, ReferenceLabelSource } from '#shared/types/reference_data'

interface Row {
  locale: string
  name: string
}

const byName = (locale: string) => ({ locale, label: (row: Row) => row.name })

const mug: ReferenceLabelSource<Row> = {
  id: 1,
  sourceLocale: 'fr',
  translations: [
    { locale: 'fr', name: 'Mug' },
    { locale: 'en', name: 'Mug (en)' },
  ],
}

const pen: ReferenceLabelSource<Row> = {
  id: 2,
  sourceLocale: 'de',
  translations: [{ locale: 'de', name: 'Kugelschreiber' }],
}

const untranslated: ReferenceLabelSource<Row> = {
  id: 3,
  sourceLocale: 'it',
  translations: [{ locale: 'en', name: 'Only english' }],
}

test.group('reference_data — isReferenceEntryFresh', () => {
  test('fraîche avant son expiration, périmée à partir de celle-ci', ({ assert }) => {
    const entry = { value: Promise.resolve(null), loadedAt: 1_000, expiresAt: 2_000 }

    assert.isTrue(isReferenceEntryFresh(entry, 1_999))
    assert.isFalse(isReferenceEntryFresh(entry, 2_000))
    assert.isFalse(isReferenceEntryFresh(undefined, 0))
  })
})

test.group('reference_data — indexById', () => {
  test('indexe par identifiant en gardant l’ordre de la liste', ({ assert }) => {
    const index = indexById([
      { id: 5, slug: 'b' },
      { id: 2, slug: 'a' },
    ])

    assert.deepEqual([...index.keys()], [5, 2])
    assert.equal(index.get(2)?.slug, 'a')
  })
})

test.group('reference_data — sourceLocaleLabel', () => {
  test('libellé dans la locale demandée', ({ assert }) => {
    assert.equal(sourceLocaleLabel(mug, byName('en')), 'Mug (en)')
  })

  test('locale manquante : repli sur la langue source de l’entité', ({ assert }) => {
    assert.equal(sourceLocaleLabel(pen, byName('fr')), 'Kugelschreiber')
  })

  test('ni la locale ni la langue source : null (pas d’autre repli)', ({ assert }) => {
    assert.isNull(sourceLocaleLabel(untranslated, byName('fr')))
  })
})

test.group('reference_data — labelsById', () => {
  test('libelle les identifiants demandés, écarte les inconnus et les non traduits', ({
    assert,
  }) => {
    const sources = indexById([mug, pen, untranslated])

    assert.deepEqual(labelsById(sources, [2, 1, 3, 99], byName('fr')), {
      1: 'Mug',
      2: 'Kugelschreiber',
    })
  })

  test('aucun identifiant : aucun libellé', ({ assert }) => {
    assert.deepEqual(labelsById(indexById([mug]), [], byName('fr')), {})
  })
})

test.group('reference_data — productReferenceIds', () => {
  test('rassemble les identifiants de la fiche, sans doublon ni valeur nulle', ({ assert }) => {
    const product: ProductReferenceLinks = {
      categoryId: 7,
      productAttributes: [
        { attributeId: 1, attributeValueId: 10 },
        { attributeId: 2, attributeValueId: null },
      ],
      variants: [
        { attributes: [{ attributeId: 1, attributeValueId: 11 }] },
        { attributes: [{ attributeId: 1, attributeValueId: 10 }] },
      ],
      certifications: [{ id: 4 }, { id: 4 }],
      markingPositions: [{ techniques: [{ markingTechniqueId: 3 }] }, { techniques: [] }],
      markingPriceTiers: [{ markingTechniqueId: 3 }, { markingTechniqueId: 8 }],
    }

    assert.deepEqual(productReferenceIds(product), {
      categoryIds: [7],
      attributeIds: [1, 2],
      attributeValueIds: [10, 11],
      certificationIds: [4],
      markingTechniqueIds: [3, 8],
    })
  })

  test('fiche sans lien : listes vides', ({ assert }) => {
    const ids = productReferenceIds({
      categoryId: null,
      productAttributes: [],
      variants: [],
      certifications: [],
      markingPositions: [],
      markingPriceTiers: [],
    })

    assert.deepEqual(ids, {
      categoryIds: [],
      attributeIds: [],
      attributeValueIds: [],
      certificationIds: [],
      markingTechniqueIds: [],
    })
  })
})

test.group('reference_data — referenceKindsOf', () => {
  test('une catégorie invalide aussi la liste des catégories disponibles', ({ assert }) => {
    assert.deepEqual(referenceKindsOf('category'), ['categories', 'availableCategories'])
  })

  test('chaque entité de référence a son jeu', ({ assert }) => {
    assert.deepEqual(referenceKindsOf('attribute'), ['attributes'])
    assert.deepEqual(referenceKindsOf('attribute_value'), ['attributeValues'])
    assert.deepEqual(referenceKindsOf('certification'), ['certifications'])
    assert.deepEqual(referenceKindsOf('marking_technique'), ['markingTechniques'])
  })

  test('un produit ne touche aucun jeu du cache', ({ assert }) => {
    assert.deepEqual(referenceKindsOf('product'), [])
  })
})

test.group('isReferenceEntryReloadable', () => {
  const entry = { value: Promise.resolve(1), loadedAt: 1_000, expiresAt: 61_000 }

  test('une entrée absente est rechargeable', ({ assert }) => {
    assert.isTrue(isReferenceEntryReloadable(undefined, 1_000, 5_000))
  })

  test('rechargeable seulement une fois l’âge minimal atteint', ({ assert }) => {
    assert.isFalse(isReferenceEntryReloadable(entry, 5_999, 5_000))
    assert.isTrue(isReferenceEntryReloadable(entry, 6_000, 5_000))
  })
})

test.group('freezeSharedModel', () => {
  test('fige `$extras` du modèle et de ses traductions, renvoie le même modèle', ({ assert }) => {
    const translation = { $extras: {} as Record<string, unknown> }
    const model = { $extras: {} as Record<string, unknown>, translations: [translation] }

    assert.strictEqual(freezeSharedModel(model), model)
    assert.isTrue(Object.isFrozen(model.$extras))
    assert.isTrue(Object.isFrozen(translation.$extras))
    assert.isFalse(Object.isFrozen(model), 'le modèle reste utilisable par Lucid')
  })

  test('un modèle sans traductions est accepté', ({ assert }) => {
    assert.isTrue(Object.isFrozen(freezeSharedModel({ $extras: {} }).$extras))
  })
})
