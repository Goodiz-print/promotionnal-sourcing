import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import emitter from '@adonisjs/core/services/emitter'
import searchConfig from '#config/search'
import { UserFactory } from '#database/factories/user_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { MarkingTechniqueFactory } from '#database/factories/marking_technique_factory'
import { MarkingTechniqueTranslationFactory } from '#database/factories/marking_technique_translation_factory'
import { ProductMarkingPositionFactory } from '#database/factories/product_marking_position_factory'
import { ProductMarkingPositionTechniqueFactory } from '#database/factories/product_marking_position_technique_factory'
import { ProductVariantFactory } from '#database/factories/product_variant_factory'
import ProductChanged from '#events/product_changed'
import Attribute from '#models/attribute'
import Organization from '#models/organization'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import Supplier from '#models/supplier'
import SupplierProfile from '#models/supplier_profile'
import ModerationService from '#services/moderation_service'
import OrganizationService from '#services/organization_service'
import ProductIndexService from '#services/product_index_service'
import FakeSearchEngine, { installFakeEngine } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Synchronisation PostgreSQL → index de recherche (#112). Le moteur est un
 * double qui enregistre ses appels : on vérifie ce que l'application envoie,
 * pas Meilisearch.
 */
/** Active la recherche le temps d'un test, avec un moteur factice. */
function useFakeEngine(group: Parameters<typeof useDatabase>[0], enabled = true) {
  const state = { engine: new FakeSearchEngine() }

  group.each.setup(() => {
    const handle = installFakeEngine(enabled)
    state.engine = handle.engine
    return () => handle.restore()
  })
  return state
}

test.group('Recherche — documents d’index', (group) => {
  useDatabase(group, { seed: 'full' })
  const fake = useFakeEngine(group)

  async function service() {
    return app.container.make(ProductIndexService)
  }

  test('un produit visible est indexé avec ses noms par langue et ses facettes', async ({
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await product.load('translations')
    await product.load('productAttributes')

    const index = await service()
    const result = await index.sync([product.id])

    assert.deepEqual(result, { indexed: 1, removed: 0 })
    const [document] = fake.engine.upserted[0]
    assert.equal(document.id, product.id)
    assert.equal(document.slug, 'crayon-hb-bleu')
    assert.equal(document.categoryId, product.categoryId)
    for (const translation of product.translations) {
      assert.equal(document.names[translation.locale as 'fr'], translation.name)
    }
    assert.sameMembers(
      document.attributeValueIds,
      product.productAttributes.map((row) => row.attributeValueId!).filter(Boolean)
    )
    assert.isString(document.embeddingText)
  })

  test('les facettes sont aplaties par slug, couleur famille N1 déduite de la nuance N2', async ({
    assert,
  }) => {
    // La casquette porte couleur (famille), nuance, matière et attributs propres.
    const product = await Product.findByOrFail('slug', 'casquette-6-panneaux-marine')
    const values = await db
      .from('attribute_values')
      .join('attributes', 'attributes.id', 'attribute_values.attribute_id')
      .select('attribute_values.id', 'attribute_values.slug', 'attributes.slug as attribute_slug')
    const idOf = (attributeSlug: string, valueSlug: string) =>
      values.find((v) => v.attribute_slug === attributeSlug && v.slug === valueSlug)!.id

    const index = await service()
    await index.sync([product.id])

    const { attributes } = fake.engine.upserted[0][0]
    // La nuance (N2) sous `color-shade`, et la famille (N1) sous `color`.
    assert.deepEqual(attributes['color-shade'], [idOf('color-shade', 'bleu-marine')])
    assert.include(attributes['color'], idOf('color', 'blue'))
    assert.deepEqual(attributes['material'], [idOf('material', 'organic-cotton')])
    assert.deepEqual(attributes['cap-panels'], [idOf('cap-panels', '6')])
    // Les clés sont des slugs d'attribut ; les valeurs, des identifiants de
    // valeur (listes) ou la mesure (grammage de démo, 280 g/m²).
    assert.deepEqual(attributes['cap-weight'], [280])
    assert.sameMembers(Object.keys(attributes), [
      'color',
      'color-shade',
      'material',
      'cap-panels',
      'cap-type',
      'cap-closure',
      'cap-weight',
    ])
  })

  test('le document porte les identifiants des labels de conformité (écart 4)', async ({
    assert,
  }) => {
    // La casquette de démo porte GOTS + OEKO-TEX Standard 100.
    const product = await Product.findByOrFail('slug', 'casquette-6-panneaux-marine')
    const certifications = await db
      .from('product_certifications')
      .where('product_id', product.id)
      .select('certification_id')

    const index = await service()
    await index.sync([product.id])

    const document = fake.engine.upserted[0][0]
    assert.sameMembers(
      document.certificationIds,
      certifications.map((row) => row.certification_id)
    )
    assert.isAbove(document.certificationIds.length, 0)
  })

  test('le document porte marque, mots-clés, arguments, délai et références de variantes', async ({
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await db.from('products').where('id', product.id).update({ brand: 'Faber', lead_time_days: 12 })
    await db
      .from('product_translations')
      .where({ product_id: product.id, locale: 'fr' })
      .update({
        keywords: ['écriture', 'bois'],
        marketing_points: ['Mine incassable'],
      })
    await db.from('product_variants').where('product_id', product.id).delete()
    await ProductVariantFactory.merge({
      productId: product.id,
      sku: 'CRAY-01',
      gtin: '3760001',
    }).create()
    await ProductVariantFactory.merge({
      productId: product.id,
      sku: 'CRAY-OLD',
      isActive: false,
    }).create()

    const index = await service()
    await index.sync([product.id])

    const document = fake.engine.upserted[0][0]
    assert.equal(document.brand, 'Faber')
    assert.equal(document.leadTimeDays, 12)
    assert.deepEqual(document.keywords.fr, ['écriture', 'bois'])
    assert.deepEqual(document.marketingPoints.fr, ['Mine incassable'])
    // Seules les variantes actives sont cherchables.
    assert.deepEqual(document.skus, ['CRAY-01'])
    assert.deepEqual(document.gtins, ['3760001'])
    // La marque entre dans le texte vectorisé, pas les mots-clés (bruit sémantique).
    assert.include(document.embeddingText, 'Faber')
    assert.notInclude(document.embeddingText, 'écriture')
  })

  test('le document porte les techniques de marquage, dédoublonnées entre positions', async ({
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await db.from('product_marking_positions').where('product_id', product.id).delete()
    const technique = await MarkingTechniqueFactory.create()
    await MarkingTechniqueTranslationFactory.merge({
      markingTechniqueId: technique.id,
      locale: 'fr',
      name: 'Gravure laser',
    }).create()
    await MarkingTechniqueTranslationFactory.merge({
      markingTechniqueId: technique.id,
      locale: 'en',
      name: 'Laser engraving',
    }).create()
    const [front, back] = await ProductMarkingPositionFactory.merge([
      { productId: product.id, name: 'Devant' },
      { productId: product.id, name: 'Dos', position: 1 },
    ]).createMany(2)
    await ProductMarkingPositionTechniqueFactory.merge([
      { markingPositionId: front.id, markingTechniqueId: technique.id },
      { markingPositionId: back.id, markingTechniqueId: technique.id },
    ]).createMany(2)

    const index = await service()
    await index.sync([product.id])

    const document = fake.engine.upserted[0][0]
    assert.deepEqual(document.markingTechniqueIds, [technique.id])
    assert.deepEqual(document.markingTechniques, {
      fr: ['Gravure laser'],
      en: ['Laser engraving'],
    })
  })

  test('sans marquage ni variante, les champs sont vides, jamais absents', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await db.from('product_marking_positions').where('product_id', product.id).delete()
    await db.from('product_variants').where('product_id', product.id).delete()

    const index = await service()
    await index.sync([product.id])

    const document = fake.engine.upserted[0][0]
    assert.deepEqual(document.markingTechniqueIds, [])
    assert.deepEqual(document.markingTechniques, {})
    assert.deepEqual(document.skus, [])
    assert.deepEqual(document.gtins, [])
  })

  test('le document porte la zone de provenance et la date de sortie (timestamp)', async ({
    assert,
  }) => {
    // La casquette de démo : origine FR (→ france) et une date de sortie récente.
    const product = await Product.findByOrFail('slug', 'casquette-6-panneaux-marine')

    const index = await service()
    await index.sync([product.id])

    const document = fake.engine.upserted[0][0]
    assert.equal(document.originZone, 'france')
    assert.isNumber(document.releasedAt)
    // Un crayon bleu FR sans date de sortie : france, releasedAt null.
    const pencil = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    fake.engine.upserted = []
    await index.sync([pencil.id])
    assert.equal(fake.engine.upserted[0][0].originZone, 'france')
    assert.isNull(fake.engine.upserted[0][0].releasedAt)
  })

  test('l’indexation rattrape (backfill) origin_zone sur la base', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    // Valeur obsolète : le pipeline doit la recalculer et la réécrire.
    await product.merge({ originZone: 'other' }).save()

    const index = await service()
    await index.sync([product.id])

    await product.refresh()
    assert.equal(product.originZone, 'france')
  })

  test('l’indexation garde la zone de repli du fournisseur (fiche sans origine)', async ({
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const supplier = await Supplier.findOrFail(product.supplierId)
    await SupplierProfile.query()
      .where('organizationId', supplier.organizationId!)
      .update({ defaultOriginScope: 'outside_europe' })
    await product.merge({ originCountry: null, madeInEurope: false, originZone: null }).save()

    const index = await service()
    await index.sync([product.id])

    await product.refresh()
    assert.equal(product.originZone, 'other')
    assert.equal(fake.engine.upserted[0][0].originZone, 'other')
  })

  test('le texte vectorisé : noms, catégorie, facettes, début de description', async ({
    assert,
  }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')

    const index = await service()
    await index.sync([product.id])

    const lines = fake.engine.upserted[0][0].embeddingText.split('\n')
    // Le nom source d'abord, puis les noms des langues du site, dans leur ordre.
    assert.deepEqual(lines.slice(0, 3), ['Crayon HB Bleu', 'Blue HB Pencil', 'Blauer HB-Bleistift'])
    assert.equal(lines[9], 'Crayon')
    // Facettes « attribut : valeur », dans la langue source.
    const facets = lines.filter((line) => line.includes(' : '))
    assert.lengthOf(facets, 2)
    assert.isTrue(facets.some((line) => /bleu/i.test(line)))
    assert.include(lines[lines.length - 1], 'Crayon graphite laque bleu')
    // Seule la description de la langue source entre dans le texte.
    assert.notInclude(fake.engine.upserted[0][0].embeddingText, 'Blue-lacquered')
  })

  test('un oui / non vrai vaut `[1]` dans le document et cite son attribut dans le texte vectorisé', async ({
    assert,
  }) => {
    const [yes, no] = [
      await Product.findByOrFail('slug', 'crayon-hb-bleu'),
      await Product.findByOrFail('slug', 'crayon-hb-rouge'),
    ]
    const flag = await Attribute.query()
      .where('type', 'boolean')
      .preload('translations')
      .firstOrFail()
    const name = flag.translations.find((translation) => translation.locale === 'fr')!.name
    await ProductAttribute.create({ productId: yes.id, attributeId: flag.id, valueBoolean: true })
    await ProductAttribute.create({ productId: no.id, attributeId: flag.id, valueBoolean: false })

    const index = await service()
    await index.sync([yes.id, no.id])

    const documents = fake.engine.upserted.flat()
    const [withFlag, withoutFlag] = [yes, no].map((product) =>
      documents.find((document) => document.id === product.id)!
    )
    // Oui : `attributes.<slug> = 1` le retrouve ; le nom seul, sans « : valeur ».
    assert.deepEqual(withFlag.attributes[flag.slug], [1])
    assert.include(withFlag.embeddingText.split('\n'), name)
    // Non : ni champ de facette, ni mention dans le texte.
    assert.notProperty(withoutFlag.attributes, flag.slug)
    assert.notInclude(withoutFlag.embeddingText.split('\n'), name)
  })

  test('le texte vectorisé suit la langue source de la fiche', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await product.merge({ sourceLocale: 'en' }).save()

    const index = await service()
    await index.sync([product.id])

    const lines = fake.engine.upserted[0][0].embeddingText.split('\n')
    assert.deepEqual(lines.slice(0, 2), ['Blue HB Pencil', 'Crayon HB Bleu'])
    assert.equal(lines[9], 'Pencil')
  })

  test('le texte vectorisé ignore les noms des langues hors du site', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await ProductTranslationFactory.merge({
      productId: product.id,
      locale: 'uk',
      name: 'Синій олівець',
    }).create()

    const index = await service()
    await index.sync([product.id])

    assert.notInclude(fake.engine.upserted[0][0].embeddingText, 'Синій олівець')
  })

  test('la description est tronquée, le texte reste borné', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    await db
      .from('product_translations')
      .where('product_id', product.id)
      .where('locale', 'fr')
      .update({ description: 'x'.repeat(5000) })

    const index = await service()
    await index.sync([product.id])

    assert.isBelow(fake.engine.upserted[0][0].embeddingText.length, 800)
  })

  test('un produit inactif, rejeté ou inexistant est retiré de l’index', async ({ assert }) => {
    const products = await Product.query().orderBy('id').limit(2)
    const [inactive, rejected] = products
    await inactive.merge({ isActive: false }).save()
    const reviewer = await UserFactory.apply('platformAdmin').create()
    await new ModerationService().decide({
      targetType: 'product',
      targetId: rejected.id,
      status: 'rejected',
      decidedBy: reviewer,
    })
    fake.engine.removed = []

    const index = await service()
    const result = await index.sync([inactive.id, rejected.id, 999_999])

    assert.deepEqual(result, { indexed: 0, removed: 3 })
    assert.sameMembers(fake.engine.removed.flat(), [inactive.id, rejected.id, 999_999])
    assert.lengthOf(fake.engine.upserted, 0)
  })

  test('rejouer la même synchronisation donne le même résultat', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const index = await service()

    await index.sync([product.id, product.id])
    await index.sync([product.id])

    assert.lengthOf(fake.engine.upserted, 2)
    assert.deepEqual(fake.engine.upserted[0], fake.engine.upserted[1])
  })

  test('l’archivage d’une organisation retire tout son catalogue', async ({ assert }) => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const row = await db
      .from('suppliers')
      .where('id', product.supplierId)
      .select('organization_id')
      .firstOrFail()
    const organization = await Organization.findOrFail(row.organization_id)
    const owned = await db
      .from('products')
      .join('suppliers', 'suppliers.id', 'products.supplier_id')
      .where('suppliers.organization_id', organization.id)
      .select('products.id')
    fake.engine.upserted = []
    fake.engine.removed = []

    const organizations = await app.container.make(OrganizationService)
    await organizations.archive(organization)

    assert.sameMembers(
      fake.engine.removed.flat(),
      owned.map((entry: { id: number }) => entry.id)
    )
    assert.lengthOf(fake.engine.upserted, 0)
  })

  test('la réindexation complète envoie tous les produits visibles, par lots', async ({
    assert,
  }) => {
    searchConfig.batchSize = 3
    const rejected = await Product.query().orderBy('id').firstOrFail()
    const reviewer = await UserFactory.apply('platformAdmin').create()
    await new ModerationService().decide({
      targetType: 'product',
      targetId: rejected.id,
      status: 'rejected',
      decidedBy: reviewer,
    })
    const visible = await Product.query().withScopes((scopes) => scopes.publiclyVisible())

    const index = await service()
    const count = await index.reindexAll()

    const sent = fake.engine.replaced.flat().map((document) => document.id)
    assert.equal(count, visible.length)
    assert.sameMembers(
      sent,
      visible.map((product) => product.id)
    )
    assert.notInclude(sent, rejected.id)
    assert.isTrue(fake.engine.replaced.every((batch) => batch.length <= 3))
  })
})

test.group('Recherche — déclencheurs de synchronisation', (group) => {
  useDatabase(group, { seed: 'full' })

  test('un événement produit met en queue la synchronisation, traitée par le job', async ({
    assert,
  }) => {
    const state = useFakeEngineOnce()
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')

    await emitter.emit(ProductChanged, new ProductChanged(product.id))

    assert.deepEqual(state.engine.indexedIds, [product.id])
    state.restore()
  })

  test('sans MEILISEARCH_HOST, rien n’est mis en queue ni envoyé', async ({ assert }) => {
    const state = useFakeEngineOnce(false)
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')

    await emitter.emit(ProductChanged, new ProductChanged(product.id))

    assert.lengthOf(state.engine.upserted, 0)
    assert.lengthOf(state.engine.removed, 0)
    state.restore()
  })

  test('la modération d’un produit retire sa fiche de l’index', async ({ assert }) => {
    const state = useFakeEngineOnce()
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const reviewer = await UserFactory.apply('platformAdmin').create()

    await new ModerationService().decide({
      targetType: 'product',
      targetId: product.id,
      status: 'rejected',
      decidedBy: reviewer,
    })

    assert.deepEqual(state.engine.removed, [[product.id]])
    state.restore()
  })
})

/** Variante sans hook de groupe, pour les tests qui basculent le moteur eux-mêmes. */
function useFakeEngineOnce(enabled = true) {
  return installFakeEngine(enabled)
}
