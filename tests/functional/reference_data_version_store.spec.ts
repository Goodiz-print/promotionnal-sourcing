import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import DatabaseReferenceDataVersionStore from '#services/reference_data/reference_data_version_store'
import ProductCatalogueService from '#services/product_catalogue_service'
import Supplier from '#models/supplier'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { REFERENCE_DATA_VERSION_CHECK_MS } from '#shared/types/reference_data'
import { useDatabase } from '#tests/utils/setup'

test.group('DatabaseReferenceDataVersionStore', (group) => {
  useDatabase(group)

  test('une table vide donne aucune version', async ({ assert }) => {
    const versions = await new DatabaseReferenceDataVersionStore().read()
    assert.equal(versions.size, 0)
  })

  test('bump crée la ligne à 1 puis l’incrémente, sans toucher aux autres jeux', async ({
    assert,
  }) => {
    const store = new DatabaseReferenceDataVersionStore()
    await store.bump(['categories', 'attributes'])
    await store.bump(['categories'])

    const versions = await store.read()
    assert.equal(versions.get('categories'), 2)
    assert.equal(versions.get('attributes'), 1)
    assert.isFalse(versions.has('certifications'))
  })

  test('bump sans jeu n’écrit rien', async ({ assert }) => {
    await new DatabaseReferenceDataVersionStore().bump([])
    const rows = await db.from('reference_data_versions').select('kind')
    assert.lengthOf(rows, 0)
  })

  test('une ligne d’un jeu inconnu est ignorée à la lecture', async ({ assert }) => {
    await db.table('reference_data_versions').insert({ kind: 'obsolete', version: 3 })
    const versions = await new DatabaseReferenceDataVersionStore().read()
    assert.equal(versions.size, 0)
  })
})

test.group('ReferenceDataCache — invalidation entre process (base)', (group) => {
  useDatabase(group)

  test('l’invalidation d’un cache est vue par un autre cache via la base', async ({ assert }) => {
    let now = 1_000
    const options = {
      ttlMs: 600_000,
      now: () => now,
      store: new DatabaseReferenceDataVersionStore(),
    }
    const web = new ReferenceDataCache(options)
    const worker = new ReferenceDataCache(options)
    let loads = 0
    const load = async () => ++loads

    assert.equal(await web.remember('categories', load), 1)
    worker.invalidate('categories')
    await worker.flush()
    now += REFERENCE_DATA_VERSION_CHECK_MS

    assert.equal(await web.remember('categories', load), 2)
  })
})

test.group('ProductCatalogueService — catégories disponibles partagées', (group) => {
  useDatabase(group, { seed: 'full' })

  test('la liste mise en cache et ses modèles sont figés', async ({ assert }) => {
    const service = await app.container.make(ProductCatalogueService)
    const categories = await service.availableCategories()

    assert.isAbove(categories.length, 0)
    assert.isTrue(Object.isFrozen(categories))
    assert.isTrue(categories.every((category) => Object.isFrozen(category.$extras)))
  })

  test('ajoute les parents des sous-catégories fournies, jusqu’à la racine, avant elles', async ({
    assert,
  }) => {
    const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
    const root = await CategoryFactory.create()
    const middle = await CategoryFactory.merge({ parentId: root.id }).create()
    const leaf = await CategoryFactory.merge({ parentId: middle.id }).create()
    const emptySibling = await CategoryFactory.merge({ parentId: root.id }).create()
    await ProductFactory.merge({ supplierId: supplier.id, categoryId: leaf.id }).create()
    const service = await app.container.make(ProductCatalogueService)

    const categories = await service.availableCategories()
    const ids = categories.map((category) => category.id)

    // Les ancêtres sans produit direct sont là, chacun avant ses enfants.
    assert.includeMembers(ids, [root.id, middle.id, leaf.id])
    assert.isBelow(ids.indexOf(root.id), ids.indexOf(middle.id))
    assert.isBelow(ids.indexOf(middle.id), ids.indexOf(leaf.id))
    // Une catégorie sans produit ni sous-catégorie fournie reste absente.
    assert.notInclude(ids, emptySibling.id)
    assert.lengthOf(new Set(ids), ids.length)
  })

  test('une sous-catégorie sans produit actif n’amène pas son parent', async ({ assert }) => {
    const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
    const root = await CategoryFactory.create()
    const child = await CategoryFactory.merge({ parentId: root.id }).create()
    await ProductFactory.apply('unpublished')
      .merge({ supplierId: supplier.id, categoryId: child.id })
      .create()
    const service = await app.container.make(ProductCatalogueService)

    const categories = await service.availableCategories()
    const ids = categories.map((category) => category.id)

    assert.notInclude(ids, root.id)
    assert.notInclude(ids, child.id)
  })

  test('featuredCategories ne met en avant que des catégories qui ont des produits', async ({
    assert,
  }) => {
    const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
    const root = await CategoryFactory.create()
    const child = await CategoryFactory.merge({ parentId: root.id }).create()
    await ProductFactory.merge({ supplierId: supplier.id, categoryId: child.id }).create()
    const service = await app.container.make(ProductCatalogueService)

    const categories = await service.featuredCategories(1000)
    const featured = categories.map((category) => category.id)

    assert.include(featured, child.id)
    assert.notInclude(featured, root.id)
    assert.lengthOf(await service.featuredCategories(1), 1)
  })
})
