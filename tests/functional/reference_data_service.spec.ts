import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'
import OrganizationCatalogueChanged from '#events/organization_catalogue_changed'
import ProductChanged from '#events/product_changed'
import type Category from '#models/category'
import CategoryTranslation from '#models/category_translation'
import Product from '#models/product'
import { CategoryFactory } from '#database/factories/category_factory'
import { CertificationFactory } from '#database/factories/certification_factory'
import ReferenceDataService from '#services/reference_data_service'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import { REFERENCE_DATA_MIN_RELOAD_MS } from '#shared/types/reference_data'
import SearchReferenceService from '#services/search/search_reference_service'
import CategoryTransformer from '#transformers/category_transformer'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import { useDatabase } from '#tests/utils/setup'
import { queriesDuring } from '#tests/utils/queries'
import { warmReferenceCache } from '#tests/utils/reference_data'

const service = () => app.container.make(ReferenceDataService)

/** Service sur un cache à horloge pilotée (le rechargement forcé dépend de l'âge). */
function serviceWithClock() {
  let now = 1_000
  const cache = new ReferenceDataCache({ ttlMs: 600_000, now: () => now })
  return { reference: new ReferenceDataService(cache), advance: (ms: number) => (now += ms) }
}

/** Catégorie saisie en italien seulement (aucune autre traduction). */
async function italianOnlyCategory(): Promise<Category> {
  const category = await CategoryFactory.merge({ sourceLocale: 'it' }).create()
  await CategoryTranslation.create({ categoryId: category.id, locale: 'it', name: 'Borracce' })
  return category
}

test.group('ReferenceDataService — lecture', (group) => {
  useDatabase(group, { seed: 'full' })

  test('les jeux sont chargés avec leurs traductions, une seule fois', async ({ assert }) => {
    const reference = await service()
    const first = await queriesDuring(() => reference.categories())
    const second = await queriesDuring(() => reference.categories())

    const categories = await reference.categories()
    assert.isAbove(categories.size, 0)
    assert.isTrue([...categories.values()].every((category) => category.translations.length > 0))
    assert.lengthOf(first, 2, 'catégories + traductions')
    assert.lengthOf(second, 0, 'servi depuis le cache')
  })

  test('certifications et techniques gardent l’ordre des facettes (slug, collation PostgreSQL)', async ({
    assert,
  }) => {
    const reference = await service()
    const slugs = (map: Map<number, { slug: string }>) => [...map.values()].map((row) => row.slug)
    const ordered = async (table: string) => {
      const rows = await db.from(table).select('slug').orderBy('slug')
      return rows.map((row) => row.slug)
    }

    const techniques = slugs(await reference.markingTechniques())
    const certifications = slugs(await reference.certifications())

    assert.deepEqual(certifications, await ordered('certifications'))
    assert.deepEqual(techniques, await ordered('marking_techniques'))
    assert.isAbove(techniques.length, 0)
  })

  test('attributs et valeurs portent leurs traductions', async ({ assert }) => {
    const reference = await service()

    const attributes = await reference.attributes()
    const values = await reference.attributeValues()

    assert.isAbove(attributes.size, 0)
    assert.isTrue([...values.values()].every((value) => Array.isArray(value.translations)))
  })

  test('locale manquante : le libellé se replie sur la langue source', async ({ assert }) => {
    const category = await italianOnlyCategory()
    const reference = await service()
    const categories = await reference.categories([category.id])
    const cached = categories.get(category.id)!

    assert.equal(new CategoryTransformer(cached, 'de').toObject().name, 'Borracce')
  })
})

test.group('ReferenceDataService — invalidation', (group) => {
  useDatabase(group, { seed: 'full' })

  test('une écriture hors service reste invisible jusqu’à l’invalidation', async ({ assert }) => {
    const reference = await service()
    const count = async () => {
      const certifications = await reference.certifications()
      return certifications.size
    }
    const before = await count()
    await CertificationFactory.create()

    assert.equal(await count(), before, 'cache encore valide')

    reference.invalidate('certifications')
    assert.equal(await count(), before + 1)
  })

  test('invalider un jeu ne recharge pas les autres', async ({ assert }) => {
    const reference = await service()
    await reference.categories()
    await reference.markingTechniques()

    reference.invalidate('categories')
    // L'écriture du compteur de version part en tâche de fond : on l'attend
    // pour ne compter que les rechargements.
    const cache = await app.container.make(ReferenceDataCache)
    await cache.flush()
    const queries = await queriesDuring(async () => {
      await reference.categories()
      await reference.markingTechniques()
    })

    assert.lengthOf(queries, 2, 'catégories rechargées seules')
  })

  test('un identifiant absent d’un jeu assez ancien force un rechargement', async ({ assert }) => {
    const { reference, advance } = serviceWithClock()
    await reference.categories()
    const category = await italianOnlyCategory()
    advance(REFERENCE_DATA_MIN_RELOAD_MS)

    const cached = await reference.categories()
    assert.isFalse(cached.has(category.id))

    const reloaded = await reference.categories([category.id])
    assert.isTrue(reloaded.has(category.id))
  })

  test('un identifiant introuvable ne relit pas la base à chaque requête', async ({ assert }) => {
    const { reference, advance } = serviceWithClock()
    await reference.categories()
    advance(REFERENCE_DATA_MIN_RELOAD_MS)

    const first = await queriesDuring(() => reference.categories([999_999]))
    const second = await queriesDuring(() => reference.categories([999_999]))
    advance(REFERENCE_DATA_MIN_RELOAD_MS)
    const third = await queriesDuring(() => reference.categories([999_999]))

    assert.lengthOf(first, 2, 'un rechargement')
    assert.lengthOf(second, 0, 'limité : servi depuis le cache')
    assert.lengthOf(third, 2, 'à nouveau possible après le délai')
  })

  test('un jeu fraîchement chargé n’est pas rechargé pour un identifiant absent', async ({
    assert,
  }) => {
    const { reference } = serviceWithClock()
    await reference.categories()
    const category = await italianOnlyCategory()

    const cached = await reference.categories([category.id])
    assert.isFalse(cached.has(category.id))
  })

  test('les modèles partagés ont des `$extras` figés', async ({ assert }) => {
    const reference = await service()
    const categories = await reference.categories()
    const [category] = [...categories.values()]

    assert.isTrue(Object.isFrozen(category.$extras))
    assert.isTrue(category.translations.every((row) => Object.isFrozen(row.$extras)))
    assert.throws(() => Object.assign(category.$extras, { depth: 1 }))
  })

  test('le résultat calculé (`remember`) est gardé jusqu’à invalidation', async ({ assert }) => {
    const reference = await service()
    let calls = 0
    const load = async () => ++calls

    await reference.remember('availableCategories', load)
    await reference.remember('availableCategories', load)
    reference.invalidate('availableCategories')
    await reference.remember('availableCategories', load)

    assert.equal(calls, 2)
  })
})

test.group('ReferenceDataService — invalidation par le catalogue', (group) => {
  useDatabase(group, { seed: 'full' })

  test('un produit modifié (activation, modération) oublie les catégories disponibles', async ({
    assert,
  }) => {
    const product = await Product.firstOrFail()
    const cache = await warmReferenceCache(['availableCategories', 'categories'])

    await emitter.emit(ProductChanged, new ProductChanged(product.id))

    assert.isFalse(cache.has('availableCategories'))
    assert.isTrue(cache.has('categories'), 'le référentiel lui-même est intact')
  })

  test('un catalogue d’organisation modifié oublie les catégories disponibles', async ({
    assert,
  }) => {
    const cache = await warmReferenceCache(['availableCategories'])

    await emitter.emit(OrganizationCatalogueChanged, new OrganizationCatalogueChanged(1))

    assert.isFalse(cache.has('availableCategories'))
  })
})

test.group('ReferenceDataService — fiche produit', (group) => {
  useDatabase(group, { seed: 'full' })

  test('attachToProduct rattache catégorie, attributs, labels et techniques', async ({
    assert,
  }) => {
    const product = await Product.query()
      .where('slug', 'casquette-6-panneaux-marine')
      .preload('productAttributes')
      .preload('variants', (variants) => variants.preload('attributes'))
      .preload('certifications')
      .preload('markingPositions', (positions) => positions.preload('techniques'))
      .preload('markingPriceTiers')
      .firstOrFail()

    const reference = await service()
    const queries = await queriesDuring(() => reference.attachToProduct(product))

    assert.equal(product.category.id, product.categoryId)
    assert.isAbove(product.category.translations.length, 0)
    assert.isTrue(product.productAttributes.every((row) => row.attribute.id === row.attributeId))
    assert.isTrue(product.certifications.every((label) => label.translations.length > 0))
    const techniques = product.markingPositions.flatMap((position) => position.techniques)
    assert.isTrue(techniques.every((row) => row.technique.id === row.markingTechniqueId))
    assert.isAbove(queries.length, 0, 'cache froid : chargé une fois')
  })

  test('attachToProduct garde les lignes du produit (pivot) et ne modifie pas le cache', async ({
    assert,
  }) => {
    const product = await Product.query()
      .where('slug', 'casquette-6-panneaux-marine')
      .preload('certifications')
      .preload('productAttributes')
      .preload('variants', (variants) => variants.preload('attributes'))
      .preload('markingPositions', (positions) => positions.preload('techniques'))
      .preload('markingPriceTiers')
      .firstOrFail()
    const labels = [...product.certifications]
    assert.isAbove(labels.length, 0)
    labels.forEach((label) => (label.$extras.pivot_note = 'garde-moi'))

    const reference = await service()
    const certificationsBefore = await reference.certifications()
    const cachedBefore = [...certificationsBefore.values()]
    const snapshot = cachedBefore.map((row) => Object.keys(row.$preloaded).join())
    await reference.attachToProduct(product)

    assert.deepEqual(product.certifications, labels, 'mêmes lignes, même ordre')
    assert.isTrue(product.certifications.every((row) => row.$extras.pivot_note === 'garde-moi'))
    assert.isTrue(product.certifications.every((row) => row.translations.length > 0))
    assert.isTrue(product.certifications.every((row) => !cachedBefore.includes(row)))
    const certificationsAfter = await reference.certifications()
    const cachedAfter = [...certificationsAfter.values()]
    assert.deepEqual(
      cachedAfter.map((row) => Object.keys(row.$preloaded).join()),
      snapshot
    )
    assert.isTrue(cachedAfter.every((row) => Object.keys(row.$extras).length === 0))
  })
})

test.group('SearchReferenceService — libellés depuis le cache', (group) => {
  useDatabase(group, { seed: 'full' })

  test('libellés des pastilles : locale demandée, sinon langue source', async ({ assert }) => {
    const category = await italianOnlyCategory()
    const reference = await app.container.make(SearchReferenceService)

    const labels = await reference.labels(
      { ...EMPTY_CATALOGUE_FILTERS, categoryId: category.id },
      'fr'
    )

    assert.deepEqual(labels.categories, { [category.id]: 'Borracce' })
  })

  test('un identifiant inconnu est écarté sans recharger le cache', async ({ assert }) => {
    const reference = await app.container.make(SearchReferenceService)
    await reference.labels({ ...EMPTY_CATALOGUE_FILTERS, certificationIds: [1] }, 'fr')

    const queries = await queriesDuring(async () => {
      const labels = await reference.labels(
        { ...EMPTY_CATALOGUE_FILTERS, certificationIds: [999_999] },
        'fr'
      )
      assert.deepEqual(labels.certifications, {})
    })

    assert.lengthOf(queries, 0)
  })
})

/** Lectures des tables de référence et de leurs traductions. */
const REFERENCE_READ =
  /from "(categories|category_translations|attributes|attribute_translations|attribute_values|attribute_value_translations|certification_translations|marking_techniques|marking_technique_translations)"/i

test.group('Pages publiques — données de référence servies par le cache', (group) => {
  useDatabase(group, { seed: 'full' })

  test('fiche produit à chaud : aucune lecture des tables de référence', async ({
    client,
    assert,
  }) => {
    const page = async () => {
      const response = await client.get('/fr/products/casquette-6-panneaux-marine').withInertia()
      response.assertStatus(200)
    }
    await page()

    const queries = await queriesDuring(page)

    assert.deepEqual(
      queries.filter((sql) => REFERENCE_READ.test(sql)),
      []
    )
  })

  test('catalogue à chaud : facettes et catégories sans lecture de référence', async ({
    client,
    assert,
  }) => {
    const reference = await service()
    const certifications = await reference.certifications()
    const [certificationId] = certifications.keys()
    const page = async () => {
      const response = await client
        .get('/fr/products')
        .qs({ certificationIds: certificationId })
        .withInertia()
      response.assertStatus(200)
    }
    await page()

    const queries = await queriesDuring(page)

    assert.deepEqual(
      queries.filter((sql) => REFERENCE_READ.test(sql)),
      []
    )
  })
})
