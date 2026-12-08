import { test } from '@japa/runner'
import Category from '#models/category'
import AttributeValue from '#models/attribute_value'
import { useDatabase } from '#tests/utils/setup'
import { CATALOGUE_PER_PAGE } from '#shared/types/product'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { ProductFactory } from '#database/factories/product_factory'

test.group('Catalogue public produits', (group) => {
  useDatabase(group, { seed: 'full', perTest: false })

  test('le catalogue liste les produits actifs', async ({ client, assert }) => {
    const response = await client.get('/fr/products').withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('products/index')
    const { data, meta } = response.inertiaProps.products
    assert.equal(meta.perPage, CATALOGUE_PER_PAGE)
    assert.lengthOf(data, Math.min(meta.total, CATALOGUE_PER_PAGE))
    assert.equal(meta.currentPage, 1)
    assert.isFalse(response.inertiaProps.searchUnavailable)
  })

  test('le filtre catégorie restreint la liste', async ({ client, assert }) => {
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const response = await client.get('/fr/products').qs({ categoryId: crayon.id }).withInertia()

    response.assertStatus(200)
    assert.lengthOf(response.inertiaProps.products.data, 3)
  })

  test('facettes en ET fiable : catégorie=crayon ET couleur=blue → 2 crayons bleus', async ({
    client,
    assert,
  }) => {
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const blue = await AttributeValue.findByOrFail('value', 'blue')

    const response = await client
      .get('/fr/products')
      .qs({ categoryId: crayon.id, attributeValueIds: [blue.id] })
      .withInertia()

    response.assertStatus(200)
    const slugs = response.inertiaProps.products.data.map((p: { slug: string }) => p.slug).sort()
    assert.deepEqual(slugs, ['crayon-aquarelle-bleu', 'crayon-hb-bleu'])
  })

  test('sans catégorie : les catégories sont exposées, la barre d’attributs est vide', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/fr/products').withInertia()

    response.assertStatus(200)
    assert.isAbove(response.inertiaProps.categories.length, 0)
    // Barre pilotée par la catégorie : aucune catégorie → aucun attribut.
    assert.deepEqual(response.inertiaProps.facetBar, { attributes: [], hasCounts: false })
  })

  test('avec une catégorie : la barre expose ses attributs filtrables résolus', async ({
    client,
    assert,
  }) => {
    const casquettes = await Category.findByOrFail('slug', 'casquettes-chapeaux-casquettes')
    const response = await client
      .get('/fr/products')
      .qs({ categoryId: casquettes.id })
      .withInertia()

    response.assertStatus(200)
    const slugs = response.inertiaProps.facetBar.attributes.map((a: { slug: string }) => a.slug)
    // Attributs hérités de l'ancêtre (color, material) + propres (cap-panels).
    assert.includeMembers(slugs, ['color', 'material', 'cap-panels'])
    const color = response.inertiaProps.facetBar.attributes.find(
      (a: { slug: string }) => a.slug === 'color'
    )
    assert.isAbove(color.values.length, 0)
    // Moteur de recherche inerte en test : pas de compteurs.
    assert.isFalse(response.inertiaProps.facetBar.hasCounts)
  })

  test('le catalogue expose la barre des techniques de marquage', async ({ client, assert }) => {
    const response = await client.get('/fr/products').withInertia()

    response.assertStatus(200)
    // Barre transverse aux categories : disponible meme sans categorie.
    assert.property(response.inertiaProps, 'markingFacet')
    assert.isArray(response.inertiaProps.markingFacet.techniques)
    assert.isAbove(response.inertiaProps.markingFacet.techniques.length, 0)
    // Moteur de recherche inerte en test : pas de compteurs.
    assert.isFalse(response.inertiaProps.markingFacet.hasCounts)
    // Chaque technique a les champs requis.
    const technique = response.inertiaProps.markingFacet.techniques[0]
    assert.property(technique, 'id')
    assert.property(technique, 'slug')
    assert.property(technique, 'name')
    assert.property(technique, 'family')
    assert.property(technique, 'count')
  })

  test('la fiche produit expose fournisseur, catégorie et facettes', async ({ client, assert }) => {
    const response = await client.get('/fr/products/crayon-aquarelle-bleu').withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('products/show')
    const product = response.inertiaProps.product
    assert.equal(product.name, 'Crayon Aquarelle Bleu')
    assert.equal(product.supplier.slug, 'nordic-promo')
    assert.equal(product.category.slug, 'crayon')
    assert.isAbove(product.attributes.length, 0)
  })

  test('la fiche est localisée selon la locale (EN)', async ({ client, assert }) => {
    const response = await client.get('/en/products/crayon-aquarelle-bleu').withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.product.name, 'Blue Watercolor Pencil')
  })

  test('une fiche inconnue renvoie 404', async ({ client }) => {
    const response = await client.get('/fr/products/inconnu').withInertia()
    response.assertStatus(404)
  })
})

test.group('Catalogue public produits — pagination', (group) => {
  useDatabase(group)

  test('une page affiche CATALOGUE_PER_PAGE produits, le reste en page 2', async ({
    client,
    assert,
  }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    await ProductFactory.merge({ supplierId: supplier.id }).with('category').createMany(30)

    const first = await client.get('/fr/products').withInertia()
    const second = await client.get('/fr/products').qs({ page: 2 }).withInertia()

    assert.equal(CATALOGUE_PER_PAGE, 24)
    assert.lengthOf(first.inertiaProps.products.data, CATALOGUE_PER_PAGE)
    assert.lengthOf(second.inertiaProps.products.data, 30 - CATALOGUE_PER_PAGE)
    assert.equal(first.inertiaProps.products.meta.lastPage, 2)
  })
})
