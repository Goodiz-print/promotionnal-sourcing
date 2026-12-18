import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import Product from '#models/product'
import ProductVariant from '#models/product_variant'
import ProductPriceTier from '#models/product_price_tier'
import ProductImage from '#models/product_image'
import ProductImageVariant from '#models/product_image_variant'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPriceTier from '#models/product_marking_price_tier'
import ProductDocument from '#models/product_document'
import ProductPackaging from '#models/product_packaging'
import ProductFeedExtra from '#models/product_feed_extra'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Certification from '#models/certification'
import MarkingTechnique from '#models/marking_technique'
import StorageObject from '#models/storage_object'
import Supplier from '#models/supplier'
import SupplierFeedSnapshot from '#models/supplier_feed_snapshot'
import MidoceanConnector from '#services/supplier_feed/midocean_connector'
import SupplierCatalogueImporter, {
  PRODUCT_IDENTITY_CONSTRAINTS,
} from '#services/supplier_feed/supplier_catalogue_importer'
import ProductVariantService from '#services/product_variant_service'
import ProductIndexService from '#services/product_index_service'
import { buildMidoceanIndex } from '#services/supplier_feed/midocean_feed_index'
import { midoceanProductWithExtras } from '#services/supplier_feed/midocean_feed_extras'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import SupplierConnectorRegistry from '#services/supplier_feed/supplier_connector_registry'
import { FALLBACK_CATEGORY_SLUG } from '#services/supplier_feed/supplier_reference_service'
import {
  SupplierFeedIncompleteException,
  UnknownSupplierConnectorException,
} from '#exceptions/supplier_feed_errors'
import { CertificationFactory } from '#database/factories/certification_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierProfileFactory } from '#database/factories/supplier_profile_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import TranslationQueueService from '#services/translation_queue_service'
import { useDatabase } from '#tests/utils/setup'
import { useFakeStorage } from '#tests/utils/storage'
import { pdfBuffer, useFakeGhostscript } from '#tests/utils/pdf'
import {
  FailingOnceVariantService,
  FakeSupplierHttpClient,
  InMemorySupplierConnector,
  DEFAULT_IMAGE_URL,
  normalizedProduct,
  normalizedVariant,
  supplierFixture,
  useFakeImageDownloads,
  withSupplierCredentials,
} from '#tests/utils/supplier_feed'
import { blankMarkingPositionExtras } from '#shared/helpers/supplier_feed'
import type {
  NormalizedMarkingPosition,
  NormalizedMarkingTechnique,
  NormalizedProduct,
  SupplierImportOptions,
} from '#shared/types/supplier_feed'
import type { MidoceanProduct } from '#shared/types/supplier_feed_midocean'

const OPTIONS: SupplierImportOptions = {
  limit: 200,
  locale: 'fr',
  dryRun: false,
  skipImages: false,
}

/** Import via le conteneur (dépendances réelles), sur un connecteur en mémoire. */
async function runImport(connector: InMemorySupplierConnector, options = OPTIONS) {
  const importer = await app.container.make(SupplierCatalogueImporter)
  return importer.import(connector, options)
}

const MARKED = normalizedProduct({
  materialLabels: ['Plastique'],
  variants: [
    normalizedVariant({
      sku: 'EXT-1-NAVY',
      colorLabel: 'Bleu marine 02',
      gtin: '1234567890123',
      stockQuantity: 25,
    }),
    normalizedVariant({ sku: 'EXT-1-RED', colorLabel: 'Rouge', stockQuantity: 0 }),
  ],
  markingPositions: [
    {
      ...blankMarkingPositionExtras(),
      name: 'Clip',
      maxWidthMm: 40,
      maxHeightMm: 8,
      techniques: [
        {
          label: 'SERIGRAPHIE',
          maxColors: 2,
          setupCharge: 35,
          isDefault: false,
          priceTiers: [{ minQuantity: 100, unitPrice: 0.2 }],
        },
        {
          label: 'Technique inconnue XYZ',
          maxColors: 1,
          setupCharge: null,
          isDefault: false,
          priceTiers: [],
        },
      ],
    },
  ],
})

/** Réassort à venir, relatif au jour du test (une date fixe finirait par être passée). */
const NEXT_ARRIVAL = DateTime.now().plus({ days: 30 }).toFormat('yyyy-MM-dd')

function techniqueOf(label: string, isDefault: boolean): NormalizedMarkingTechnique {
  return { label, maxColors: 1, setupCharge: null, isDefault, priceTiers: [] }
}

/** Fiche telle que la décrit le flux le plus complet (Midocean) : tous les champs étendus. */
const RICH = normalizedProduct({
  lifecycleStatus: 'new',
  releasedAt: '2026-03-01',
  lengthMm: 380,
  widthMm: 420,
  heightMm: 5,
  diameterMm: 70,
  dimensionsRaw: '38X42CM',
  netWeightG: 120,
  capacityMl: 500,
  gender: 'Hommes',
  certificationLabels: ['FSC'],
  documents: [
    { url: 'https://docs.fixture.example/fsc.pdf', type: 'certificate', name: 'Certificat FSC' },
  ],
  variants: [
    normalizedVariant({
      sku: 'EXT-1-WH',
      colorLabel: 'Blanc',
      colorCode: 'WH',
      pantone: 'White C',
      sizeLabel: 'XL',
      stockQuantity: 0,
      nextArrivalDate: NEXT_ARRIVAL,
      nextArrivalQty: 1500,
    }),
    normalizedVariant({ sku: 'EXT-1-BK', colorLabel: 'Noir', stockQuantity: 0 }),
  ],
  markingPositions: [
    {
      name: 'Face',
      maxWidthMm: 200,
      maxHeightMm: 100,
      imageWithAreaUrl: 'https://images.fixture.example/face-area.jpg',
      imageWithoutAreaUrl: 'https://images.fixture.example/face.jpg',
      templateUrl: 'https://docs.fixture.example/template.pdf',
      // Deux libellés de la même technique : « par défaut » dès que l'un l'est.
      // « Broderie » aussi marquée : une seule par position, la première gagne.
      techniques: [
        techniqueOf('SERIGRAPHIE', false),
        techniqueOf('Screen printing', true),
        techniqueOf('Broderie', true),
      ],
    },
  ],
  packaging: {
    packageType: 'Polybag',
    unitGrossWeightG: 130,
    innerCartonQty: 10,
    outerCartonQty: 100,
    outerCartonLengthMm: 400,
    outerCartonWidthMm: 300,
    outerCartonHeightMm: 200,
    outerCartonGrossWeightG: 9000,
    outerCartonVolumeM3: 0.024,
  },
})

/** Fiche importée `EXT-1` et ce que l'import étendu y écrit. */
async function importedSheet() {
  const product = await Product.findByOrFail('externalId', 'EXT-1')
  const variants = await ProductVariant.query().where('productId', product.id).orderBy('sku')
  const positions = await ProductMarkingPosition.query()
    .where('productId', product.id)
    .preload('techniques', (query) => query.preload('technique'))
  const packaging = await ProductPackaging.findBy('productId', product.id)
  return { product, variants, positions, packaging }
}

/** Tailles (slugs de l'attribut `size`) portées par chaque déclinaison d'une fiche. */
async function variantSizes(productId: number): Promise<Record<string, string[]>> {
  const variants = await ProductVariant.query()
    .where('productId', productId)
    .preload('attributes', (query) => query.preload('attribute').preload('attributeValue'))
  return Object.fromEntries(
    variants.map((variant) => [
      variant.sku,
      variant.attributes
        .filter((row) => row.attribute.slug === 'size')
        .map((row) => row.attributeValue.slug),
    ])
  )
}

/** Labels d'une fiche par slug, avec leur origine (`manual` ou `feed`). */
async function certificationSources(productId: number): Promise<Record<string, string>> {
  const rows: { slug: string; source: string }[] = await db
    .from('product_certifications')
    .join('certifications', 'certifications.id', 'product_certifications.certification_id')
    .where('product_certifications.product_id', productId)
    .orderBy('certifications.slug')
    .select('certifications.slug', 'product_certifications.source')
  return Object.fromEntries(rows.map((row) => [row.slug, row.source]))
}

test.group('Import de catalogue fournisseur', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeStorage(group)
  useFakeImageDownloads(group)

  test('crée fournisseur, fiche, variantes, paliers, facettes et marquage', async ({ assert }) => {
    const summary = await runImport(new InMemorySupplierConnector([MARKED]))

    assert.include(summary, { fetched: 1, created: 1, updated: 0, failed: 0 })
    assert.deepEqual(summary.unmatchedTechniques, ['Technique inconnue XYZ'])

    const supplier = await Supplier.findByOrFail('slug', 'fixture-supplier')
    const product = await Product.query()
      .where('supplierId', supplier.id)
      .where('externalId', 'EXT-1')
      .preload('translations')
      .preload('attributeValues')
      .firstOrFail()

    assert.equal(product.slug, 'fixture-supplier-ext-1')
    // Référence fournisseur = identifiant du flux ; interne = préfixe + numéro.
    assert.equal(supplier.referencePrefix, 'FIX')
    assert.equal(product.supplierReference, 'EXT-1')
    assert.equal(product.reference, 'FIX-000001')
    assert.equal(product.translations[0].name, 'Stylo bille fixture')
    assert.equal(Number(product.priceMin), 1.2)
    assert.equal(product.originZone, 'france')
    assert.equal(product.stockStatus, 'in_stock')
    assert.isTrue(product.printable)
    // Image copiée dans Cellar : l'URL fournisseur n'est jamais servie.
    assert.match(product.imageUrl ?? '', /^https:\/\/cellar\.test\//)
    const [image] = await ProductImage.query().where('productId', product.id)
    assert.equal(image.sourceUrl, DEFAULT_IMAGE_URL)
    assert.isNotNull(image.storageObjectId)

    const category = await Category.findOrFail(product.categoryId)
    assert.notEqual(category.slug, FALLBACK_CATEGORY_SLUG)

    // « Bleu marine 02 » → nuance bleu marine + sa famille ; « Plastique » → matière.
    const facetSlugs = product.attributeValues.map((value) => value.slug)
    assert.includeMembers(facetSlugs, ['bleu-marine', 'blue', 'red', 'plastic'])

    const navy = await ProductVariant.query()
      .where('productId', product.id)
      .where('sku', 'EXT-1-NAVY')
      .preload('attributes')
      .firstOrFail()
    const navyValues = await AttributeValue.query().whereIn(
      'id',
      navy.attributes.map((attribute) => attribute.attributeValueId)
    )
    assert.sameMembers(
      navyValues.map((value) => value.slug),
      ['bleu-marine', 'blue']
    )
    assert.equal(navy.stockStatus, 'in_stock')

    const [position] = await ProductMarkingPosition.query()
      .where('productId', product.id)
      .preload('techniques')
    const screen = await MarkingTechnique.findByOrFail('slug', 'screen-printing')
    assert.deepEqual(
      position.techniques.map((technique) => technique.markingTechniqueId),
      [screen.id]
    )
    const markingTiers = await ProductMarkingPriceTier.query().where('productId', product.id)
    assert.lengthOf(markingTiers, 1)
  })

  test('couleur non reconnue : repli sur la famille de couleur annoncée par le flux', async ({
    assert,
  }) => {
    const product = normalizedProduct({
      externalId: 'EXT-GROUP',
      variants: [
        normalizedVariant({
          sku: 'EXT-GROUP-RY',
          colorLabel: 'Royal',
          colorGroupLabel: 'Bleu',
        }),
        normalizedVariant({ sku: 'EXT-GROUP-XX', colorLabel: 'Zorglub', colorGroupLabel: null }),
      ],
    })

    await runImport(new InMemorySupplierConnector([product]))

    const variants = await ProductVariant.query()
      .whereIn('sku', ['EXT-GROUP-RY', 'EXT-GROUP-XX'])
      .preload('attributes')
      .orderBy('sku')
    const [grouped, unknown] = variants
    const values = await AttributeValue.query().whereIn(
      'id',
      grouped.attributes.map((attribute) => attribute.attributeValueId)
    )
    assert.deepEqual(
      values.map((value) => value.slug),
      ['blue']
    )
    // Le libellé du fournisseur reste celui de la déclinaison.
    assert.equal(grouped.colorLabel, 'Royal')
    assert.lengthOf(unknown.attributes, 0)
  })

  test('tailles : axe de la déclinaison, facettes de la fiche, inconnues signalées au bilan', async ({
    assert,
  }) => {
    const sized = (sku: string, sizeLabel: string | null) =>
      normalizedVariant({ sku, colorLabel: 'Bleu', sizeLabel })
    const product = normalizedProduct({
      externalId: 'EXT-SIZE',
      variants: [
        sized('EXT-SIZE-S', 'S'),
        sized('EXT-SIZE-XXL', 'XXL'),
        sized('EXT-SIZE-ML', 'M/L'),
        sized('EXT-SIZE-KID', '5-6'),
        sized('EXT-SIZE-38', '38'),
        sized('EXT-SIZE-SM', 'S-M'),
        sized('EXT-SIZE-XLXX', 'XL/XX'),
        sized('EXT-SIZE-12', '12'),
      ],
    })

    const summary = await runImport(new InMemorySupplierConnector([product]))

    // Nombre seul (« 12 ») : pas un âge. « XL/XX » : reconnue en partie, signalée.
    assert.deepEqual(summary.unmatchedSizes, ['12', '38', 'XL/XX'])
    const imported = await Product.query()
      .where('externalId', 'EXT-SIZE')
      .preload('attributeValues', (query) => query.preload('attribute'))
      .firstOrFail()
    const sizeFacets = imported.attributeValues
      .filter((value) => value.attribute.slug === 'size')
      .map((value) => value.slug)
    assert.sameMembers(sizeFacets, ['s', '2xl', 'm', 'l', 'kids', 'xl'])

    // Une seule valeur par attribut et déclinaison : « M/L » et « S-M » restent à la fiche.
    assert.deepEqual(await variantSizes(imported.id), {
      'EXT-SIZE-12': [],
      'EXT-SIZE-38': [],
      'EXT-SIZE-KID': ['kids'],
      'EXT-SIZE-ML': [],
      'EXT-SIZE-S': ['s'],
      'EXT-SIZE-SM': [],
      'EXT-SIZE-XLXX': ['xl'],
      'EXT-SIZE-XXL': ['2xl'],
    })
  })

  test('tailles : réimport avec une autre taille, puis sans taille', async ({ assert }) => {
    const withSize = (sizeLabel: string | null) =>
      normalizedProduct({
        externalId: 'EXT-RESIZE',
        variants: [normalizedVariant({ sku: 'EXT-RESIZE-1', sizeLabel })],
      })

    await runImport(new InMemorySupplierConnector([withSize('M')]))
    await runImport(new InMemorySupplierConnector([withSize('XL')]))
    const product = await Product.findByOrFail('externalId', 'EXT-RESIZE')
    assert.deepEqual(await variantSizes(product.id), { 'EXT-RESIZE-1': ['xl'] })

    await runImport(new InMemorySupplierConnector([withSize(null)]))
    assert.deepEqual(await variantSizes(product.id), { 'EXT-RESIZE-1': [] })
    const facets = await product.related('attributeValues').query().preload('attribute')
    assert.notInclude(
      facets.map((value) => value.attribute.slug),
      'size'
    )
  })

  test('second import idempotent : mise à jour, prix remplacés, aucun doublon', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([MARKED]))

    const repriced = {
      ...MARKED,
      name: 'Stylo bille fixture v2',
      priceTiers: [{ minQuantity: 250, unitPrice: 0.99 }],
      variants: [MARKED.variants[0]],
    }
    const summary = await runImport(new InMemorySupplierConnector([repriced]))
    assert.include(summary, { created: 0, updated: 1, failed: 0 })

    const products = await Product.query().where('externalId', 'EXT-1')
    assert.lengthOf(products, 1)
    const tiers = await ProductPriceTier.query().where('productId', products[0].id)
    assert.deepEqual(
      tiers.map((tier) => [tier.minQuantity, Number(tier.unitPrice)]),
      [[250, 0.99]]
    )
    const variants = await ProductVariant.query().where('productId', products[0].id)
    assert.deepEqual(
      variants.map((variant) => variant.sku),
      ['EXT-1-NAVY']
    )
    const images = await ProductImage.query().where('productId', products[0].id)
    assert.lengthOf(images, 1)
  })

  test('fiche riche : caractéristiques, couleur, réassort, conditionnement, technique par défaut', async ({
    assert,
  }) => {
    const summary = await runImport(new InMemorySupplierConnector([RICH]))
    assert.include(summary, { created: 1, failed: 0 })
    const { product, variants, positions, packaging } = await importedSheet()

    assert.include(product.serialize(), {
      lengthMm: 380,
      widthMm: 420,
      heightMm: 5,
      diameterMm: 70,
      dimensionsRaw: '38X42CM',
      netWeightG: 120,
      capacityMl: 500,
      gender: 'Hommes',
    })
    // Date de sortie du flux, pas la date d'import de la nouveauté.
    assert.equal(product.releasedAt?.toISODate(), '2026-03-01')
    // Aucune déclinaison en stock, une en réassort : fiche « sur commande ».
    assert.equal(product.stockStatus, 'on_order')

    const [black, white] = variants
    assert.include(white.serialize(), {
      colorLabel: 'Blanc',
      colorCode: 'WH',
      pantone: 'White C',
      nextArrivalQty: 1500,
      stockQuantity: 0,
      stockStatus: 'on_order',
    })
    assert.equal(white.nextArrivalDate?.toISODate(), NEXT_ARRIVAL)
    assert.include(black.serialize(), {
      colorLabel: 'Noir',
      colorCode: null,
      pantone: null,
      nextArrivalDate: null,
      nextArrivalQty: null,
      stockStatus: 'out_of_stock',
    })

    assert.include(packaging?.serialize(), { innerCartonQty: 10, outerCartonQty: 100 })
    assert.equal(Number(packaging?.outerCartonVolumeM3), 0.024)

    assert.sameDeepMembers(
      positions[0].techniques.map((row) => [row.technique.slug, row.isDefault]),
      [
        ['screen-printing', true],
        ['embroidery', false],
      ]
    )
  })

  test('PDF et photo de zone injoignables écartés sans bloquer la fiche ; zone sans gabarit', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([RICH]))
    const { product, positions } = await importedSheet()

    assert.lengthOf(await ProductDocument.query().where('productId', product.id), 0)
    assert.isNull(positions[0].templateDocumentId)
    assert.isNull(positions[0].imageStorageObjectId)
  })

  test('flux pauvre : champs étendus à null, aucune technique par défaut', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([MARKED]))
    const { product, variants, positions, packaging } = await importedSheet()

    assert.include(product.serialize(), {
      lengthMm: null,
      widthMm: null,
      heightMm: null,
      diameterMm: null,
      dimensionsRaw: null,
      netWeightG: null,
      capacityMl: null,
      gender: null,
      releasedAt: null,
    })
    assert.deepEqual(
      variants.map((variant) => [variant.sku, variant.colorLabel, variant.stockStatus]),
      [
        ['EXT-1-NAVY', 'Bleu marine 02', 'in_stock'],
        // Stock à zéro sans réassort annoncé : épuisé, pas « sur commande ».
        ['EXT-1-RED', 'Rouge', 'out_of_stock'],
      ]
    )
    variants.forEach((variant) =>
      assert.include(variant.serialize(), {
        colorCode: null,
        pantone: null,
        nextArrivalDate: null,
        nextArrivalQty: null,
      })
    )
    assert.isFalse(positions[0].techniques.some((row) => row.isDefault))
    assert.isNull(packaging)
  })

  test('réimport identique d’une fiche riche : mêmes valeurs, aucun doublon', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([RICH]))
    const first = await importedSheet()
    const summary = await runImport(new InMemorySupplierConnector([RICH]))
    const second = await importedSheet()

    assert.include(summary, { created: 0, updated: 1, failed: 0 })
    assert.lengthOf(await Product.query().where('externalId', 'EXT-1'), 1)
    assert.lengthOf(await ProductPackaging.query().where('productId', second.product.id), 1)
    assert.deepEqual(
      second.variants.map((variant) => variant.id),
      first.variants.map((variant) => variant.id)
    )
    assert.equal(second.product.releasedAt?.toISODate(), '2026-03-01')
    assert.equal(second.variants[1].nextArrivalDate?.toISODate(), NEXT_ARRIVAL)
    assert.lengthOf(second.positions, 1)
    assert.lengthOf(second.positions[0].techniques, 2)
  })

  test('réimport : champs étendus mis à jour, effacés quand le flux ne les donne plus', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([RICH]))
    const [white, black] = RICH.variants
    const poorer = {
      ...RICH,
      releasedAt: null,
      netWeightG: 150,
      gender: null,
      variants: [{ ...white, pantone: null, nextArrivalDate: null, nextArrivalQty: null }, black],
      markingPositions: [
        { ...RICH.markingPositions[0], techniques: [techniqueOf('Broderie', true)] },
      ],
      packaging: { ...RICH.packaging!, innerCartonQty: null, outerCartonVolumeM3: null },
    }
    await runImport(new InMemorySupplierConnector([poorer]))
    const { product, variants, positions, packaging } = await importedSheet()

    assert.include(product.serialize(), { netWeightG: 150, gender: null, lengthMm: 380 })
    // Le flux ne donne plus de date : celle déjà connue est conservée.
    assert.equal(product.releasedAt?.toISODate(), '2026-03-01')
    assert.include(variants[1].serialize(), {
      colorCode: 'WH',
      pantone: null,
      nextArrivalDate: null,
      nextArrivalQty: null,
      // Plus de réassort annoncé : de « sur commande » à épuisé.
      stockStatus: 'out_of_stock',
    })
    assert.equal(product.stockStatus, 'out_of_stock')
    assert.include(packaging?.serialize(), {
      innerCartonQty: null,
      outerCartonVolumeM3: null,
      outerCartonQty: 100,
    })
    assert.deepEqual(
      positions[0].techniques.map((row) => [row.technique.slug, row.isDefault]),
      [['embroidery', true]]
    )
  })

  test('conditionnement entièrement vide dans le flux : ligne existante conservée', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([RICH]))
    await runImport(new InMemorySupplierConnector([{ ...RICH, packaging: null }]))

    const { packaging } = await importedSheet()
    assert.equal(packaging?.innerCartonQty, 10)
  })

  test('réassort à une date passée : date conservée, mais épuisé et non « sur commande »', async ({
    assert,
  }) => {
    const [white, black] = RICH.variants
    const yesterday = DateTime.now().minus({ days: 1 }).toFormat('yyyy-MM-dd')
    const stale = { ...RICH, variants: [{ ...white, nextArrivalDate: yesterday }, black] }
    await runImport(new InMemorySupplierConnector([stale]))
    const { product, variants } = await importedSheet()

    assert.equal(variants[1].nextArrivalDate?.toISODate(), yesterday)
    assert.equal(variants[1].stockStatus, 'out_of_stock')
    assert.equal(product.stockStatus, 'out_of_stock')
  })

  test('réassort le jour même : encore « sur commande »', async ({ assert }) => {
    const [white, black] = RICH.variants
    const today = DateTime.now().toFormat('yyyy-MM-dd')
    await runImport(
      new InMemorySupplierConnector([
        { ...RICH, variants: [{ ...white, nextArrivalDate: today }, black] },
      ])
    )
    const { variants } = await importedSheet()
    assert.equal(variants[1].stockStatus, 'on_order')
  })

  test('valeurs décimales du flux : arrondies, la fiche n’est pas rejetée', async ({ assert }) => {
    const decimal = {
      ...RICH,
      lengthMm: 12.5,
      netWeightG: 120.4,
      capacityMl: 499.6,
      packaging: { ...RICH.packaging!, innerCartonQty: 9.5, outerCartonLengthMm: 400.2 },
    }
    const summary = await runImport(new InMemorySupplierConnector([decimal]))
    const { product, packaging } = await importedSheet()

    assert.include(summary, { created: 1, failed: 0 })
    assert.include(product.serialize(), { lengthMm: 13, netWeightG: 120, capacityMl: 500 })
    assert.include(packaging?.serialize(), { innerCartonQty: 10, outerCartonLengthMm: 400 })
  })

  test('date de sortie : nouveauté sans date = date d’import, gardée au réimport', async ({
    assert,
  }) => {
    const undated = { ...RICH, releasedAt: null }
    await runImport(new InMemorySupplierConnector([undated]))
    const created = await Product.findByOrFail('externalId', 'EXT-1')
    assert.isNotNull(created.releasedAt)
    // Fiche vieillie en base : le réimport ne remet pas la date à aujourd'hui.
    await created.merge({ releasedAt: created.releasedAt!.minus({ days: 40 }) }).save()
    const aged = created.releasedAt!.toISODate()

    await runImport(new InMemorySupplierConnector([undated]))
    await created.refresh()
    assert.equal(created.releasedAt?.toISODate(), aged)

    // Le flux finit par donner la date réelle : elle remplace la date d'import.
    await runImport(new InMemorySupplierConnector([{ ...undated, releasedAt: '2026-02-10' }]))
    await created.refresh()
    assert.equal(created.releasedAt?.toISODate(), '2026-02-10')
  })

  test('date de sortie invalide dans le flux : ignorée', async ({ assert }) => {
    const summary = await runImport(
      new InMemorySupplierConnector([
        normalizedProduct({ releasedAt: '2026-02-30', lifecycleStatus: 'active' }),
      ])
    )
    assert.include(summary, { created: 1, failed: 0 })
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    assert.isNull(product.releasedAt)
  })

  test('catégorie non reconnue → « Non classé », signalée au bilan', async ({ assert }) => {
    const odd = normalizedProduct({
      externalId: 'EXT-ODD',
      name: 'Zorglub quantique',
      categoryRaw: 'Rubrique inexistante',
      variants: [],
    })
    const summary = await runImport(new InMemorySupplierConnector([odd]))

    assert.deepEqual(summary.unmatchedCategories, ['Rubrique inexistante'])
    const product = await Product.findByOrFail('externalId', 'EXT-ODD')
    const category = await Category.findOrFail(product.categoryId)
    assert.equal(category.slug, FALLBACK_CATEGORY_SLUG)
  })

  test('dry-run : bilan calculé, rien d’écrit (pas même « Non classé »)', async ({ assert }) => {
    const odd = normalizedProduct({
      externalId: 'EXT-ODD',
      name: 'Zorglub quantique',
      categoryRaw: 'Rubrique inexistante',
    })
    const summary = await runImport(new InMemorySupplierConnector([MARKED, odd]), {
      ...OPTIONS,
      dryRun: true,
    })

    assert.include(summary, { fetched: 2, created: 0, updated: 0 })
    assert.deepEqual(summary.unmatchedCategories, ['Rubrique inexistante'])
    assert.isNull(await Supplier.findBy('slug', 'fixture-supplier'))
    assert.isNull(await Product.findBy('externalId', 'EXT-1'))
    assert.isNull(await Category.findBy('slug', FALLBACK_CATEGORY_SLUG))
  })

  test('une fiche désactivée n’est pas republiée par un nouvel import', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([MARKED]))
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    await product.merge({ isActive: false }).save()

    await runImport(new InMemorySupplierConnector([MARKED]))
    await product.refresh()
    assert.isFalse(product.isActive)
  })

  test('met en file la traduction de chaque fiche publiée, dans sa langue source', async ({
    assert,
  }) => {
    const queued: { productId: number; sourceLocale: string }[] = []
    app.container.swap(TranslationQueueService, () => {
      return {
        async queue(entity: string, productId: number, sourceLocale: string) {
          assert.equal(entity, 'product')
          queued.push({ productId, sourceLocale })
          return true
        },
      } as unknown as TranslationQueueService
    })

    try {
      await runImport(new InMemorySupplierConnector([MARKED]), { ...OPTIONS, locale: 'de' })
      const product = await Product.findByOrFail('externalId', 'EXT-1')
      assert.deepEqual(queued, [{ productId: product.id, sourceLocale: 'de' }])

      // Jamais traduite (job en échec, traduction coupée) : un nouvel import la remet en file.
      await runImport(new InMemorySupplierConnector([MARKED]), { ...OPTIONS, locale: 'de' })
      assert.lengthOf(queued, 2)

      // Déjà traduite et texte inchangé : rien en file, la queue n'est pas encombrée.
      await ProductTranslationFactory.merge({
        productId: product.id,
        locale: 'fr',
        isAuto: true,
      }).create()
      await runImport(new InMemorySupplierConnector([MARKED]), { ...OPTIONS, locale: 'de' })
      assert.lengthOf(queued, 2)

      // Texte source modifié : la fiche est à retraduire.
      const renamed = { ...MARKED, name: `${MARKED.name} XL` }
      await runImport(new InMemorySupplierConnector([renamed]), { ...OPTIONS, locale: 'de' })
      assert.lengthOf(queued, 3)

      // Une fiche désactivée n'est pas traduite, même modifiée.
      await product.merge({ isActive: false }).save()
      const again = { ...MARKED, name: `${MARKED.name} XXL` }
      await runImport(new InMemorySupplierConnector([again]), { ...OPTIONS, locale: 'de' })
      assert.lengthOf(queued, 3)
    } finally {
      app.container.restore(TranslationQueueService)
    }
  })

  test('fiche sans pays : la provenance par défaut du fournisseur rattaché donne la zone', async ({
    assert,
  }) => {
    const unknown = normalizedProduct({ externalId: 'EXT-NOWHERE', originCountry: null })
    await runImport(new InMemorySupplierConnector([unknown]))
    const imported = await Product.findByOrFail('externalId', 'EXT-NOWHERE')
    assert.isNull(imported.originZone)

    const organization = await OrganizationFactory.apply('supplier').create()
    await SupplierProfileFactory.merge({
      organizationId: organization.id,
      defaultOriginScope: 'europe',
    }).create()
    await Supplier.query().where('id', imported.supplierId).update({
      organizationId: organization.id,
    })

    await runImport(new InMemorySupplierConnector([unknown, MARKED]))
    await imported.refresh()
    assert.equal(imported.originZone, 'europe')
    // Le pays du flux garde la priorité.
    const french = await Product.findByOrFail('externalId', 'EXT-1')
    assert.equal(french.originZone, 'france')
  })

  test('flux complet : les fiches absentes sont désactivées', async ({ assert }) => {
    const other = normalizedProduct({ externalId: 'EXT-OTHER' })
    await runImport(new InMemorySupplierConnector([MARKED, other]))
    // Fiche rattachée : ses produits sont publiés (visibilité stockée, #337).
    const imported = await Product.findByOrFail('externalId', 'EXT-OTHER')
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await Supplier.findOrFail(imported.supplierId)
    await supplier.merge({ organizationId: organization.id }).save()
    await imported.refresh()
    assert.isTrue(imported.isPubliclyVisible)

    const summary = await runImport(new InMemorySupplierConnector([MARKED]))
    assert.equal(summary.deactivated, 1)
    const missing = await Product.findByOrFail('externalId', 'EXT-OTHER')
    const kept = await Product.findByOrFail('externalId', 'EXT-1')
    assert.isFalse(missing.isActive)
    // Désactivation de masse, hors hook : la visibilité stockée suit (#337).
    assert.isFalse(missing.isPubliclyVisible)
    assert.isTrue(kept.isActive)
    assert.isTrue(kept.isPubliclyVisible)
  })

  test('import intégral (--full) : désactive même à volume égal ou supérieur', async ({
    assert,
  }) => {
    const other = normalizedProduct({ externalId: 'EXT-OTHER' })
    await runImport(new InMemorySupplierConnector([MARKED, other]))

    // Sans limite, le flux est complet par définition.
    const summary = await runImport(new InMemorySupplierConnector([MARKED]), {
      ...OPTIONS,
      limit: null,
    })
    assert.equal(summary.fetched, 1)
    assert.equal(summary.deactivated, 1)
    const missing = await Product.findByOrFail('externalId', 'EXT-OTHER')
    assert.isFalse(missing.isActive)
  })

  test('import intégral amputé d’un flux annexe : annulé, rien d’écrit ni désactivé', async ({
    assert,
  }) => {
    const other = normalizedProduct({ externalId: 'EXT-OTHER' })
    await runImport(new InMemorySupplierConnector([MARKED, other]))
    const tiersBefore = await ProductPriceTier.query().count('* as total')

    // Flux prix indisponible : la fiche arrive sans palier.
    const connector = new InMemorySupplierConnector([{ ...MARKED, priceTiers: [] }])
    connector.missingFeeds = ['prix']
    await assert.rejects(
      () => runImport(connector, { ...OPTIONS, limit: null }),
      SupplierFeedIncompleteException
    )

    const tiersAfter = await ProductPriceTier.query().count('* as total')
    assert.deepEqual(tiersAfter[0].$extras, tiersBefore[0].$extras)
    const stillActive = await Product.findByOrFail('externalId', 'EXT-OTHER')
    assert.isTrue(stillActive.isActive)
  })

  test('flux annexe manquant : signalé au bilan (dry-run et import limité)', async ({ assert }) => {
    const connector = new InMemorySupplierConnector([MARKED])
    connector.missingFeeds = ['stock', 'prix']

    const dryRun = await runImport(connector, { ...OPTIONS, limit: null, dryRun: true })
    assert.deepEqual(dryRun.missingFeeds, ['prix', 'stock'])

    const limited = await runImport(connector)
    assert.deepEqual(limited.missingFeeds, ['prix', 'stock'])
    assert.equal(limited.created, 1)
  })

  test('flux amputé : désactivation en masse refusée, sauf demande explicite', async ({
    assert,
  }) => {
    const catalogue = Array.from({ length: 12 }, (_, index) =>
      normalizedProduct({
        externalId: `EXT-${index}`,
        variants: [{ ...MARKED.variants[0], sku: `EXT-${index}-A` }],
      })
    )
    await runImport(new InMemorySupplierConnector(catalogue), { ...OPTIONS, limit: null })
    const activeCount = async () => {
      const rows = await Product.query().where('isActive', true).whereNotNull('externalId')
      return rows.length
    }

    // 11 fiches sur 12 disparues d'un coup : le flux est jugé amputé.
    const truncated = new InMemorySupplierConnector(catalogue.slice(0, 1))
    const guarded = await runImport(truncated, { ...OPTIONS, limit: null })
    assert.equal(guarded.deactivated, 0)
    assert.equal(guarded.deactivationSkipped, 11)
    assert.equal(await activeCount(), 12)

    const forced = await runImport(truncated, {
      ...OPTIONS,
      limit: null,
      allowMassDeactivation: true,
    })
    assert.equal(forced.deactivated, 11)
    assert.equal(forced.deactivationSkipped, 0)
    assert.equal(await activeCount(), 1)
  })

  test('flux tronqué par --limit : rien n’est désactivé', async ({ assert }) => {
    const other = normalizedProduct({ externalId: 'EXT-OTHER' })
    await runImport(new InMemorySupplierConnector([MARKED, other]))

    // 1 produit récupéré pour limit = 1 : le flux peut être tronqué.
    const summary = await runImport(new InMemorySupplierConnector([MARKED, other]), {
      ...OPTIONS,
      limit: 1,
    })
    assert.equal(summary.deactivated, 0)
    const stillActive = await Product.findByOrFail('externalId', 'EXT-OTHER')
    assert.isTrue(stillActive.isActive)
  })

  test('deux codes au même slug : suffixe, aucun échec', async ({ assert }) => {
    const summary = await runImport(
      new InMemorySupplierConnector([
        normalizedProduct({ externalId: 'AB 12', variants: [] }),
        normalizedProduct({ externalId: 'AB-12', variants: [] }),
      ])
    )
    assert.deepEqual(summary.errors, [])
    assert.include(summary, { created: 2, failed: 0 })
    const products = await Product.query().whereIn('externalId', ['AB 12', 'AB-12'])
    const slugs = products.map((product) => product.slug)
    assert.sameMembers(slugs, ['fixture-supplier-ab-12', 'fixture-supplier-ab-12-2'])
  })

  test('slug déjà suffixé en base : suffixe suivant, slugs voisins ignorés', async ({ assert }) => {
    await runImport(
      new InMemorySupplierConnector([
        normalizedProduct({ externalId: 'AB 12', variants: [] }),
        normalizedProduct({ externalId: 'AB-12', variants: [] }),
        normalizedProduct({ externalId: 'AB-12-EXTRA', variants: [] }),
      ])
    )
    const summary = await runImport(
      new InMemorySupplierConnector([normalizedProduct({ externalId: 'AB--12', variants: [] })])
    )
    assert.include(summary, { created: 1, failed: 0 })
    const product = await Product.findByOrFail('externalId', 'AB--12')
    assert.equal(product.slug, 'fixture-supplier-ab-12-3')
  })

  test('code sans caractère sluggable : pas de collision avec la famille du fournisseur', async ({
    assert,
  }) => {
    const summary = await runImport(
      new InMemorySupplierConnector([
        normalizedProduct({ externalId: '2', variants: [] }),
        normalizedProduct({ externalId: '中文', variants: [] }),
        normalizedProduct({ externalId: '---', variants: [] }),
      ])
    )
    assert.include(summary, { created: 3, failed: 0 })
    const products = await Product.query().whereIn('externalId', ['2', '中文', '---'])
    assert.sameMembers(
      products.map((product) => product.slug),
      ['fixture-supplier-2', 'fixture-supplier-', 'fixture-supplier--2']
    )
  })

  test('code au slug très long : base tronquée, suffixe dans la colonne', async ({ assert }) => {
    // `€` devient `euro` : 100 caractères donnent un slug de 400.
    const ids = ['€'.repeat(100), `${'€'.repeat(99)} `]
    const summary = await runImport(
      new InMemorySupplierConnector(
        ids.map((externalId) => normalizedProduct({ externalId, variants: [] }))
      )
    )
    assert.deepEqual(summary.errors, [])
    assert.include(summary, { created: 2, failed: 0 })
    const products = await Product.query().whereIn('externalId', ids)
    const slugs = products.map((product) => product.slug)
    const base = `fixture-supplier-${'euro'.repeat(100)}`.slice(0, 247)
    assert.sameMembers(slugs, [base, `${base}-2`])
  })

  test('code sans caractère sluggable : base `<fournisseur>-` conservée', async ({ assert }) => {
    // `---` et `???` donnent un slug vide.
    const ids = ['---', '???']
    const summary = await runImport(
      new InMemorySupplierConnector(
        ids.map((externalId) => normalizedProduct({ externalId, variants: [] }))
      )
    )
    assert.deepEqual(summary.errors, [])
    const products = await Product.query().whereIn('externalId', ids)
    const slugs = products.map((product) => product.slug)
    assert.sameMembers(slugs, ['fixture-supplier-', 'fixture-supplier--2'])
  })

  test('violation d’unicité concurrente sur la fiche : transaction rejouée une fois', async ({
    assert,
  }) => {
    const variants = new FailingOnceVariantService(PRODUCT_IDENTITY_CONSTRAINTS[0])
    app.container.swap(ProductVariantService, () => variants)
    // Le rejeu doit laisser une trace : on capte les warnings du logger applicatif.
    const warnings: unknown[] = []
    const warn = logger.warn
    logger.warn = ((payload: unknown) => warnings.push(payload)) as typeof logger.warn
    try {
      const summary = await runImport(new InMemorySupplierConnector([MARKED]))
      assert.deepEqual(summary.errors, [])
      assert.include(summary, { created: 1, failed: 0 })
    } finally {
      logger.warn = warn
      app.container.restore(ProductVariantService)
    }
    assert.equal(variants.calls, 2)
    assert.deepInclude(warnings, {
      supplier: 'fixture-supplier',
      externalId: 'EXT-1',
      constraint: PRODUCT_IDENTITY_CONSTRAINTS[0],
    })
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    assert.equal(product.slug, 'fixture-supplier-ext-1')
    assert.lengthOf(await ProductVariant.query().where('productId', product.id), 2)
  })

  test('violation d’unicité d’une autre contrainte : pas de nouvel essai', async ({ assert }) => {
    const variants = new FailingOnceVariantService('product_variants_product_id_sku_unique')
    app.container.swap(ProductVariantService, () => variants)
    try {
      const summary = await runImport(new InMemorySupplierConnector([MARKED]))
      assert.include(summary, { created: 0, failed: 1 })
    } finally {
      app.container.restore(ProductVariantService)
    }
    assert.equal(variants.calls, 1)
    assert.isNull(await Product.findBy('externalId', 'EXT-1'))
  })

  test('un label éco saisi au back-office survit à l’import', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([MARKED]))
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    const label = await CertificationFactory.merge({ isEco: true }).create()
    await product.related('certifications').attach([label.id])

    await runImport(new InMemorySupplierConnector([MARKED]))
    await product.refresh()
    assert.isTrue(product.isEco)
  })

  test('certifications du flux rattachées en `feed`, label inconnu signalé au bilan', async ({
    assert,
  }) => {
    const product = normalizedProduct({
      externalId: 'EXT-CERT',
      certificationLabels: ['FSC', 'OEKO-TEX', 'PETA'],
    })

    const summary = await runImport(new InMemorySupplierConnector([product]))

    assert.deepEqual(summary.unmatchedCertifications, ['PETA'])
    const imported = await Product.findByOrFail('externalId', 'EXT-CERT')
    assert.deepEqual(await certificationSources(imported.id), {
      'fsc': 'feed',
      'oeko-tex-standard-100': 'feed',
    })
    // FSC est un label éco.
    assert.isTrue(imported.isEco)
  })

  test('certifications au réimport : retirées du flux détachées, saisies manuelles gardées', async ({
    assert,
  }) => {
    const withLabels = (certificationLabels: string[]) =>
      normalizedProduct({ externalId: 'EXT-RECERT', certificationLabels })
    await runImport(new InMemorySupplierConnector([withLabels(['FSC', 'GOTS'])]))
    const product = await Product.findByOrFail('externalId', 'EXT-RECERT')
    const manual = await Certification.query().whereIn('slug', ['bci', 'reach'])
    await product.related('certifications').attach(manual.map((label) => label.id))

    // REACH, déjà saisi à la main, est annoncé par le flux : il reste `manual`.
    await runImport(new InMemorySupplierConnector([withLabels(['GOTS', 'REACH'])]))
    assert.deepEqual(await certificationSources(product.id), {
      bci: 'manual',
      gots: 'feed',
      reach: 'manual',
    })

    await runImport(new InMemorySupplierConnector([withLabels([])]))
    assert.deepEqual(await certificationSources(product.id), { bci: 'manual', reach: 'manual' })
  })

  test('dry-run : certifications inconnues au bilan, rien de rattaché', async ({ assert }) => {
    const product = normalizedProduct({
      externalId: 'EXT-DRY-CERT',
      certificationLabels: ['FSC', 'PETA'],
    })

    const summary = await runImport(new InMemorySupplierConnector([product]), {
      ...OPTIONS,
      dryRun: true,
    })

    assert.deepEqual(summary.unmatchedCertifications, ['PETA'])
    assert.isNull(await Product.findBy('externalId', 'EXT-DRY-CERT'))
  })

  test('une fiche invalide est comptée en échec sans bloquer les autres', async ({ assert }) => {
    const broken = normalizedProduct({
      externalId: 'EXT-BROKEN',
      // Palier en double : refusé par ProductVariantService.
      priceTiers: [
        { minQuantity: 100, unitPrice: 1 },
        { minQuantity: 100, unitPrice: 2 },
      ],
    })
    const fine = normalizedProduct({ externalId: 'EXT-FINE' })
    const summary = await runImport(new InMemorySupplierConnector([broken, fine]))

    assert.include(summary, { created: 1, failed: 1 })
    assert.equal(summary.errors[0].externalId, 'EXT-BROKEN')
    assert.isNull(await Product.findBy('externalId', 'EXT-BROKEN'))
    assert.isNotNull(await Product.findBy('externalId', 'EXT-FINE'))
  })

  test('le registre résout les connecteurs, PF Concept en dernier, et refuse une clé inconnue', async ({
    assert,
  }) => {
    const registry = await app.container.make(SupplierConnectorRegistry)
    assert.deepEqual(
      registry.all().map((connector) => connector.key),
      ['passot', 'inspirion', 'makito', 'midocean', 'pfconcept']
    )
    assert.throws(() => registry.get('acme'), UnknownSupplierConnectorException)
  })
})

test.group('Import de catalogue fournisseur — images copiées dans Cellar', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeStorage(group)

  const URL_A = 'https://images.fixture.example/a.jpg'
  const URL_B = 'https://images.fixture.example/b.jpg'
  const URL_C = 'https://images.fixture.example/c.jpg'

  const downloads = useFakeImageDownloads(group, [URL_A, URL_B])

  const withImages = (...urls: string[]) =>
    normalizedProduct({
      images: urls.map((url, index) => ({ url, role: index === 0 ? 'primary' : 'view' })),
    })

  async function gallery() {
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    return ProductImage.query().where('productId', product.id).orderBy('position')
  }

  test('images déjà copiées : réutilisées sans re-téléchargement', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A, URL_B)]))
    const before = await gallery()
    assert.deepEqual(
      before.map((image) => image.sourceUrl),
      [URL_A, URL_B]
    )
    assert.isTrue(before.every((image) => image.storageObjectId !== null))
    assert.lengthOf(downloads.http.downloads, 2)

    downloads.http.downloads = []
    await runImport(new InMemorySupplierConnector([withImages(URL_A, URL_B)]))
    assert.lengthOf(downloads.http.downloads, 0)
    const after = await gallery()
    assert.deepEqual(
      after.map((image) => image.id),
      before.map((image) => image.id)
    )
  })

  test('image servie en octet-stream : reconnue à son contenu et copiée', async ({ assert }) => {
    const jpeg = downloads.http.files[URL_A]
    downloads.http.files[URL_A] = { content: jpeg.content, mimeType: 'application/octet-stream' }

    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))

    const [image] = await gallery()
    const object = await StorageObject.findOrFail(image.storageObjectId)
    assert.equal(object.mimeType, 'image/jpeg')
    assert.match(object.key, /\.jpg$/)
  })

  async function variantNames(imageId: number) {
    const variants = await ProductImageVariant.query()
      .where('productImageId', imageId)
      .orderBy('width')
    return variants.map((variant) => variant.name)
  }

  test('miniatures générées pour chaque image importée', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A, URL_B)]))
    const images = await gallery()

    const names = await Promise.all(images.map((image) => variantNames(image.id)))
    assert.deepEqual(names, [
      ['card', 'detail', 'zoom'],
      ['card', 'detail', 'zoom'],
    ])
    // Dimensions de l'original renseignées par la génération.
    await images[0].refresh()
    assert.deepEqual([images[0].width, images[0].height], [600, 300])
  })

  test('galerie inchangée : miniatures manquantes replanifiées, sans re-téléchargement', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))
    const [image] = await gallery()
    // Simule un job en échec : la variante « zoom » n'a jamais été créée.
    await ProductImageVariant.query()
      .where('productImageId', image.id)
      .where('name', 'zoom')
      .delete()

    downloads.http.downloads = []
    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))

    assert.lengthOf(downloads.http.downloads, 0)
    const [after] = await gallery()
    assert.equal(after.id, image.id)
    assert.deepEqual(await variantNames(image.id), ['card', 'detail', 'zoom'])
  })

  async function cardUrl(imageId: number) {
    const card = await ProductImageVariant.query()
      .where('productImageId', imageId)
      .where('name', 'card')
      .firstOrFail()
    return card.url
  }

  test('image de carte : variante card de la première image (#334)', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A, URL_B)]))
    const [first] = await gallery()

    const product = await Product.findByOrFail('externalId', 'EXT-1')
    assert.equal(product.imageUrl, first.secureUrl)
    assert.equal(product.cardImageUrl, await cardUrl(first.id))
  })

  test('galerie inchangée : image de carte recalée sur la variante existante', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))
    await Product.query().where('externalId', 'EXT-1').update({ cardImageUrl: null })

    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))

    const [first] = await gallery()
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    assert.equal(product.cardImageUrl, await cardUrl(first.id))
  })

  test('galerie remplacée : image de carte de la nouvelle image principale', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A)]))
    await runImport(new InMemorySupplierConnector([withImages(URL_B, URL_A)]))

    const [first] = await gallery()
    assert.equal(first.sourceUrl, URL_B)
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    assert.equal(product.cardImageUrl, await cardUrl(first.id))
  })

  test('téléchargement en échec : galerie existante intacte', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([withImages(URL_A, URL_B)]))
    const before = await gallery()

    // URL_C injoignable (503) : la galerie n'est ni amputée ni remplacée.
    const summary = await runImport(
      new InMemorySupplierConnector([withImages(URL_A, URL_B, URL_C)])
    )
    assert.include(summary, { updated: 1, failed: 0 })
    const after = await gallery()
    assert.deepEqual(
      after.map((image) => [image.id, image.storageObjectId]),
      before.map((image) => [image.id, image.storageObjectId])
    )
  })
})

/** Flux Midocean de la fixture, modifiables test par test (prix fictifs). */
function midoceanFeeds(): Record<string, unknown> {
  return supplierFixture('midocean', 'feeds') as Record<string, unknown>
}

/** Import Midocean réel (connecteur + mappeur) sur des flux servis par un faux client HTTP. */
async function importMidocean(
  feeds: Record<string, unknown>,
  overrides: Partial<SupplierImportOptions> = {}
) {
  const importer = await app.container.make(SupplierCatalogueImporter)
  const connector = new MidoceanConnector(new FakeSupplierHttpClient(feeds))
  return importer.import(connector, { ...OPTIONS, skipImages: true, ...overrides })
}

/** Fins de validité écrites (`AAAA-MM-JJ`) : fiche et déclinaisons par SKU. */
async function midoceanValidity(externalId: string) {
  const product = await Product.findByOrFail('externalId', externalId)
  const variants = await ProductVariant.query().where('productId', product.id).orderBy('id')
  return {
    product: product.priceValidUntil?.toISODate() ?? null,
    marking: product.markingPriceValidUntil?.toISODate() ?? null,
    variants: Object.fromEntries(
      variants.map((variant) => [variant.sku, variant.priceValidUntil?.toISODate() ?? null])
    ),
  }
}

test.group('Import de catalogue fournisseur — validité des prix (Midocean)', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeStorage(group)
  group.each.setup(() => withSupplierCredentials({ midoceanApiKey: 'fake-midocean-key' }))

  test('fin de validité écrite par SKU, la plus proche sur la fiche, prix expiré compté', async ({
    assert,
  }) => {
    const warnings: unknown[] = []
    const warn = logger.warn
    logger.warn = ((payload: unknown) => warnings.push(payload)) as typeof logger.warn
    let summary: Awaited<ReturnType<typeof importMidocean>>
    try {
      summary = await importMidocean(midoceanFeeds())
    } finally {
      logger.warn = warn
    }

    assert.include(summary, { fetched: 4, failed: 0, expiredPrices: 1 })
    assert.deepInclude(warnings, {
      supplier: 'midocean',
      externalId: 'FX1001',
      skus: ['FX1001-WH-S'],
    })
    // Prix expiré importé quand même ; la fiche prend la date la plus proche.
    assert.deepEqual(await midoceanValidity('FX1001'), {
      product: '2026-06-30',
      // Grille de marquage de la fixture « 9999-12-31 » : sans échéance.
      marking: null,
      variants: {
        'FX1001-WH-S': '2026-06-30',
        'FX1001-WH-M': '2098-01-31',
        'FX1001-FM-M': '2098-03-31',
      },
    })
    // Le prix expiré (2,10 fictif, grille de la fiche) est bien importé.
    const shirt = await Product.findByOrFail('externalId', 'FX1001')
    assert.equal(Number(shirt.priceMin), 2.1)
    // Absente puis « 9999-12-31 » : sans échéance ; SKU absent de pricelist : null.
    const bottle = await midoceanValidity('FX2002')
    assert.deepEqual(bottle.variants, { 'FX2002-03': null, 'FX2002-99': null })
    assert.isNull(bottle.product)
    assert.deepEqual(await midoceanValidity('FX3003'), {
      product: null,
      marking: null,
      variants: { 'FX3003-06': null },
    })
  })

  test('ré-import : date écrasée par celle du flux, remise à null hors de pricelist', async ({
    assert,
  }) => {
    await importMidocean(midoceanFeeds())

    const feeds = midoceanFeeds()
    const pricelist = feeds['/pricelist/2.0'] as { price: Array<Record<string, unknown>> }
    const printPrices = feeds['/printpricelist/2.0'] as Record<string, unknown>
    pricelist.price = pricelist.price
      .filter((row) => row.sku !== 'FX1001-FM-M')
      .map((row) => (row.sku === 'FX1001-WH-S' ? { ...row, valid_until: '2098-02-28' } : row))
    printPrices.pricelist_valid_until = '2098-06-30'
    const summary = await importMidocean(feeds)

    assert.include(summary, { updated: 4, failed: 0, expiredPrices: 0 })
    assert.deepEqual(await midoceanValidity('FX1001'), {
      // Recalculée : la plus proche des déclinaisons restantes.
      product: '2098-01-31',
      marking: '2098-06-30',
      variants: { 'FX1001-WH-S': '2098-02-28', 'FX1001-WH-M': '2098-01-31', 'FX1001-FM-M': null },
    })
  })

  test('état de chaque flux enregistré, une ligne par flux mise à jour au ré-import', async ({
    assert,
  }) => {
    await importMidocean(midoceanFeeds())
    await importMidocean(midoceanFeeds())

    const supplier = await Supplier.findByOrFail('slug', 'midocean')
    const snapshots = await SupplierFeedSnapshot.query()
      .where('supplierId', supplier.id)
      .orderBy('feed')
    assert.deepEqual(
      snapshots.map((snapshot) => [snapshot.feed, snapshot.recordCount]),
      [
        ['pricelist/2.0', 6],
        ['printdata/1.0', 3],
        ['printpricelist/2.0', 5],
        ['products/2.0', 4],
        ['stock/2.0', 7],
      ]
    )
    const printPrices = snapshots.find((snapshot) => snapshot.feed === 'printpricelist/2.0')!
    assert.equal(printPrices.validFrom?.toISODate(), '2026-12-11')
    assert.isNull(printPrices.validUntil)
    assert.equal(printPrices.currency, 'EUR')
    const feed = midoceanFeeds()['/printpricelist/2.0'] as Record<string, unknown>
    // Grille complète conservée telle quelle (manutentions décrites, next_price…).
    assert.deepEqual(printPrices.payload, {
      print_manipulations: feed.print_manipulations,
      print_techniques: feed.print_techniques,
    })
    const pricelist = snapshots.find((snapshot) => snapshot.feed === 'pricelist/2.0')!
    assert.equal(pricelist.sourceDate?.toISODate(), '2026-12-11')
    assert.equal(pricelist.validUntil?.toISODate(), '2026-06-30')
    assert.isNull(pricelist.payload)
  })

  test('dry-run : prix expirés comptés, rien d’écrit (ni fiche ni état de flux)', async ({
    assert,
  }) => {
    const summary = await importMidocean(midoceanFeeds(), { dryRun: true })

    assert.equal(summary.expiredPrices, 1)
    assert.isNull(await Product.findBy('externalId', 'FX1001'))
    assert.lengthOf(await SupplierFeedSnapshot.all(), 0)
  })

  test('flux pauvre : validités à null, état de flux remonté par le connecteur écrit', async ({
    assert,
  }) => {
    const connector = new InMemorySupplierConnector([
      normalizedProduct({
        markingPriceValidUntil: '2098-06-30',
        variants: [normalizedVariant({ priceValidUntil: '2098-01-31' })],
      }),
    ])
    connector.snapshots = [
      {
        feed: 'catalogue',
        sourceDate: '2026-12-11',
        validFrom: null,
        validUntil: null,
        currency: 'EUR',
        recordCount: 1,
        payload: { note: 'fixture' },
      },
    ]
    await runImport(connector, { ...OPTIONS, skipImages: true })
    const first = await importedSheet()
    assert.equal(first.product.priceValidUntil?.toISODate(), '2098-01-31')
    assert.equal(first.product.markingPriceValidUntil?.toISODate(), '2098-06-30')
    const [snapshot] = await SupplierFeedSnapshot.all()
    assert.include(snapshot.serialize(), { feed: 'catalogue', currency: 'EUR', recordCount: 1 })
    assert.deepEqual(snapshot.payload, { note: 'fixture' })

    // Le flux ne les donne plus : dates effacées.
    connector.products = [normalizedProduct()]
    await runImport(connector, { ...OPTIONS, skipImages: true })
    const second = await importedSheet()
    assert.isNull(second.product.priceValidUntil)
    assert.isNull(second.product.markingPriceValidUntil)
    assert.isNull(second.variants[0].priceValidUntil)
  })
})

/** Catalogue de la fixture Midocean, normalisé avec ses extras comme par le connecteur. */
function midoceanCatalogue(): NormalizedProduct[] {
  const feeds = supplierFixture('midocean', 'feeds') as Record<string, unknown>
  const index = buildMidoceanIndex({
    locale: 'fr',
    today: '2026-12-11',
    prices: feeds['/pricelist/2.0'],
    stock: feeds['/stock/2.0'],
    printData: feeds['/printdata/1.0'],
    printPrices: feeds['/printpricelist/2.0'],
  })
  const products = feeds['/products/2.0'] as MidoceanProduct[]
  return products.map((product) => midoceanProductWithExtras(product, index))
}

/** Extras stockés d'une fiche importée, par code fournisseur. */
async function storedExtras(externalId: string) {
  const product = await Product.query().where('externalId', externalId).firstOrFail()
  return ProductFeedExtra.query().where('productId', product.id).firstOrFail()
}

const NO_IMAGES: SupplierImportOptions = { ...OPTIONS, skipImages: true }

test.group('Import de catalogue fournisseur — extras de flux (Midocean)', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeStorage(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  test('extras écrits pour chaque fiche, avec fournisseur et contenu du connecteur', async ({
    assert,
  }) => {
    const catalogue = midoceanCatalogue()
    await runImport(new InMemorySupplierConnector(catalogue), NO_IMAGES)

    const stored = await storedExtras('FX1001')
    const product = await Product.findByOrFail('externalId', 'FX1001')
    assert.equal(stored.supplierId, product.supplierId)
    assert.deepEqual(
      { product: stored.product, variants: stored.variants, positions: stored.positions },
      catalogue.find((item) => item.externalId === 'FX1001')!.feedExtras
    )
    assert.lengthOf(await ProductFeedExtra.query().select('id'), catalogue.length)
  })

  test('second import identique : aucune réécriture, updated_at inchangé', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector(midoceanCatalogue()), NO_IMAGES)
    const past = DateTime.fromISO('2026-01-01T00:00:00Z')
    await ProductFeedExtra.query().update({ updatedAt: past })

    await runImport(new InMemorySupplierConnector(midoceanCatalogue()), NO_IMAGES)

    const rows = await ProductFeedExtra.query().select('updatedAt')
    assert.isTrue(rows.every((row) => row.updatedAt?.toMillis() === past.toMillis()))
  })

  test('une clé du flux change : extras de la fiche réécrits', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector(midoceanCatalogue()), NO_IMAGES)
    const past = DateTime.fromISO('2026-01-01T00:00:00Z')
    await ProductFeedExtra.query().update({ updatedAt: past })
    const before = await storedExtras('FX1001')
    const catalogue = midoceanCatalogue()
    const changed = catalogue.find((item) => item.externalId === 'FX1001')!
    changed.feedExtras!.product.themes = 'Été'

    await runImport(new InMemorySupplierConnector(catalogue), NO_IMAGES)

    const after = await storedExtras('FX1001')
    assert.equal(after.product.themes, 'Été')
    assert.notEqual(after.contentHash, before.contentHash)
    assert.isAbove(after.updatedAt!.toMillis(), past.toMillis())
    const untouched = await storedExtras('FX2002')
    assert.equal(untouched.updatedAt?.toMillis(), past.toMillis())
  })

  test('aucun prix dans les extras stockés', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector(midoceanCatalogue()), NO_IMAGES)

    const rows = await ProductFeedExtra.query().select('product', 'variants', 'positions')
    const json = JSON.stringify(rows.map((row) => [row.product, row.variants, row.positions]))
    assert.notMatch(
      json,
      /"(price|scale|scales|setup|setup_repeat|var_costs|valid_until|currency)"/
    )
    assert.notInclude(json, '2,10')
  })

  test('rien des extras dans le document Meilisearch', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector(midoceanCatalogue()), NO_IMAGES)
    const product = await Product.findByOrFail('externalId', 'FX1001')
    // Sans image ni prix public, la fiche n'est pas publiée : forcée visible
    // (mise à jour de masse, sans hook) pour obtenir son document.
    await Product.query().where('id', product.id).update({ isPubliclyVisible: true })
    handle.engine.upserted = []
    const indexer = await app.container.make(ProductIndexService)

    await indexer.sync([product.id])

    const document = JSON.stringify(handle.engine.upserted.flat())
    assert.include(document, 'FIXTEE')
    assert.notInclude(document, 'FIXTEX_TSH')
    assert.notInclude(document, 'feedExtras')
    assert.notInclude(document, 'master_id')
  })

  test('connecteur sans extras : table non touchée', async ({ assert }) => {
    await runImport(new InMemorySupplierConnector([MARKED]), NO_IMAGES)

    assert.lengthOf(await ProductFeedExtra.query().select('id'), 0)
  })
})

test.group('Import de catalogue fournisseur — documents PDF (lot 4b)', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeStorage(group)
  useFakeGhostscript(group)
  const downloads = useFakeImageDownloads(group)

  const FSC_URL = 'https://docs.fixture.example/fsc.pdf'
  const withDocuments = (...urls: string[]) =>
    normalizedProduct({
      documents: urls.map((url) => ({ url, type: 'certificate', name: 'Certificat FSC' })),
    })

  async function feedDocuments() {
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    return ProductDocument.query().where('productId', product.id).whereNotNull('sourceUrl')
  }

  group.each.setup(() => {
    downloads.http.files[FSC_URL] = { content: pdfBuffer(2_000), mimeType: 'application/pdf' }
  })

  test('PDF copié et rattaché, réutilisé au réimport, retiré quand le flux ne l’annonce plus', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([withDocuments(FSC_URL)]))
    const [document] = await feedDocuments()
    assert.include(document.serialize(), {
      sourceUrl: FSC_URL,
      type: 'certificate',
      originalName: 'Certificat FSC',
    })
    assert.isNotNull(document.storageObjectId)

    await runImport(new InMemorySupplierConnector([withDocuments(FSC_URL)]))
    assert.deepEqual(
      downloads.http.downloads.filter((url) => url === FSC_URL),
      [FSC_URL]
    )
    const reimported = await feedDocuments()
    assert.deepEqual(
      reimported.map((row) => row.id),
      [document.id]
    )

    await runImport(new InMemorySupplierConnector([withDocuments()]))
    assert.lengthOf(await feedDocuments(), 0)
  })

  test('--skip-documents et dry-run : aucun PDF téléchargé ni rattaché', async ({ assert }) => {
    const connector = new InMemorySupplierConnector([withDocuments(FSC_URL)])
    await runImport(connector, { ...OPTIONS, dryRun: true })
    await runImport(connector, { ...OPTIONS, skipDocuments: true })

    assert.notInclude(downloads.http.downloads, FSC_URL)
    assert.lengthOf(await feedDocuments(), 0)
  })
})

test.group('Import de catalogue fournisseur — zones de marquage (lot 4c)', (group) => {
  useDatabase(group, { seed: 'full' })
  const storage = useFakeStorage(group)
  useFakeGhostscript(group)
  const AREA_URL = 'https://images.fixture.example/zone-face-area.jpg'
  const TEMPLATE_URL = 'https://docs.fixture.example/gabarit-face.pdf'
  const downloads = useFakeImageDownloads(group, [DEFAULT_IMAGE_URL, AREA_URL])

  const withZone = (zone: Partial<NormalizedMarkingPosition> = {}) =>
    normalizedProduct({
      markingPositions: [
        {
          ...blankMarkingPositionExtras(),
          name: 'Face',
          maxWidthMm: 60,
          maxHeightMm: 30,
          imageWithAreaUrl: AREA_URL,
          templateUrl: TEMPLATE_URL,
          techniques: [],
          ...zone,
        },
      ],
    })

  async function zoneOf() {
    const product = await Product.findByOrFail('externalId', 'EXT-1')
    const [position] = await ProductMarkingPosition.query().where('productId', product.id)
    const templates = await ProductDocument.query()
      .where('productId', product.id)
      .where('type', 'marking_template')
    return { position, templates }
  }

  group.each.setup(() => {
    downloads.http.files[TEMPLATE_URL] = { content: pdfBuffer(2_000), mimeType: 'application/pdf' }
  })

  test('photo copiée et gabarit rattaché, réutilisés sans retéléchargement au réimport', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([withZone()]))
    const first = await zoneOf()
    assert.lengthOf(first.templates, 1)
    assert.include(first.templates[0].serialize(), {
      sourceUrl: TEMPLATE_URL,
      originalName: 'gabarit-face.pdf',
    })
    assert.equal(first.position.templateDocumentId, first.templates[0].id)
    assert.equal(first.position.imageSourceUrl, AREA_URL)
    assert.isNotNull(first.position.imageStorageObjectId)

    await runImport(new InMemorySupplierConnector([withZone()]))

    const second = await zoneOf()
    assert.deepEqual(
      downloads.http.downloads.filter((url) => url === AREA_URL || url === TEMPLATE_URL),
      [AREA_URL, TEMPLATE_URL]
    )
    assert.equal(second.position.templateDocumentId, first.templates[0].id)
    assert.equal(second.position.imageStorageObjectId, first.position.imageStorageObjectId)
  })

  test('--skip-images / --skip-documents gardent photo et gabarit ; flux qui les retire les libère', async ({
    assert,
  }) => {
    await runImport(new InMemorySupplierConnector([withZone()]))
    const { position: imported } = await zoneOf()
    const photo = await StorageObject.findOrFail(imported.imageStorageObjectId)

    await runImport(new InMemorySupplierConnector([withZone()]), {
      ...OPTIONS,
      skipImages: true,
      skipDocuments: true,
    })
    const skipped = await zoneOf()
    assert.equal(skipped.position.imageStorageObjectId, imported.imageStorageObjectId)
    assert.equal(skipped.position.templateDocumentId, imported.templateDocumentId)

    await runImport(
      new InMemorySupplierConnector([withZone({ imageWithAreaUrl: null, templateUrl: null })])
    )
    const emptied = await zoneOf()
    assert.include(emptied.position.serialize(), {
      imageStorageObjectId: null,
      imageSourceUrl: null,
      templateDocumentId: null,
    })
    assert.lengthOf(emptied.templates, 0)
    // Photo que plus rien ne référence : purgée de Cellar après le commit.
    assert.isFalse(storage.driver.objects.has(photo.key))
  })
})
