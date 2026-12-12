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

  test('le catalogue expose toutes les facettes, sans la barre des techniques de marquage', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/fr/products').withInertia()

    response.assertStatus(200)
    const props = response.inertiaProps
    assert.notProperty(props, 'markingFacet')
    // Attributs communs (couleur, nuances, matière) : disponibles sans catégorie.
    assert.deepEqual(
      props.commonFacetBar.attributes.map((attribute: { slug: string }) => attribute.slug),
      ['color', 'color-shade', 'material']
    )
    const [color] = props.commonFacetBar.attributes
    assert.containsSubset(color, { filterMode: 'any', isDefaultVisible: true, flagCount: null })
    // Moteur de recherche inerte en test : aucune barre n'a de compteur.
    assert.isFalse(props.commonFacetBar.hasCounts)
    assert.deepEqual(props.categoryFacet, { counts: {}, hasCounts: false })
    assert.deepEqual(
      props.numericFacets.moq.thresholds.map((threshold: { value: number }) => threshold.value),
      [25, 50, 100, 250, 500, 1000]
    )
    assert.lengthOf(props.numericFacets.price.buckets, 6)
    assert.isFalse(props.enumFacets.origin.hasCounts)
    assert.isArray(props.certificationFacet.certifications)
    assert.isArray(props.supplierFacet.suppliers)
  })

  test('deux valeurs d’un même filtre donnent l’union (OU), deux filtres l’intersection (ET)', async ({
    client,
    assert,
  }) => {
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const [blue, red] = [
      await AttributeValue.findByOrFail('value', 'blue'),
      await AttributeValue.findByOrFail('value', 'red'),
    ]

    const response = await client
      .get('/fr/products')
      .qs({ categoryId: crayon.id, attributeValueIds: [blue.id, red.id] })
      .withInertia()

    const slugs = response.inertiaProps.products.data.map((p: { slug: string }) => p.slug).sort()
    assert.deepEqual(slugs, ['crayon-aquarelle-bleu', 'crayon-hb-bleu', 'crayon-hb-rouge'])
  })

  test('un ancien lien `madeInEurope=1` est lu comme la provenance Europe', async ({
    client,
    assert,
  }) => {
    const [legacy, europe] = [
      await client.get('/fr/products').qs({ madeInEurope: '1' }).withInertia(),
      await client.get('/fr/products').qs({ originZones: 'europe' }).withInertia(),
    ]

    assert.deepEqual(legacy.inertiaProps.filters.originZones, ['europe'])
    assert.notProperty(legacy.inertiaProps.filters, 'madeInEurope')
    assert.equal(legacy.inertiaProps.products.meta.total, europe.inertiaProps.products.meta.total)
    assert.isAbove(europe.inertiaProps.products.meta.total, 0)
    // « Europe » inclut la France.
    const france = await client.get('/fr/products').qs({ originZones: 'france' }).withInertia()
    assert.isAtLeast(
      europe.inertiaProps.products.meta.total,
      france.inertiaProps.products.meta.total
    )
  })

  test('tranche et oui / non d’un attribut inconnu : écartés des filtres lus', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ attributeRanges: 'attribut-inconnu:1:5', attributeFlagIds: ['99999999'] })
      .withInertia()

    response.assertStatus(200)
    assert.deepEqual(response.inertiaProps.filters.attributeRanges, [])
    assert.deepEqual(response.inertiaProps.filters.attributeFlagIds, [])
    // Rien n'est filtré : tout le catalogue.
    const all = await client.get('/fr/products').withInertia()
    assert.equal(response.inertiaProps.products.meta.total, all.inertiaProps.products.meta.total)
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
    await ProductFactory.merge({ supplierId: supplier.id }).with('category').createMany(60)

    const first = await client.get('/fr/products').withInertia()
    const second = await client.get('/fr/products').qs({ page: 2 }).withInertia()

    assert.equal(CATALOGUE_PER_PAGE, 48)
    assert.lengthOf(first.inertiaProps.products.data, CATALOGUE_PER_PAGE)
    assert.lengthOf(second.inertiaProps.products.data, 60 - CATALOGUE_PER_PAGE)
    assert.equal(first.inertiaProps.products.meta.lastPage, 2)
  })
})
