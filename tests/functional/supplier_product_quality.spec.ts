import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import SupplierProductService from '#services/supplier_product_service'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'
import type Organization from '#models/organization'
import type Supplier from '#models/supplier'

interface ListItem {
  slug: string
  qualityIssues: string[]
}

/** Image + nom et description en fr et en : produit sans manque. */
async function completeProduct(supplier: Supplier, slug: string) {
  const product = await ProductFactory.merge({ supplierId: supplier.id, slug })
    .with('category')
    .create()
  await ProductImageFactory.merge({ productId: product.id }).create()
  await ProductTranslationFactory.merge([
    { productId: product.id, locale: 'fr', description: 'Description' },
    { productId: product.id, locale: 'en', description: 'Description' },
  ]).createMany(2)
  return product
}

async function catalogue() {
  const organization = await OrganizationFactory.apply('supplier').create()
  const owner = await createMember(organization, 'owner')
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  const complete = await completeProduct(supplier, 'complet')
  const noImage = await ProductFactory.merge({ supplierId: supplier.id, slug: 'sans-image' })
    .with('category')
    .create()
  await ProductTranslationFactory.merge([
    { productId: noImage.id, locale: 'fr', description: 'Description' },
    { productId: noImage.id, locale: 'en', description: 'Description' },
  ]).createMany(2)
  const draft = await ProductFactory.merge({ supplierId: supplier.id, slug: 'brouillon' })
    .with('category')
    .apply('unpublished')
    .create()
  return { organization, owner, supplier, complete, noImage, draft }
}

function slugs(items: ListItem[]) {
  return items.map((item) => item.slug)
}

test.group('Produits fournisseur — alertes qualité', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('la liste expose les manques de chaque produit, brouillons compris', async ({
    client,
    assert,
  }) => {
    const { owner } = await catalogue()

    const response = await client.get('/fr/supplier/products').withInertia().loginAs(owner)

    response.assertStatus(200)
    const items: ListItem[] = response.inertiaProps.products
    const issues = Object.fromEntries(items.map((item) => [item.slug, item.qualityIssues]))
    assert.deepEqual(issues, {
      'brouillon': ['missing_image', 'missing_translation'],
      'complet': [],
      'sans-image': ['missing_image'],
    })
    assert.isNull(response.inertiaProps.quality)
    assert.isNull(response.inertiaProps.switchTarget)
  })

  test('?quality=missing_image ne garde que les produits publiés concernés', async ({
    client,
    assert,
  }) => {
    const { owner } = await catalogue()

    const response = await client
      .get('/fr/supplier/products?quality=missing_image')
      .withInertia()
      .loginAs(owner)

    response.assertStatus(200)
    assert.deepEqual(slugs(response.inertiaProps.products), ['sans-image'])
    assert.equal(response.inertiaProps.quality, 'missing_image')
  })

  test('un filtre inconnu est refusé', async ({ client }) => {
    const { owner } = await catalogue()

    const response = await client
      .get('/fr/supplier/products?quality=nope')
      .header('Accept', 'application/json')
      .loginAs(owner)

    response.assertStatus(422)
  })

  test("un simple membre n'accède pas à la liste (403)", async ({ client }) => {
    const { organization } = await catalogue()
    const member = await createMember(organization, 'member')

    const response = await client
      .get('/fr/supplier/products?quality=missing_image')
      .withInertia()
      .loginAs(member)

    response.assertStatus(403)
  })

  test('?organization= propose de basculer vers une autre organisation du membre', async ({
    client,
    assert,
  }) => {
    const { owner } = await catalogue()
    const other = await OrganizationFactory.apply('supplier').create()
    await joinOrganization(owner, other, 'owner', { asCurrent: false })

    const response = await client
      .get(`/fr/supplier/products?quality=missing_image&organization=${other.id}`)
      .withInertia()
      .loginAs(owner)

    response.assertStatus(200)
    assert.deepEqual(response.inertiaProps.switchTarget, { id: other.id, name: other.name })
  })

  test("?organization= n'expose ni la courante ni une organisation étrangère", async ({
    client,
    assert,
  }) => {
    const { owner, organization } = await catalogue()
    const foreign = await OrganizationFactory.apply('supplier').create()

    const visit = async (id: number) => {
      const response = await client
        .get(`/fr/supplier/products?organization=${id}`)
        .withInertia()
        .loginAs(owner)
      response.assertStatus(200)
      return response.inertiaProps.switchTarget
    }

    assert.isNull(await visit(organization.id))
    assert.isNull(await visit(foreign.id))
  })

  test('?organization= invalide est refusé', async ({ client }) => {
    const { owner } = await catalogue()

    const response = await client
      .get('/fr/supplier/products?organization=abc')
      .header('Accept', 'application/json')
      .loginAs(owner)

    response.assertStatus(422)
  })

  test("le formulaire d'édition porte les manques du produit", async ({ client, assert }) => {
    const { owner, noImage } = await catalogue()

    const response = await client
      .get(`/fr/supplier/products/${noImage.id}/edit`)
      .withInertia()
      .loginAs(owner)

    response.assertStatus(200)
    assert.deepEqual(response.inertiaProps.product.quality, {
      issues: ['missing_image'],
      missingLocales: [],
    })
  })
})

test.group('SupplierProductService — listForOrg et alertes qualité', (group) => {
  useDatabase(group, { seed: 'roles' })

  async function list(organization: Organization, quality?: 'missing_translation') {
    const service = await app.container.make(SupplierProductService)
    return service.listForOrg(organization, quality)
  }

  test('précharge les variantes et filtre les traductions manquantes', async ({ assert }) => {
    const { organization, supplier } = await catalogue()
    const noEnglish = await ProductFactory.merge({ supplierId: supplier.id, slug: 'sans-anglais' })
      .with('category')
      .create()
    await ProductImageFactory.merge({ productId: noEnglish.id }).create()

    const all = await list(organization)
    assert.lengthOf(all, 4)
    all.forEach((product) => assert.isArray(product.variants))

    const filtered = await list(organization, 'missing_translation')
    assert.deepEqual(
      filtered.map((product) => product.slug),
      ['sans-anglais']
    )
  })
})
