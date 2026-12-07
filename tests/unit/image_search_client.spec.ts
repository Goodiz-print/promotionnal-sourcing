import { test } from '@japa/runner'
import {
  catalogueUrlWithoutImage,
  centeredSquareCrop,
  firstImageFile,
  imageSearchTokenFromUrl,
  isFileDrag,
  parseStoredThumbnails,
  withThumbnail,
  withoutThumbnail,
} from '#shared/helpers/image_search_client'

const TOKEN = '0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'
const OTHER_TOKEN = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const THUMBNAIL_A = 'data:image/jpeg;base64,AAAA'
const THUMBNAIL_B = 'data:image/jpeg;base64,BBBB'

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

  test('parseStoredThumbnails relit les miniatures rangées par jeton, dans l’ordre', ({
    assert,
  }) => {
    const stored = JSON.stringify({ [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B })

    const thumbnails = parseStoredThumbnails(stored)

    assert.deepEqual(thumbnails, { [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B })
    assert.deepEqual(Object.keys(thumbnails), [TOKEN, OTHER_TOKEN])
  })

  test('parseStoredThumbnails : valeur absente, illisible ou qui n’est pas un objet', ({
    assert,
  }) => {
    assert.deepEqual(parseStoredThumbnails(null), {})
    assert.deepEqual(parseStoredThumbnails(''), {})
    assert.deepEqual(parseStoredThumbnails('{"jeton":'), {})
    // Ancien format : la data URL de la dernière photo, nue.
    assert.deepEqual(parseStoredThumbnails(THUMBNAIL_A), {})
    assert.deepEqual(parseStoredThumbnails(JSON.stringify(THUMBNAIL_A)), {})
    assert.deepEqual(parseStoredThumbnails('null'), {})
    assert.deepEqual(parseStoredThumbnails('42'), {})
    assert.deepEqual(parseStoredThumbnails(JSON.stringify([THUMBNAIL_A])), {})
  })

  test('parseStoredThumbnails écarte les entrées qui ne sont pas une data URL d’image', ({
    assert,
  }) => {
    const stored = JSON.stringify({
      a: THUMBNAIL_A,
      b: 42,
      c: null,
      d: { nested: THUMBNAIL_A },
      e: 'https://example.test/photo.jpg',
      f: 'data:text/html,<script>',
      g: '',
    })

    assert.deepEqual(parseStoredThumbnails(stored), { a: THUMBNAIL_A })
  })

  test('withThumbnail ajoute la miniature en dernier, sans muter la table', ({ assert }) => {
    const thumbnails = { [TOKEN]: THUMBNAIL_A }

    const next = withThumbnail(thumbnails, { token: OTHER_TOKEN, dataUrl: THUMBNAIL_B })

    assert.deepEqual(next, { [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B })
    assert.deepEqual(Object.keys(next), [TOKEN, OTHER_TOKEN])
    assert.deepEqual(thumbnails, { [TOKEN]: THUMBNAIL_A })
    assert.deepEqual(withThumbnail({}, { token: TOKEN, dataUrl: THUMBNAIL_A }), {
      [TOKEN]: THUMBNAIL_A,
    })
  })

  test('withThumbnail réinsère en dernier un jeton déjà connu', ({ assert }) => {
    const thumbnails = { [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B }

    const next = withThumbnail(thumbnails, { token: TOKEN, dataUrl: THUMBNAIL_B })

    assert.deepEqual(Object.keys(next), [OTHER_TOKEN, TOKEN])
    assert.equal(next[TOKEN], THUMBNAIL_B)
  })

  test('withThumbnail évince les plus anciennes au-delà de 5 par défaut', ({ assert }) => {
    const tokens = ['t1', 't2', 't3', 't4', 't5', 't6', 't7']

    const thumbnails = tokens.reduce<Record<string, string>>(
      (table, token) => withThumbnail(table, { token: token, dataUrl: `${THUMBNAIL_A}${token}` }),
      {}
    )

    assert.deepEqual(Object.keys(thumbnails), ['t3', 't4', 't5', 't6', 't7'])
    assert.equal(thumbnails.t7, `${THUMBNAIL_A}t7`)
  })

  test('withThumbnail respecte une borne explicite', ({ assert }) => {
    const thumbnails = { a: THUMBNAIL_A, b: THUMBNAIL_B }

    assert.deepEqual(
      Object.keys(withThumbnail(thumbnails, { token: 'c', dataUrl: THUMBNAIL_A }, 2)),
      ['b', 'c']
    )
    assert.deepEqual(withThumbnail(thumbnails, { token: 'c', dataUrl: THUMBNAIL_A }, 1), {
      c: THUMBNAIL_A,
    })
    // Un jeton déjà connu ne compte pas deux fois : rien n'est évincé.
    assert.deepEqual(
      Object.keys(withThumbnail(thumbnails, { token: 'a', dataUrl: THUMBNAIL_B }, 2)),
      ['b', 'a']
    )
    assert.deepEqual(withThumbnail(thumbnails, { token: 'c', dataUrl: THUMBNAIL_A }, 0), {})
    assert.deepEqual(withThumbnail(thumbnails, { token: 'c', dataUrl: THUMBNAIL_A }, -1), {})
  })

  test('withoutThumbnail retire ce jeton seulement, sans muter la table', ({ assert }) => {
    const thumbnails = { [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B }

    assert.deepEqual(withoutThumbnail(thumbnails, TOKEN), { [OTHER_TOKEN]: THUMBNAIL_B })
    assert.deepEqual(withoutThumbnail(thumbnails, 'inconnu'), thumbnails)
    assert.deepEqual(withoutThumbnail({}, TOKEN), {})
    assert.deepEqual(thumbnails, { [TOKEN]: THUMBNAIL_A, [OTHER_TOKEN]: THUMBNAIL_B })
  })
})
