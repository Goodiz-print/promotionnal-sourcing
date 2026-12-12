import { test } from '@japa/runner'
import ReferenceMatcher from '#shared/helpers/reference_matcher'
import SizeMatcher from '#shared/helpers/size_matcher'
import { variantAttributeValueIds, variantColorIds } from '#shared/helpers/supplier_feed_attributes'
import { normalizedVariant } from '#tests/utils/supplier_feed'

/** Famille « bleu » (1), sa nuance « bleu marine » (2) ; tailles M (10) et L (11). */
const REFS = {
  colors: new ReferenceMatcher([
    { id: 1, labels: ['bleu'], priority: 0 },
    { id: 2, labels: ['bleu marine'], priority: 1 },
  ]),
  sizes: new SizeMatcher([
    { id: 10, slug: 'm', labels: ['M'] },
    { id: 11, slug: 'l', labels: ['L'] },
  ]),
  values: new Map([
    [1, { attributeId: 100, parentValueId: null, slug: 'blue' }],
    [2, { attributeId: 101, parentValueId: 1, slug: 'bleu-marine' }],
    [10, { attributeId: 102, parentValueId: null, slug: 'm' }],
    [11, { attributeId: 102, parentValueId: null, slug: 'l' }],
  ]),
}

test.group('Flux fournisseurs — couleur d’une déclinaison', () => {
  test('une nuance entraîne sa famille', ({ assert }) => {
    assert.deepEqual(
      variantColorIds(normalizedVariant({ colorLabel: 'Bleu marine 02' }), REFS),
      [2, 1]
    )
  })

  test('libellé inconnu : repli sur la famille annoncée, sinon rien', ({ assert }) => {
    const royal = normalizedVariant({ colorLabel: 'Royal', colorGroupLabel: 'Bleu' })
    assert.deepEqual(variantColorIds(royal, REFS), [1])
    const unknown = normalizedVariant({ colorLabel: 'Zorglub', colorGroupLabel: null })
    assert.deepEqual(variantColorIds(unknown, REFS), [])
  })
})

test.group('Flux fournisseurs — valeurs d’attribut d’une déclinaison', () => {
  test('taille simple : sur la déclinaison et dans les facettes', ({ assert }) => {
    const variant = normalizedVariant({ colorLabel: 'Bleu', sizeLabel: 'M' })
    assert.deepEqual(variantAttributeValueIds(variant, REFS), {
      variant: [1, 10],
      facets: [1, 10],
    })
  })

  test('taille double : facettes seulement (une valeur par attribut et déclinaison)', ({
    assert,
  }) => {
    const variant = normalizedVariant({ colorLabel: 'Bleu', sizeLabel: 'M/L' })
    assert.deepEqual(variantAttributeValueIds(variant, REFS), {
      variant: [1],
      facets: [1, 10, 11],
    })
  })

  test('ni couleur ni taille reconnues : aucune valeur', ({ assert }) => {
    const variant = normalizedVariant({ colorLabel: 'Zorglub', sizeLabel: '38' })
    assert.deepEqual(variantAttributeValueIds(variant, REFS), { variant: [], facets: [] })
  })
})
