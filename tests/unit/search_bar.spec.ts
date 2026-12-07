import { test } from '@japa/runner'
import {
  catalogueUrlWithSearch,
  isSearchableTerm,
  nextActiveIndex,
  normalizeSearchTerm,
  searchTermFromUrl,
} from '#shared/helpers/search_bar'

test.group('Barre de recherche — helpers', () => {
  test('normalizeSearchTerm compacte les espaces', ({ assert }) => {
    assert.equal(normalizeSearchTerm('  mug   céramique '), 'mug céramique')
    assert.equal(normalizeSearchTerm(null), '')
    assert.equal(normalizeSearchTerm(undefined), '')
  })

  test('isSearchableTerm : au moins deux caractères utiles', ({ assert }) => {
    assert.isTrue(isSearchableTerm('mu'))
    assert.isTrue(isSearchableTerm(' mug '))
    assert.isFalse(isSearchableTerm('m'))
    assert.isFalse(isSearchableTerm('  m '))
    assert.isFalse(isSearchableTerm(''))
    assert.isFalse(isSearchableTerm(null))
  })

  test('searchTermFromUrl lit le terme, décodé', ({ assert }) => {
    assert.equal(searchTermFromUrl('/fr/products?search=mug%20bleu&page=2'), 'mug bleu')
    assert.equal(searchTermFromUrl('/fr/products?categoryId=3'), '')
    assert.equal(searchTermFromUrl('/fr/rfqs'), '')
  })

  test('catalogueUrlWithSearch pose le terme et conserve filtres et tri', ({ assert }) => {
    assert.equal(
      catalogueUrlWithSearch('/fr/products?categoryId=3&sort=price_asc', ' gourde  inox '),
      '/fr/products?categoryId=3&sort=price_asc&search=gourde+inox'
    )
  })

  test('catalogueUrlWithSearch remplace le terme et repart de la première page', ({ assert }) => {
    assert.equal(
      catalogueUrlWithSearch('/fr/products?search=mug&page=4&ecoOnly=true', 'tasse'),
      '/fr/products?search=tasse&ecoOnly=true'
    )
  })

  test('catalogueUrlWithSearch conserve les paramètres répétés (facettes)', ({ assert }) => {
    assert.equal(
      catalogueUrlWithSearch('/fr/products?attributeValueIds[]=5&attributeValueIds[]=7', 'stylo'),
      '/fr/products?attributeValueIds%5B%5D=5&attributeValueIds%5B%5D=7&search=stylo'
    )
  })

  test('catalogueUrlWithSearch : terme vide, le paramètre disparaît', ({ assert }) => {
    assert.equal(catalogueUrlWithSearch('/fr/products?search=mug&page=2', '  '), '/fr/products')
    assert.equal(
      catalogueUrlWithSearch('/fr/products?search=mug&categoryId=3', ''),
      '/fr/products?categoryId=3'
    )
  })

  test('nextActiveIndex boucle aux extrémités', ({ assert }) => {
    assert.equal(nextActiveIndex(-1, 1, 3), 0)
    assert.equal(nextActiveIndex(-1, -1, 3), 2)
    assert.equal(nextActiveIndex(2, 1, 3), 0)
    assert.equal(nextActiveIndex(0, -1, 3), 2)
    assert.equal(nextActiveIndex(1, 1, 3), 2)
    assert.equal(nextActiveIndex(0, 1, 0), -1)
  })

  test('catalogueUrlWithSearch : `interpret` demande l’interprétation de la phrase', ({
    assert,
  }) => {
    assert.equal(
      catalogueUrlWithSearch('/fr/products?sort=newest', 'mug moins de 2 €', true),
      '/fr/products?sort=newest&search=mug+moins+de+2+%E2%82%AC&interpret=1'
    )
  })

  test('catalogueUrlWithSearch ne laisse jamais traîner `interpret`', ({ assert }) => {
    // Frappe en direct après une validation : le paramètre est retiré.
    assert.equal(
      catalogueUrlWithSearch('/fr/products?search=mug&interpret=1', 'mug bleu'),
      '/fr/products?search=mug+bleu'
    )
    // Terme vide : rien à interpréter.
    assert.equal(catalogueUrlWithSearch('/fr/products', '  ', true), '/fr/products')
  })

  test('catalogueUrlWithSearch : un nouveau terme oublie la phrase d’origine élargie', ({
    assert,
  }) => {
    assert.equal(
      catalogueUrlWithSearch(
        '/fr/products?search=tote+bag%2C+gourde&expandedFrom=cadeau+%C3%A9colo&ecoOnly=true',
        'cadeau écolo'
      ),
      '/fr/products?search=cadeau+%C3%A9colo&ecoOnly=true'
    )
  })
})
