import { test } from '@japa/runner'
import { errors as vineErrors } from '@vinejs/vine'
import app from '@adonisjs/core/services/app'
import Category from '#models/category'
import Organization from '#models/organization'
import Product from '#models/product'
import Supplier from '#models/supplier'
import SupplierReferencePrefixService from '#services/supplier_reference_prefix_service'
import SupplierProductService from '#services/supplier_product_service'
import SupplierReferenceService from '#services/supplier_feed/supplier_reference_service'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { useDatabase } from '#tests/utils/setup'
import { buildInternalReference } from '#shared/helpers/product_reference'
import { seededDevUser } from '#tests/utils/organizations'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'

/**
 * Références des produits : interne `<PRÉFIXE>-<NUMÉRO>` (préfixe figé à la
 * création du fournisseur, numéro séquentiel par fournisseur, figé à la
 * création du produit) et référence fournisseur saisie au formulaire
 * (obligatoire, unique chez ce fournisseur, jamais montrée aux acheteurs) ou
 * reprise du flux.
 */

async function eurogoods(): Promise<{ user: User; supplier: Supplier }> {
  const user = await seededDevUser('eurogoods-org')
  const org = await Organization.findByOrFail('slug', 'eurogoods-org')
  const supplier = await Supplier.query()
    .where('organizationId', org.id)
    .orderBy('id')
    .firstOrFail()
  return { user, supplier }
}

interface CreateRequest {
  client: ApiClient
  user: User
  name: string
  supplierReference?: string
}

interface UpdateRequest {
  client: ApiClient
  user: User
  id: number
  supplierReference: string
}

async function createProduct({ client, user, name, supplierReference }: CreateRequest) {
  const crayon = await Category.findByOrFail('slug', 'crayon')
  return client
    .post('/fr/supplier/products')
    .withInertia()
    .withCsrfToken()
    .redirects(0)
    .loginAs(user)
    .json({
      categoryId: crayon.id,
      ...(supplierReference === undefined ? {} : { supplierReference }),
      sourceLocale: 'fr',
      translations: { fr: { name } },
    })
}

function updateProduct({ client, user, id, supplierReference }: UpdateRequest) {
  return client
    .post(`/fr/supplier/products/${id}`)
    .withInertia()
    .withCsrfToken()
    .redirects(0)
    .loginAs(user)
    .json({ supplierReference })
}

test.group('Références produit — formulaire fournisseur', (group) => {
  useDatabase(group, { seed: 'full' })

  test('la création stocke la référence fournisseur et calcule l’interne', async ({
    client,
    assert,
  }) => {
    const { user, supplier } = await eurogoods()

    const response = await createProduct({
      client,
      user,
      name: 'Mug référencé',
      supplierReference: '  AB 123 ',
    })
    response.assertStatus(302)

    const product = await Product.findByOrFail('slug', 'mug-reference')
    await supplier.refresh()
    assert.equal(product.supplierReference, 'AB 123')
    // Numéro suivant du compteur du fournisseur : rien de la référence fournisseur.
    assert.equal(
      product.reference,
      buildInternalReference(supplier.referencePrefix, supplier.referenceCounter)
    )
    assert.notInclude(product.reference, 'AB')
  })

  test('refuse une création sans référence fournisseur', async ({ client, assert }) => {
    const { user } = await eurogoods()

    const response = await createProduct({ client, user, name: 'Mug sans référence' })

    // Échec de validation d'une requête Inertia : retour au formulaire.
    response.assertStatus(302)
    assert.property(response.flashMessages().inputErrorsBag ?? {}, 'supplierReference')
    assert.isNull(await Product.findBy('slug', 'mug-sans-reference'))
  })

  test('refuse une référence déjà portée par un autre produit du fournisseur', async ({
    client,
    assert,
  }) => {
    const { user } = await eurogoods()
    const original = await createProduct({
      client,
      user,
      name: 'Mug original',
      supplierReference: 'DUP-1',
    })
    original.assertStatus(302)

    const response = await createProduct({
      client,
      user,
      name: 'Mug copie',
      supplierReference: ' DUP-1 ',
    })

    response.assertStatus(302)
    assert.property(response.flashMessages().inputErrorsBag ?? {}, 'supplierReference')
    assert.isNull(await Product.findBy('slug', 'mug-copie'))
  })

  test('la mise à jour change la référence fournisseur, pas la référence interne', async ({
    client,
    assert,
  }) => {
    const { user } = await eurogoods()
    const created = await createProduct({
      client,
      user,
      name: 'Mug renommé',
      supplierReference: 'OLD-1',
    })
    created.assertStatus(302)
    const product = await Product.findByOrFail('slug', 'mug-renomme')
    const internalReference = product.reference

    // Sa propre référence, inchangée, n'est pas un doublon.
    const unchanged = await updateProduct({
      client,
      user,
      id: product.id,
      supplierReference: 'OLD-1',
    })
    unchanged.assertStatus(302)
    assert.notProperty(unchanged.flashMessages().inputErrorsBag ?? {}, 'supplierReference')

    const renamed = await updateProduct({
      client,
      user,
      id: product.id,
      supplierReference: 'NEW-1',
    })
    renamed.assertStatus(302)

    await product.refresh()
    assert.equal(product.supplierReference, 'NEW-1')
    assert.equal(product.reference, internalReference)
  })

  test('les pages acheteurs ne montrent jamais la référence du fournisseur', async ({
    client,
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-aquarelle-bleu')
    await product.merge({ supplierReference: 'SECRET-REF-42' }).save()

    const detail = await client.get(`/fr/products/${product.slug}`).withInertia()
    detail.assertStatus(200)
    const detailProps = JSON.stringify(detail.inertiaProps)
    assert.include(detailProps, product.reference)
    assert.notInclude(detailProps, 'SECRET-REF-42')

    const catalogue = await client.get('/fr/products').withInertia()
    catalogue.assertStatus(200)
    assert.notInclude(JSON.stringify(catalogue.inertiaProps), 'SECRET-REF-42')
  })

  test('une organisation acheteuse ne peut pas créer de produit', async ({ client, assert }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')

    const response = await createProduct({
      client,
      user: buyer,
      name: 'Mug interdit',
      supplierReference: 'NOPE-1',
    })

    // Refus d'une mutation Inertia : retour à la page avec l'erreur d'autorisation.
    response.assertStatus(302)
    assert.property(response.flashMessages().errorsBag ?? {}, 'E_AUTHORIZATION_FAILURE')
    assert.isNull(await Product.findBy('slug', 'mug-interdit'))
  })
})

test.group('Références produit — préfixe fournisseur', (group) => {
  useDatabase(group)

  test('3 premiers caractères du nom, 4 en cas de collision', async ({ assert }) => {
    const service = await app.container.make(SupplierReferencePrefixService)

    assert.equal(await service.pick('PF Concept'), 'PFC')
    await SupplierFactory.merge({ referencePrefix: 'PFC' }).create()
    assert.equal(await service.pick('PF Concept'), 'PFCO')
    await SupplierFactory.merge({ referencePrefix: 'PFCO' }).create()
    assert.equal(await service.pick('pf concept'), 'PFCON')
  })

  test('le premier produit d’une org crée son fournisseur avec un préfixe', async ({ assert }) => {
    const org = await OrganizationFactory.apply('supplier')
      .merge({ name: 'Zèbre Goodies' })
      .create()
    const service = await app.container.make(SupplierProductService)

    assert.isNull(await service.findSupplier(org))

    const supplier = await service.resolveSupplier(org)
    assert.equal(supplier.referencePrefix, 'ZEB')
    const found = await service.findSupplier(org)
    assert.equal(found?.id, supplier.id)
    assert.equal(found?.referenceCounter, 0)
    const resolvedAgain = await service.resolveSupplier(org)
    assert.equal(resolvedAgain.id, supplier.id)
  })

  test('le fournisseur d’un flux garde son préfixe quand son nom change', async ({ assert }) => {
    const service = await app.container.make(SupplierReferenceService)
    const identity = {
      slug: 'flux-test',
      name: 'Makito',
      country: 'ES',
      website: 'https://flux.example',
    }

    const created = await service.upsertSupplier(identity, 'fr')
    assert.equal(created.referencePrefix, 'MAK')

    const renamed = await service.upsertSupplier({ ...identity, name: 'Autre nom' }, 'fr')
    assert.equal(renamed.id, created.id)
    assert.equal(renamed.referencePrefix, 'MAK')
  })

  test('numéros séquentiels par fournisseur, figés après la création', async ({ assert }) => {
    const first = await SupplierFactory.merge({ referencePrefix: 'AAA' }).create()
    const second = await SupplierFactory.merge({ referencePrefix: 'BBB' }).create()
    const make = (supplierId: number) =>
      ProductFactory.merge({ supplierId }).with('category').create()

    const one = await make(first.id)
    const two = await make(first.id)
    const other = await make(second.id)
    assert.deepEqual(
      [one.reference, two.reference, other.reference],
      ['AAA-000001', 'AAA-000002', 'BBB-000001']
    )

    await one.merge({ supplierReference: 'NOUVELLE-REF' }).save()
    await one.merge({ supplierId: second.id }).save()
    await one.refresh()
    assert.equal(one.reference, 'AAA-000001')

    await first.refresh()
    assert.equal(first.referenceCounter, 2)
  })

  test('un préfixe pris entre la lecture et l’insertion est recalculé', async ({ assert }) => {
    const service = await app.container.make(SupplierReferencePrefixService)
    await SupplierFactory.merge({ referencePrefix: 'PFC' }).create()
    // Simule la création concurrente : la première lecture ignore `PFC`, déjà pris.
    const realPick = service.pick.bind(service)
    let calls = 0
    service.pick = async (name, client) => {
      calls += 1
      return calls === 1 ? 'PFC' : realPick(name, client)
    }

    const supplier = await service.create('PF Concept', {
      slug: 'pf-concept-concurrent',
      country: 'FR',
      isActive: true,
    })

    assert.equal(calls, 2)
    assert.equal(supplier.referencePrefix, 'PFCO')
  })

  test('une référence déjà prise au moment de l’écriture devient une erreur du champ', async ({
    assert,
  }) => {
    const org = await OrganizationFactory.apply('supplier').create()
    const service = await app.container.make(SupplierProductService)
    const category = await CategoryFactory.create()
    const input = {
      categoryId: category.id,
      supplierReference: 'RACE-1',
      sourceLocale: 'fr' as const,
      translations: { fr: { name: 'Mug concurrent', description: null } },
    }
    // Le service ne revalide pas : il reçoit deux saisies passées par la validation.
    await service.create(org, input, [])

    const error = await service.create(org, input, []).catch((caught: unknown) => caught)

    assert.instanceOf(error, vineErrors.E_VALIDATION_ERROR)
    assert.deepEqual(
      (error as InstanceType<typeof vineErrors.E_VALIDATION_ERROR>).messages.map(
        (message: { field: string }) => message.field
      ),
      ['supplierReference']
    )
  })
})
