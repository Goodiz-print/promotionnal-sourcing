import { test } from '@japa/runner'
import {
  catalogueUrlWithoutImage,
  centeredSquareCrop,
  firstImageFile,
  imageSearchTokenFromUrl,
  isFileDrag,
} from '#shared/helpers/image_search_client'

const TOKEN = '0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'

test.group('Recherche par image — helpers du navigateur', () => {
  test('imageSearchTokenFromUrl lit le jeton de l’URL', ({ assert }) => {
    assert.equal(imageSearchTokenFromUrl(`/fr/products?search=mug&image=${TOKEN}`), TOKEN)
    assert.isNull(imageSearchTokenFromUrl('/fr/products?search=mug'))
    assert.isNull(imageSearchTokenFromUrl('/fr/products?image='))
    assert.isNull(imageSearchTokenFromUrl('/fr/dashboard'))
    assert.isNull(imageSearchTokenFromUrl(''))
  })

  test('catalogueUrlWithoutImage retire la photo et garde terme, filtres et tri', ({ assert }) => {
    assert.equal(
      catalogueUrlWithoutImage(
        `/fr/products?search=gourde+inox&image=${TOKEN}&categoryId=3&attributeValueIds=7&attributeValueIds=9&sort=price_asc`
      ),
      '/fr/products?search=gourde+inox&categoryId=3&attributeValueIds=7&attributeValueIds=9&sort=price_asc'
    )
  })

  test('catalogueUrlWithoutImage repart de la première page', ({ assert }) => {
    assert.equal(
      catalogueUrlWithoutImage(`/fr/products?image=${TOKEN}&page=3&ecoOnly=true`),
      '/fr/products?ecoOnly=true'
    )
  })

  test('catalogueUrlWithoutImage : la photo seule laisse le chemin nu', ({ assert }) => {
    assert.equal(catalogueUrlWithoutImage(`/fr/products?image=${TOKEN}`), '/fr/products')
    assert.equal(catalogueUrlWithoutImage('/fr/products'), '/fr/products')
  })

  test('catalogueUrlWithoutImage accepte une URL absolue et rend une URL relative', ({
    assert,
  }) => {
    assert.equal(
      catalogueUrlWithoutImage(`https://example.test/fr/products?image=${TOKEN}&search=mug`),
      '/fr/products?search=mug'
    )
  })

  test('firstImageFile choisit le premier fichier image', ({ assert }) => {
    const pdf = { type: 'application/pdf', name: 'devis.pdf' }
    const png = { type: 'image/png', name: 'photo.png' }
    const jpg = { type: 'image/jpeg', name: 'autre.jpg' }

    assert.equal(firstImageFile([pdf, png, jpg]), png)
    // Forme d'une `FileList` : indexée, avec `length`, sans être un tableau.
    assert.equal(firstImageFile({ 0: pdf, 1: jpg, length: 2 }), jpg)
  })

  test('firstImageFile : rien à envoyer sans fichier image', ({ assert }) => {
    assert.isNull(firstImageFile([{ type: 'text/plain' }, { type: '' }]))
    assert.isNull(firstImageFile([]))
    assert.isNull(firstImageFile(null))
    assert.isNull(firstImageFile(undefined))
  })

  test('isFileDrag : seulement quand des fichiers sont glissés', ({ assert }) => {
    assert.isTrue(isFileDrag(['Files']))
    assert.isTrue(isFileDrag({ 0: 'text/uri-list', 1: 'Files', length: 2 }))
    assert.isFalse(isFileDrag(['text/plain', 'text/html']))
    assert.isFalse(isFileDrag([]))
    assert.isFalse(isFileDrag(undefined))
    assert.isFalse(isFileDrag(null))
  })

  test('centeredSquareCrop cadre le plus grand carré centré', ({ assert }) => {
    assert.deepEqual(centeredSquareCrop(400, 200), { x: 100, y: 0, side: 200 })
    assert.deepEqual(centeredSquareCrop(200, 500), { x: 0, y: 150, side: 200 })
    assert.deepEqual(centeredSquareCrop(96, 96), { x: 0, y: 0, side: 96 })
  })

  test('centeredSquareCrop : image vide ou dimensions invalides', ({ assert }) => {
    assert.isNull(centeredSquareCrop(0, 200))
    assert.isNull(centeredSquareCrop(200, 0))
    assert.isNull(centeredSquareCrop(Number.NaN, 200))
  })
})
