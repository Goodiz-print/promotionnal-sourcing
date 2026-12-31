import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import AttributeTranslation from '#models/attribute_translation'
import SupplierProductService from '#services/supplier_product_service'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'
import type Organization from '#models/organization'
import type Supplier from '#models/supplier'

interface ListItem {
  slug: string
  qualityIssues: string[]
}

/** Image + nom et description en fr et en + origine : produit sans manque. */
async function completeProduct(supplier: Supplier, slug: string) {
  const product = await ProductFactory.merge({ supplierId: supplier.id, slug, originCountry: 'FR' })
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
  const noImage = await ProductFactory.merge({
    supplierId: supplier.id,
    slug: 'sans-image',
    originCountry: 'PT',
  })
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
      'brouillon': ['missing_image', 'missing_translation', 'missing_origin'],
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
      missingAttributes: [],
    })
  })

  test('caractéristique obligatoire manquante : badge en liste, nom sur le formulaire, filtre', async ({
    client,
    assert,
  }) => {
    const { owner, supplier } = await catalogue()
    const incomplete = await withRequiredAttribute(supplier)

    const listing = await client.get('/fr/supplier/products').withInertia().loginAs(owner)
    const item = listing.inertiaProps.products.find(
      (row: ListItem) => row.slug === 'sans-contenance'
    )
    assert.deepEqual(item.qualityIssues, ['missing_required_attribute'])

    const filtered = await client
      .get('/fr/supplier/products?quality=missing_required_attribute')
      .withInertia()
      .loginAs(owner)
    filtered.assertStatus(200)
    assert.deepEqual(slugs(filtered.inertiaProps.products), ['sans-contenance'])

    const edit = await client
      .get(`/fr/supplier/products/${incomplete.id}/edit`)
      .withInertia()
      .loginAs(owner)
    edit.assertStatus(200)
    assert.deepEqual(edit.inertiaProps.product.quality, {
      issues: ['missing_required_attribute'],
      missingLocales: [],
      missingAttributes: ['Contenance'],
    })
  })

  test('?quality=missing_origin ne garde que les produits publiés sans origine', async ({
    client,
    assert,
  }) => {
    const { owner, supplier } = await catalogue()
    const noOrigin = await completeProduct(supplier, 'sans-origine')
    await noOrigin.merge({ originCountry: null }).save()

    const response = await client
      .get('/fr/supplier/products?quality=missing_origin')
      .withInertia()
      .loginAs(owner)

    response.assertStatus(200)
    // Le brouillon n'a pas d'origine non plus, mais il n'est pas publié.
    assert.deepEqual(slugs(response.inertiaProps.products), ['sans-origine'])
  })
})

/**
 * Produit complet d'une catégorie qui exige « Contenance » (attribut traduit
 * en français), sans la renseigner.
 */
async function withRequiredAttribute(supplier: Supplier) {
  const category = await CategoryFactory.create()
  const capacity = await AttributeFactory.apply('number').create()
  await AttributeTranslation.create({ attributeId: capacity.id, locale: 'fr', name: 'Contenance' })
  await CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: capacity.id,
    isRequiredForPublication: true,
  }).create()
  const product = await completeProduct(supplier, 'sans-contenance')
  await product.merge({ categoryId: category.id }).save()
  return product
}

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
    // Colonne calculée : caractéristiques obligatoires manquantes (aucune ici).
    all.forEach((product) => assert.deepEqual(product.$extras.missing_attribute_slugs, []))

    const filtered = await list(organization, 'missing_translation')
    assert.deepEqual(
      filtered.map((product) => product.slug),
      ['sans-anglais']
    )
  })
})
