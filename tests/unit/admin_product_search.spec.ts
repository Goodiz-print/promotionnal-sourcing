import { test } from '@japa/runner'
import {
  missingDocumentIds,
  toAdminProductSearchDocuments,
  valuesByProduct,
} from '#shared/helpers/admin_product_search'

test.group('valuesByProduct', () => {
  test('regroupe par produit, dédoublonne et écarte les valeurs vides', ({ assert }) => {
    const groups = valuesByProduct([
      { product_id: 1, value: 'Stylo' },
      { product_id: 2, value: 'Mug' },
      { product_id: 1, value: ' Stylo ' },
      { product_id: 1, value: 'Pen' },
      { product_id: 1, value: null },
      { product_id: 2, value: '  ' },
    ])

    assert.deepEqual(groups.get(1), ['Stylo', 'Pen'])
    assert.deepEqual(groups.get(2), ['Mug'])
  })

  test('aucune ligne, aucun groupe', ({ assert }) => {
    assert.equal(valuesByProduct([]).size, 0)
  })
})

test.group('toAdminProductSearchDocuments', () => {
  test('construit un document par produit, dans l’ordre des produits', ({ assert }) => {
    const documents = toAdminProductSearchDocuments({
      products: [
        { id: 2, slug: 'mug', reference: 'PS-0002', supplier_reference: 'M-1' },
        { id: 1, slug: 'stylo', reference: 'PS-0001', supplier_reference: 'S-1' },
      ],
      names: [
        { product_id: 1, value: 'Stylo' },
        { product_id: 1, value: 'Pen' },
        { product_id: 2, value: 'Mug' },
      ],
      skus: [{ product_id: 1, value: 'S-1-BLEU' }],
    })

    assert.deepEqual(documents, [
      {
        id: 2,
        slug: 'mug',
        reference: 'PS-0002',
        supplierReference: 'M-1',
        names: ['Mug'],
        skus: [],
      },
      {
        id: 1,
        slug: 'stylo',
        reference: 'PS-0001',
        supplierReference: 'S-1',
        names: ['Stylo', 'Pen'],
        skus: ['S-1-BLEU'],
      },
    ])
  })

  test('n’expose que les champs cherchés', ({ assert }) => {
    const [document] = toAdminProductSearchDocuments({
      products: [{ id: 1, slug: 's', reference: 'r', supplier_reference: 'sr' }],
      names: [],
      skus: [],
    })

    assert.sameMembers(Object.keys(document), [
      'id',
      'slug',
      'reference',
      'supplierReference',
      'names',
      'skus',
    ])
  })
})

test.group('missingDocumentIds', () => {
  test('renvoie les identifiants sans document (produits supprimés)', ({ assert }) => {
    assert.deepEqual(missingDocumentIds([1, 2, 3], [{ id: 2 }]), [1, 3])
  })

  test('tous présents : rien à retirer', ({ assert }) => {
    assert.deepEqual(missingDocumentIds([1], [{ id: 1 }]), [])
  })
})
