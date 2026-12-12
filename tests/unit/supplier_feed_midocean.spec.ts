import { test } from '@japa/runner'
import {
  buildMidoceanIndex,
  indexMidoceanManipulations,
  indexMidoceanPrices,
  indexMidoceanPrintData,
  indexMidoceanPrintPrices,
  indexMidoceanStock,
  indexMidoceanTechniqueLabels,
  midoceanArea,
  midoceanCurrency,
  midoceanMarkingPriceValidUntil,
  midoceanPriceEntry,
  midoceanPriceTiers,
  midoceanPrintPriceRange,
  midoceanScaleTiers,
  midoceanStockEntry,
  midoceanTechniqueLabel,
  midoceanTechniquePricing,
} from '#services/supplier_feed/midocean_feed_index'
import {
  midoceanCartonMm,
  midoceanCategory,
  midoceanCertificationLabels,
  midoceanDocumentKind,
  midoceanDocuments,
  midoceanGallery,
  midoceanHsCode,
  midoceanIdentity,
  midoceanImageRank,
  midoceanImages,
  midoceanLifecycleStatus,
  midoceanMarkingPosition,
  midoceanMarkingPositions,
  midoceanMarkingTechnique,
  midoceanMarkingTiers,
  midoceanName,
  midoceanPackaging,
  midoceanPantone,
  midoceanPositionImages,
  midoceanPriceRange,
  midoceanPrintAreaCm2,
  midoceanReleasedAt,
  midoceanSpecs,
  midoceanVariant,
  normalizeMidoceanProduct,
} from '#services/supplier_feed/midocean_feed_mapper'
import { normalizedVariant, supplierFixture } from '#tests/utils/supplier_feed'
import type {
  MidoceanCatalogueIndex,
  MidoceanMarkingContext,
  MidoceanPrintDataFeed,
  MidoceanPrintPriceRange,
  MidoceanProduct,
  MidoceanTechniqueDescription,
} from '#shared/types/supplier_feed_midocean'

const TODAY = '2026-12-11'

const FEEDS = supplierFixture('midocean', 'feeds') as Record<string, unknown>
const PRODUCTS = FEEDS['/products/2.0'] as MidoceanProduct[]
const PRINT_DATA = FEEDS['/printdata/1.0'] as MidoceanPrintDataFeed

/** Index des flux de la fixture, en français. */
const fixtureIndex = (): MidoceanCatalogueIndex =>
  buildMidoceanIndex({
    locale: 'fr',
    today: TODAY,
    prices: FEEDS['/pricelist/2.0'],
    stock: FEEDS['/stock/2.0'],
    printData: PRINT_DATA,
    printPrices: FEEDS['/printpricelist/2.0'],
  })

/** Index sans aucun flux annexe (tous indisponibles). */
const emptyIndex = (): MidoceanCatalogueIndex =>
  buildMidoceanIndex({
    locale: 'fr',
    today: TODAY,
    prices: null,
    stock: null,
    printData: null,
    printPrices: null,
  })

const productOf = (masterCode: string): MidoceanProduct =>
  PRODUCTS.find((product) => product.master_code === masterCode) as MidoceanProduct

const context = (
  index: MidoceanCatalogueIndex,
  overrides: Partial<MidoceanMarkingContext> = {}
): MidoceanMarkingContext => ({ index, areaCm2: null, manipulationPrice: 0, ...overrides })

test.group('Midocean — index des flux annexes', () => {
  test('midoceanScaleTiers : triés, milliers à points, lignes vides écartées', ({ assert }) => {
    const tiers = midoceanScaleTiers([
      { minimum_quantity: '1.000', price: '0,455' },
      { minimum_quantity: '100', price: '0,80' },
      { minimum_quantity: '1', price: '1,20' },
      { minimum_quantity: '', price: '' },
      { minimum_quantity: '250', price: '0' },
      { minimum_quantity: '0', price: '2,00' },
    ])
    assert.deepEqual(tiers, [
      { minQuantity: 1, unitPrice: 1.2 },
      { minQuantity: 100, unitPrice: 0.8 },
      { minQuantity: 1000, unitPrice: 0.455 },
    ])
    assert.deepEqual(midoceanScaleTiers(undefined), [])
  })

  test('midoceanPriceTiers : paliers de scale, sinon palier unique dès 1 pièce', ({ assert }) => {
    assert.deepEqual(midoceanPriceTiers({ sku: 'A', price: '2,10' }), [
      { minQuantity: 1, unitPrice: 2.1 },
    ])
    assert.deepEqual(
      midoceanPriceTiers({
        sku: 'A',
        price: '3,90',
        scale: [
          { minimum_quantity: '500', price: '3,40' },
          { minimum_quantity: '1', price: '3,90' },
        ],
      }),
      [
        { minQuantity: 1, unitPrice: 3.9 },
        { minQuantity: 500, unitPrice: 3.4 },
      ]
    )
    // `scale` inexploitable : repli sur le prix unitaire.
    assert.deepEqual(
      midoceanPriceTiers({ sku: 'A', price: '5', scale: [{ minimum_quantity: '', price: '' }] }),
      [{ minQuantity: 1, unitPrice: 5 }]
    )
    assert.deepEqual(midoceanPriceTiers({ sku: 'A', price: '0,00' }), [])
    assert.deepEqual(midoceanPriceTiers({ sku: 'A' }), [])
  })

  test('midoceanPriceEntry : paliers et fin de validité, null sans prix', ({ assert }) => {
    assert.deepEqual(midoceanPriceEntry({ sku: 'A', price: '1,20', valid_until: '2027-01-31' }), {
      tiers: [{ minQuantity: 1, unitPrice: 1.2 }],
      validUntil: '2027-01-31',
    })
    // Sans échéance, absente ou illisible : null.
    const validUntil = (value?: string | null) =>
      midoceanPriceEntry({ sku: 'A', price: '1', valid_until: value })?.validUntil
    assert.isNull(validUntil('9999-12-31'))
    assert.isNull(validUntil(undefined))
    assert.isNull(validUntil(null))
    assert.isNull(validUntil('31-01-2027'))
    // Une date sans prix exploitable n'ouvre pas d'entrée.
    assert.isNull(midoceanPriceEntry({ sku: 'A', price: '', valid_until: '2027-01-31' }))
  })

  test('indexMidoceanPrices : paliers et validité par SKU, SKU sans prix absent', ({ assert }) => {
    const prices = indexMidoceanPrices(FEEDS['/pricelist/2.0'])
    assert.deepEqual(prices.get('FX1001-WH-S'), {
      tiers: [{ minQuantity: 1, unitPrice: 2.1 }],
      validUntil: '2026-06-30',
    })
    assert.deepEqual(prices.get('FX4004-14-16G'), {
      tiers: [
        { minQuantity: 1, unitPrice: 3.9 },
        { minQuantity: 100, unitPrice: 3.7 },
        { minQuantity: 500, unitPrice: 3.4 },
        { minQuantity: 2000, unitPrice: 3.1 },
      ],
      validUntil: '2098-01-31',
    })
    // Validité absente ou « sans échéance » : null, le prix reste indexé.
    assert.isNull(prices.get('FX2002-03')?.validUntil)
    assert.isNull(prices.get('FX2002-99')?.validUntil)
    assert.isFalse(prices.has('FX3003-06'))
    assert.equal(indexMidoceanPrices({ price: [{ sku: 'X', price: '' }] }).size, 0)
    assert.equal(indexMidoceanPrices(null).size, 0)
  })

  test('midoceanMarkingPriceValidUntil : fin de validité de printpricelist', ({ assert }) => {
    assert.equal(
      midoceanMarkingPriceValidUntil({ pricelist_valid_until: '2027-06-30' }),
      '2027-06-30'
    )
    // Fixture : « 9999-12-31 », sans échéance.
    assert.isNull(midoceanMarkingPriceValidUntil(FEEDS['/printpricelist/2.0']))
    assert.isNull(midoceanMarkingPriceValidUntil({}))
    assert.isNull(midoceanMarkingPriceValidUntil(null))
  })

  test('midoceanCurrency : devise du flux en majuscules, EUR par défaut', ({ assert }) => {
    assert.equal(midoceanCurrency({ currency: 'gbp' }), 'GBP')
    assert.equal(midoceanCurrency({}), 'EUR')
    assert.equal(midoceanCurrency(null), 'EUR')
  })

  test('midoceanStockEntry : première arrivée à venir, sinon la première annoncée', ({
    assert,
  }) => {
    // Première arrivée passée : la suivante est le prochain réassort.
    assert.deepEqual(
      midoceanStockEntry(
        {
          sku: 'A',
          qty: 0,
          first_arrival_date: '2020-01-15',
          first_arrival_qty: 300,
          next_arrival_date: '2099-02-01',
          next_arrival_qty: 5000,
        },
        TODAY
      ),
      { quantity: 0, nextArrivalDate: '2099-02-01', nextArrivalQty: 5000 }
    )
    // Deux arrivées à venir : la plus proche (`first_arrival_*`).
    assert.deepEqual(
      midoceanStockEntry(
        {
          sku: 'A',
          qty: 40,
          first_arrival_date: '2099-01-10',
          first_arrival_qty: 800,
          next_arrival_date: '2099-03-01',
          next_arrival_qty: 2500,
        },
        TODAY
      ),
      { quantity: 40, nextArrivalDate: '2099-01-10', nextArrivalQty: 800 }
    )
    // Arrivée du jour : encore à venir.
    assert.equal(
      midoceanStockEntry({ sku: 'A', qty: 1, first_arrival_date: TODAY }, TODAY).nextArrivalDate,
      TODAY
    )
    // Toutes passées : la première reste renseignée (l'import l'écarte à l'écriture).
    assert.deepEqual(
      midoceanStockEntry(
        { sku: 'A', qty: 3, first_arrival_date: '2020-01-15', first_arrival_qty: 300 },
        TODAY
      ),
      { quantity: 3, nextArrivalDate: '2020-01-15', nextArrivalQty: 300 }
    )
  })

  test('midoceanStockEntry : quantité arrondie et bornée à 0, inconnue sans qty', ({ assert }) => {
    assert.deepEqual(midoceanStockEntry({ sku: 'A', qty: 1200 }, TODAY), {
      quantity: 1200,
      nextArrivalDate: null,
      nextArrivalQty: null,
    })
    assert.equal(midoceanStockEntry({ sku: 'A', qty: -4 }, TODAY).quantity, 0)
    assert.equal(midoceanStockEntry({ sku: 'A', qty: 12.4 }, TODAY).quantity, 12)
    assert.isNull(midoceanStockEntry({ sku: 'A' }, TODAY).quantity)
    // Date illisible : pas de réassort.
    assert.isNull(
      midoceanStockEntry({ sku: 'A', qty: 1, first_arrival_date: 'bientôt' }, TODAY).nextArrivalDate
    )
  })

  test('indexMidoceanStock : une entrée par SKU', ({ assert }) => {
    const stock = indexMidoceanStock(FEEDS['/stock/2.0'], TODAY)
    assert.equal(stock.size, 7)
    assert.deepEqual(stock.get('FX1001-WH-M'), {
      quantity: 0,
      nextArrivalDate: '2099-02-01',
      nextArrivalQty: 5000,
    })
    assert.deepEqual(stock.get('FX2002-99'), {
      quantity: 0,
      nextArrivalDate: '2099-04-01',
      nextArrivalQty: 600,
    })
    assert.equal(indexMidoceanStock(null, TODAY).size, 0)
  })

  test('midoceanTechniqueLabel : langue du flux, anglais à défaut', ({ assert }) => {
    const description: MidoceanTechniqueDescription = {
      id: 'ST1',
      name: [{ en: 'Screen printing' }, { fr: 'Sérigraphie' }],
    }
    assert.equal(midoceanTechniqueLabel(description, 'fr'), 'Sérigraphie')
    assert.equal(midoceanTechniqueLabel(description, 'de'), 'Screen printing')
    assert.equal(
      midoceanTechniqueLabel({ id: 'RS1', name: [{ en: 'Round screen' }, { fr: null }] }, 'fr'),
      'Round screen'
    )
    assert.isNull(midoceanTechniqueLabel({ id: 'X', name: [{ de: 'Druck' }] }, 'fr'))
    assert.isNull(midoceanTechniqueLabel({ id: 'X' }, 'fr'))
  })

  test('indexMidoceanTechniqueLabels : libellé par identifiant de technique', ({ assert }) => {
    const labels = indexMidoceanTechniqueLabels(PRINT_DATA, 'fr')
    assert.deepEqual(
      [...labels],
      [
        ['ST1', 'Sérigraphie'],
        ['TD1', 'Transfert numérique'],
        ['P2', 'Tampographie'],
        ['L2', 'Gravure laser'],
        ['RS1', 'Round screen'],
      ]
    )
    assert.equal(indexMidoceanTechniqueLabels(PRINT_DATA, 'en').get('L2'), 'Laser engraving')
    assert.equal(indexMidoceanTechniqueLabels(null, 'fr').size, 0)
  })

  test('indexMidoceanPrintData : marquage par master_code', ({ assert }) => {
    const printData = indexMidoceanPrintData(PRINT_DATA)
    assert.deepEqual([...printData.keys()], ['FX1001', 'FX2002', 'FX4004'])
    assert.equal(printData.get('FX2002')?.print_manipulation, 'B')
    assert.equal(indexMidoceanPrintData({ products: [{ master_code: '' }] }).size, 0)
  })

  test('midoceanArea : points de milliers, virgule décimale, 0 si illisible', ({ assert }) => {
    assert.equal(midoceanArea('999.999'), 999999)
    assert.equal(midoceanArea('150'), 150)
    assert.equal(midoceanArea('12,5'), 12.5)
    assert.equal(midoceanArea(20), 20)
    assert.equal(midoceanArea(''), 0)
    assert.equal(midoceanArea(undefined), 0)
  })

  test('midoceanPrintPriceRange : bornes et paliers, null sans palier exploitable', ({
    assert,
  }) => {
    assert.deepEqual(
      midoceanPrintPriceRange({
        area_from: '150',
        area_to: '999.999',
        scales: [{ minimum_quantity: '1', price: '3,00', next_price: '' }],
      }),
      { areaFrom: 150, areaTo: 999999, tiers: [{ minQuantity: 1, unitPrice: 3 }] }
    )
    assert.isNull(
      midoceanPrintPriceRange({
        area_from: '0',
        area_to: '0',
        scales: [{ minimum_quantity: '', price: '' }],
      })
    )
    assert.isNull(midoceanPrintPriceRange({ area_from: '0', area_to: '0' }))
  })

  test('midoceanTechniquePricing : frais fixes et tranches par surface croissante', ({
    assert,
  }) => {
    const prices = indexMidoceanPrintPrices(FEEDS['/printpricelist/2.0'])
    const transfer = prices.get('TD1')
    assert.equal(transfer?.setupCharge, 20)
    assert.deepEqual(
      transfer?.ranges.map((range) => [range.areaFrom, range.areaTo]),
      [
        [0, 50],
        [50, 150],
        [150, 999999],
      ]
    )
    // Seul le prix d'une couleur est lu : `next_price` et `setup_repeat` sont ignorés.
    assert.deepEqual(prices.get('ST1'), {
      setupCharge: 30,
      ranges: [
        {
          areaFrom: 0,
          areaTo: 0,
          tiers: [
            { minQuantity: 1, unitPrice: 1.2 },
            { minQuantity: 100, unitPrice: 0.8 },
            { minQuantity: 1000, unitPrice: 0.455 },
          ],
        },
      ],
    })
    // Frais fixes vides et grille vide : technique connue, sans prix.
    assert.deepEqual(prices.get('RS1'), { setupCharge: null, ranges: [] })
    assert.deepEqual(midoceanTechniquePricing({ id: 'X', setup: '0,00' }), {
      setupCharge: 0,
      ranges: [],
    })
    assert.isNull(midoceanTechniquePricing({ id: 'X', setup: '-1' }).setupCharge)
  })

  test('indexMidoceanPrintPrices : une entrée par technique', ({ assert }) => {
    const prices = indexMidoceanPrintPrices(FEEDS['/printpricelist/2.0'])
    assert.deepEqual([...prices.keys()], ['ST1', 'TD1', 'P2', 'L2', 'RS1'])
    assert.equal(indexMidoceanPrintPrices(null).size, 0)
  })

  test('indexMidoceanManipulations : prix par code, prix illisible écarté', ({ assert }) => {
    const manipulations = indexMidoceanManipulations(FEEDS['/printpricelist/2.0'])
    assert.deepEqual(
      [...manipulations],
      [
        ['B', 0.12],
        ['Z', 0],
      ]
    )
    assert.equal(
      indexMidoceanManipulations({ print_manipulations: [{ code: 'A', price: '' }] }).size,
      0
    )
  })

  test('buildMidoceanIndex : flux indisponibles → index vides, EUR', ({ assert }) => {
    const index = emptyIndex()
    assert.equal(index.currency, 'EUR')
    assert.isNull(index.markingPriceValidUntil)
    assert.deepEqual(
      [
        index.prices.size,
        index.stock.size,
        index.stockRows.size,
        index.printData.size,
        index.techniqueLabels.size,
        index.techniquePrices.size,
        index.manipulationPrices.size,
      ],
      [0, 0, 0, 0, 0, 0, 0]
    )
    const full = fixtureIndex()
    assert.deepEqual(
      [
        full.prices.size,
        full.stock.size,
        full.stockRows.size,
        full.printData.size,
        full.techniquePrices.size,
      ],
      [6, 7, 7, 3, 5]
    )
  })
})

test.group('Midocean — images et documents', () => {
  test('midoceanImageRank : face d’abord, sous-type inconnu en dernier', ({ assert }) => {
    assert.equal(midoceanImageRank('item_picture_front'), 0)
    assert.equal(midoceanImageRank('item_ambiant_picture'), 1)
    assert.isAbove(midoceanImageRank('item_picture_box'), midoceanImageRank('item_picture_7'))
    assert.isAbove(midoceanImageRank('inconnu'), midoceanImageRank('item_picture_box'))
    assert.equal(midoceanImageRank(null), midoceanImageRank('inconnu'))
  })

  test('midoceanImages : haute résolution, ordre stable, rôles', ({ assert }) => {
    const [black, mixed] = productOf('FX2002').variants ?? []
    assert.deepEqual(midoceanImages(black.digital_assets), [
      { url: 'https://cdn.fixture.example/image/original/fx2002-03.jpg', role: 'view' },
      {
        url: 'https://cdn.fixture.example/image/original/fx2002-03-ambiant.jpg',
        role: 'lifestyle',
      },
      { url: 'https://cdn.fixture.example/image/original/fx2002-03-print.jpg', role: 'marked' },
      { url: 'https://cdn.fixture.example/image/original/fx2002-03-side.jpg', role: 'view' },
    ])
    // Sans `url_highress` : repli sur `url`.
    assert.deepEqual(midoceanImages(mixed.digital_assets), [
      { url: 'https://cdn.fixture.example/image/700X700/fx2002-99.jpg', role: 'view' },
    ])
    assert.deepEqual(midoceanImages([{ type: 'image', subtype: 'item_picture_front' }]), [])
    assert.deepEqual(midoceanImages(undefined), [])
  })

  test('midoceanGallery : première déclinaison illustrée, première image principale', ({
    assert,
  }) => {
    const gallery = midoceanGallery([
      normalizedVariant({ images: [] }),
      normalizedVariant({
        images: [
          { url: 'https://cdn.fixture.example/a.jpg', role: 'view' },
          { url: 'https://cdn.fixture.example/b.jpg', role: 'lifestyle' },
        ],
      }),
      normalizedVariant({ images: [{ url: 'https://cdn.fixture.example/c.jpg', role: 'view' }] }),
    ])
    assert.deepEqual(gallery, [
      { url: 'https://cdn.fixture.example/a.jpg', role: 'primary' },
      { url: 'https://cdn.fixture.example/b.jpg', role: 'lifestyle' },
    ])
    assert.deepEqual(midoceanGallery([normalizedVariant({ images: [] })]), [])
  })

  test('midoceanDocumentKind : nature par sous-type, null hors document', ({ assert }) => {
    const url = 'https://cdn.fixture.example/doc.pdf'
    assert.deepEqual(midoceanDocumentKind({ url, type: 'document', subtype: 'fsc_certificate' }), {
      type: 'certificate',
      name: 'Certificat FSC',
      certification: 'FSC',
    })
    assert.deepEqual(midoceanDocumentKind({ url, type: 'document', subtype: 'test_battery' }), {
      type: 'safety',
      name: 'Test batterie',
    })
    assert.deepEqual(midoceanDocumentKind({ url, type: 'document', subtype: 'inconnu' }), {
      type: 'other',
      name: null,
    })
    assert.deepEqual(midoceanDocumentKind({ url, type: 'document' }), { type: 'other', name: null })
    assert.isNull(midoceanDocumentKind({ url, type: 'image', subtype: 'fsc_certificate' }))
    assert.isNull(midoceanDocumentKind({ type: 'document', subtype: 'fsc_certificate' }))
  })

  test('midoceanDocuments : type et nom par sous-type, dédoublonnés par URL', ({ assert }) => {
    const assets = productOf('FX2002').digital_assets ?? []
    assert.deepEqual(midoceanDocuments([...assets, assets[0]]), [
      {
        url: 'https://cdn.fixture.example/document/test-reach/fx2002-reach.pdf',
        type: 'certificate',
        name: 'Test REACH',
      },
      {
        url: 'https://cdn.fixture.example/document/test-fca/fx2002-fca.pdf',
        type: 'certificate',
        name: 'Test FCA (contact alimentaire)',
      },
      {
        url: 'https://cdn.fixture.example/document/manual/fx2002-manual.pdf',
        type: 'other',
        name: 'Notice',
      },
      {
        url: 'https://cdn.fixture.example/document/misc/fx2002-misc.pdf',
        type: 'other',
        name: null,
      },
    ])
    assert.deepEqual(midoceanDocuments(undefined), [])
  })

  test('midoceanCertificationLabels : seules les certifications sans ambiguïté', ({ assert }) => {
    const document = (subtype: string) => ({
      url: `https://cdn.fixture.example/${subtype}.pdf`,
      type: 'document',
      subtype,
    })
    assert.deepEqual(
      midoceanCertificationLabels(
        [
          'fsc_certificate',
          'gots_certificate',
          'ocs_certificate',
          'grs_certificate',
          'oeko-tex_certificate',
          'test_reach',
          'test_rohs',
          'test_toys',
          'test_reach',
        ].map(document)
      ),
      ['FSC', 'GOTS', 'OCS', 'GRS', 'OEKO-TEX', 'REACH', 'RoHS', 'EN71']
    )
    // Déclaration, test alimentaire, notice : documents sans certification.
    assert.deepEqual(
      midoceanCertificationLabels(
        ['declaration_of_conformity', 'test_fca', 'manual', 'peta_certificate'].map(document)
      ),
      []
    )
  })
})

test.group('Midocean — fiche et déclinaisons', () => {
  test('midoceanPantone : référence nettoyée, SKIP écarté', ({ assert }) => {
    assert.equal(midoceanPantone(' 296C '), '296C')
    assert.isNull(midoceanPantone('SKIP'))
    assert.isNull(midoceanPantone('skip'))
    assert.isNull(midoceanPantone(null))
  })

  test('midoceanVariant : couleur, taille, stock, réassort, prix et images', ({ assert }) => {
    const [, , navy] = productOf('FX1001').variants ?? []
    assert.deepEqual(midoceanVariant(navy, fixtureIndex()), {
      sku: 'FX1001-FM-M',
      colorLabel: 'French Marine',
      colorGroupLabel: 'Bleu',
      colorCode: 'FM',
      pantone: '296C',
      sizeLabel: 'M',
      gtin: '3660000000035',
      stockQuantity: 40,
      nextArrivalDate: '2099-01-10',
      nextArrivalQty: 800,
      priceTiers: [{ minQuantity: 1, unitPrice: 2.45 }],
      priceValidUntil: '2098-03-31',
      images: [{ url: 'https://cdn.fixture.example/image/original/fx1001-fm.jpg', role: 'view' }],
    })
  })

  test('midoceanVariant : sans stock, sans prix ni couleur → inconnus', ({ assert }) => {
    const [outlet] = productOf('FX3003').variants ?? []
    assert.deepEqual(midoceanVariant(outlet, emptyIndex()), {
      sku: 'FX3003-06',
      colorLabel: null,
      colorGroupLabel: null,
      colorCode: null,
      pantone: null,
      sizeLabel: null,
      gtin: null,
      stockQuantity: null,
      nextArrivalDate: null,
      nextArrivalQty: null,
      priceTiers: [],
      priceValidUntil: null,
      images: [],
    })
  })

  test('midoceanVariant : fin de validité du prix de chaque SKU', ({ assert }) => {
    const index = fixtureIndex()
    const validity = (code: string) =>
      (productOf(code).variants ?? []).map((variant) => midoceanVariant(variant, index))
    assert.deepEqual(
      validity('FX1001').map((variant) => variant.priceValidUntil),
      ['2026-06-30', '2098-01-31', '2098-03-31']
    )
    // Absente, puis « 9999-12-31 » : toutes deux sans échéance.
    assert.deepEqual(
      validity('FX2002').map((variant) => variant.priceValidUntil),
      [null, null]
    )
  })

  test('midoceanLifecycleStatus : unanime sinon standard', ({ assert }) => {
    const status = (...statuses: (string | undefined)[]) =>
      midoceanLifecycleStatus(statuses.map((value) => ({ plc_status_description: value })))
    assert.equal(status('NEW', 'new'), 'new')
    assert.equal(status('OUTLET'), 'end_of_series')
    assert.equal(status('COLLECTION', 'COLLECTION'), 'active')
    assert.equal(status('COLLECTION', 'NEW'), 'active')
    assert.equal(status('COLLECTION', 'OUTLET'), 'active')
    assert.equal(status(undefined), 'active')
    assert.equal(status(), 'active')
  })

  test('midoceanReleasedAt : la plus ancienne date de sortie', ({ assert }) => {
    assert.equal(midoceanReleasedAt(productOf('FX1001').variants ?? []), '2020-09-15')
    assert.isNull(midoceanReleasedAt(productOf('FX3003').variants ?? []))
    assert.isNull(midoceanReleasedAt([{ release_date: 'inconnue' }]))
  })

  test('midoceanCategory : niveaux renseignés joints', ({ assert }) => {
    const [shirt] = productOf('FX1001').variants ?? []
    const [bottle] = productOf('FX2002').variants ?? []
    assert.equal(midoceanCategory(shirt), 'Vêtements et habillement > T-shirts > Manches courtes')
    assert.equal(midoceanCategory(bottle), 'Boire et manger > Bouteilles')
    assert.isNull(midoceanCategory({}))
  })

  test('midoceanName : désignation et nom de modèle, master_code à défaut', ({ assert }) => {
    assert.equal(midoceanName(productOf('FX1001')), 'T-shirt homme 150 g FIXTEE')
    assert.equal(midoceanName(productOf('FX3003')), 'Carnet A5 fin de série')
    assert.equal(midoceanName({ master_code: 'FX9', product_name: 'SOLO' }), 'SOLO')
    assert.equal(midoceanName({ master_code: 'FX9' }), 'FX9')
  })

  test('midoceanHsCode : chiffres seuls, 10 au plus', ({ assert }) => {
    assert.equal(midoceanHsCode('6109 1000'), '61091000')
    assert.equal(midoceanHsCode('1234.56.78.90.12'), '1234567890')
    assert.isNull(midoceanHsCode('n/a'))
    assert.isNull(midoceanHsCode(undefined))
  })

  test('midoceanSpecs : cm → mm, kg → g, contenance, genre nettoyé', ({ assert }) => {
    assert.deepEqual(midoceanSpecs(productOf('FX2002')), {
      lengthMm: 70,
      widthMm: 70,
      heightMm: 220,
      diameterMm: 70,
      dimensionsRaw: 'Ø7X22 CM',
      netWeightG: 245,
      capacityMl: 500,
      gender: null,
    })
    // Textile : dimensions à « 0 » inconnues, genre débarrassé de sa tabulation.
    assert.deepEqual(midoceanSpecs(productOf('FX1001')), {
      lengthMm: null,
      widthMm: null,
      heightMm: null,
      diameterMm: null,
      dimensionsRaw: null,
      netWeightG: 150,
      capacityMl: null,
      gender: 'Hommes',
    })
  })

  test('midoceanCartonMm : mètres → millimètres', ({ assert }) => {
    assert.deepEqual(midoceanCartonMm(productOf('FX2002')), {
      outerCartonLengthMm: 495,
      outerCartonWidthMm: 262,
      outerCartonHeightMm: 260,
    })
    // Sans unité annoncée : mètres.
    assert.equal(midoceanCartonMm({ carton_length: '0.6' }).outerCartonLengthMm, 600)
    assert.isNull(midoceanCartonMm({}).outerCartonLengthMm)
  })

  test('midoceanPackaging : emballage, poids brut et cartons', ({ assert }) => {
    assert.deepEqual(midoceanPackaging(productOf('FX1001')), {
      packageType: 'Sans Polybag',
      unitGrossWeightG: 160,
      innerCartonQty: 10,
      outerCartonQty: 100,
      outerCartonLengthMm: 600,
      outerCartonWidthMm: 400,
      outerCartonHeightMm: 350,
      outerCartonGrossWeightG: 16500,
      outerCartonVolumeM3: 0.084,
    })
    // Espaces doublés du flux réduits.
    assert.equal(midoceanPackaging(productOf('FX2002')).packageType, 'Retour en MO Box')
    assert.deepEqual(midoceanPackaging(productOf('FX3003')), {
      packageType: null,
      unitGrossWeightG: null,
      innerCartonQty: null,
      outerCartonQty: null,
      outerCartonLengthMm: null,
      outerCartonWidthMm: null,
      outerCartonHeightMm: null,
      outerCartonGrossWeightG: null,
      outerCartonVolumeM3: null,
    })
  })

  test('midoceanIdentity : description commerciale d’abord, HTML retiré', ({ assert }) => {
    assert.deepEqual(midoceanIdentity(productOf('FX2002')), {
      externalId: 'FX2002',
      name: 'Bouteille isotherme 500 ml FIXBOTTLE',
      description: 'Bouteille double paroi en acier inoxydable. Sans BPA.',
      keywords: [],
      brand: 'fixocean',
      hsCode: '73239300',
      originCountry: 'CN',
      materialLabels: ['Acier Inoxydable'],
    })
    const shirt = midoceanIdentity(productOf('FX1001'))
    assert.equal(shirt.description, 'T-shirt col rond en coton peigné.')
    const outlet = midoceanIdentity(productOf('FX3003'))
    assert.isNull(outlet.description)
    assert.deepEqual(outlet.materialLabels, [])
  })
})

test.group('Midocean — marquage', () => {
  const ranges: MidoceanPrintPriceRange[] = [
    { areaFrom: 0, areaTo: 50, tiers: [{ minQuantity: 1, unitPrice: 1 }] },
    { areaFrom: 50, areaTo: 150, tiers: [{ minQuantity: 1, unitPrice: 2 }] },
    { areaFrom: 150, areaTo: 999999, tiers: [{ minQuantity: 1, unitPrice: 3 }] },
  ]

  test('midoceanPrintAreaCm2 : largeur × hauteur en cm²', ({ assert }) => {
    assert.equal(
      midoceanPrintAreaCm2({
        print_size_unit: 'mm',
        max_print_size_width: 120,
        max_print_size_height: 200,
      }),
      240
    )
    // Ellipse : rectangle englobant.
    assert.equal(
      midoceanPrintAreaCm2({
        print_position_type: 'Ellipse',
        max_print_size_width: 25,
        max_print_size_height: 10,
      }),
      2.5
    )
    assert.equal(
      midoceanPrintAreaCm2({
        print_size_unit: 'cm',
        max_print_size_width: 10,
        max_print_size_height: 10,
      }),
      100
    )
    assert.isNull(midoceanPrintAreaCm2({ max_print_size_width: 25 }))
  })

  test('midoceanPriceRange : tranche qui contient la surface', ({ assert }) => {
    assert.equal(midoceanPriceRange(ranges, 40)?.areaTo, 50)
    // Borne haute incluse.
    assert.equal(midoceanPriceRange(ranges, 50)?.areaTo, 50)
    assert.equal(midoceanPriceRange(ranges, 50.1)?.areaTo, 150)
    assert.equal(midoceanPriceRange(ranges, 240)?.areaTo, 999999)
    // Hors grille : la dernière tranche ; surface inconnue : la plus petite.
    assert.equal(midoceanPriceRange(ranges.slice(0, 2), 900)?.areaTo, 150)
    assert.equal(midoceanPriceRange(ranges, null)?.areaTo, 50)
    // Prix sans surface : tranche unique « 0-0 ».
    const flat = [{ areaFrom: 0, areaTo: 0, tiers: [] }]
    assert.strictEqual(midoceanPriceRange(flat, 18), flat[0])
    assert.isNull(midoceanPriceRange([], 18))
    assert.isNull(midoceanPriceRange([], null))
  })

  test('midoceanMarkingTiers : manutention ajoutée à chaque palier', ({ assert }) => {
    const index = fixtureIndex()
    assert.deepEqual(
      midoceanMarkingTiers(
        index.techniquePrices.get('L2'),
        context(index, { areaCm2: 18, manipulationPrice: 0.12 })
      ),
      [
        { minQuantity: 1, unitPrice: 1.02 },
        { minQuantity: 500, unitPrice: 0.77 },
      ]
    )
    assert.deepEqual(
      midoceanMarkingTiers(index.techniquePrices.get('TD1'), context(index, { areaCm2: 40 })),
      [
        { minQuantity: 1, unitPrice: 1 },
        { minQuantity: 1000, unitPrice: 0.7 },
      ]
    )
    assert.deepEqual(midoceanMarkingTiers(undefined, context(index)), [])
  })

  test('midoceanMarkingTechnique : libellé, couleurs, frais fixes, défaut', ({ assert }) => {
    const index = fixtureIndex()
    assert.deepEqual(
      midoceanMarkingTechnique({ id: 'ST1', default: true, max_colours: '4' }, context(index)),
      {
        label: 'Sérigraphie',
        maxColors: 4,
        setupCharge: 30,
        isDefault: true,
        priceTiers: [
          { minQuantity: 1, unitPrice: 1.2 },
          { minQuantity: 100, unitPrice: 0.8 },
          { minQuantity: 1000, unitPrice: 0.455 },
        ],
      }
    )
    // « 0 » couleur = quadrichromie : nombre de couleurs sans objet.
    assert.isNull(
      midoceanMarkingTechnique({ id: 'TD1', max_colours: '0' }, context(index))?.maxColors
    )
    // Technique absente des libellés et des prix : identifiant, sans prix.
    assert.deepEqual(
      midoceanMarkingTechnique({ id: 'XX9', default: false, max_colours: '1' }, context(index)),
      { label: 'XX9', maxColors: 1, setupCharge: null, isDefault: false, priceTiers: [] }
    )
    assert.isNull(midoceanMarkingTechnique({ default: true }, context(index)))
  })

  test('midoceanPositionImages : première couleur illustrée', ({ assert }) => {
    assert.deepEqual(
      midoceanPositionImages([
        { print_position_image_blank: null, print_position_image_with_area: null },
        {
          print_position_image_blank: 'https://positions.fixture.example/blank.jpg',
          print_position_image_with_area: 'https://positions.fixture.example/area.jpg',
        },
        { print_position_image_with_area: 'https://positions.fixture.example/other.jpg' },
      ]),
      {
        imageWithAreaUrl: 'https://positions.fixture.example/area.jpg',
        imageWithoutAreaUrl: 'https://positions.fixture.example/blank.jpg',
      }
    )
    assert.deepEqual(midoceanPositionImages([]), {
      imageWithAreaUrl: null,
      imageWithoutAreaUrl: null,
    })
    assert.deepEqual(midoceanPositionImages(undefined), {
      imageWithAreaUrl: null,
      imageWithoutAreaUrl: null,
    })
  })

  test('midoceanMarkingPosition : dimensions, photos, gabarit et techniques', ({ assert }) => {
    const index = fixtureIndex()
    const print = PRINT_DATA.products?.[1] ?? {}
    const [side] = print.printing_positions ?? []
    assert.deepEqual(midoceanMarkingPosition(side, print, index), {
      name: 'SIDE 1',
      maxWidthMm: 30,
      maxHeightMm: 60,
      imageWithAreaUrl: 'https://positions.fixture.example/FX2002-03_POS1.jpg',
      imageWithoutAreaUrl: 'https://positions.fixture.example/FX2002-03_POS1-no-area.jpg',
      templateUrl: 'https://templates.fixture.example/FX2002-print-template.pdf',
      techniques: [
        {
          label: 'Gravure laser',
          maxColors: 1,
          setupCharge: 25,
          isDefault: false,
          priceTiers: [
            { minQuantity: 1, unitPrice: 1.02 },
            { minQuantity: 500, unitPrice: 0.77 },
          ],
        },
        {
          label: 'Tampographie',
          maxColors: 2,
          setupCharge: 35,
          isDefault: true,
          priceTiers: [
            { minQuantity: 1, unitPrice: 0.62 },
            { minQuantity: 250, unitPrice: 0.42 },
          ],
        },
        { label: 'XX9', maxColors: 1, setupCharge: null, isDefault: false, priceTiers: [] },
      ],
    })
  })

  test('midoceanMarkingPosition : null sans technique, nom par défaut', ({ assert }) => {
    const index = fixtureIndex()
    assert.isNull(midoceanMarkingPosition({ position_id: 'TOP' }, {}, index))
    assert.isNull(
      midoceanMarkingPosition({ position_id: 'TOP', printing_techniques: [{}] }, {}, index)
    )
    const unnamed = midoceanMarkingPosition({ printing_techniques: [{ id: 'L2' }] }, {}, index)
    assert.equal(unnamed?.name, 'Zone')
    assert.isNull(unnamed?.templateUrl)
    assert.isNull(unnamed?.maxWidthMm)
    // Sans code de manutention : grille de la technique seule.
    assert.deepEqual(unnamed?.techniques[0].priceTiers, [
      { minQuantity: 1, unitPrice: 0.9 },
      { minQuantity: 500, unitPrice: 0.65 },
    ])
  })

  test('midoceanMarkingPositions : tranche de surface propre à chaque position', ({ assert }) => {
    const index = fixtureIndex()
    const [front, arm] = midoceanMarkingPositions(index.printData.get('FX1001'), index)
    assert.equal(front.name, 'FRONT')
    assert.equal(arm.name, 'ARM LEFT')
    // Transfert numérique : 240 cm² sur le devant (tranche C), 40 cm² sur la manche (tranche A).
    assert.deepEqual(front.techniques[1].priceTiers, [
      { minQuantity: 1, unitPrice: 3 },
      { minQuantity: 1000, unitPrice: 2 },
    ])
    assert.deepEqual(arm.techniques[0].priceTiers, [
      { minQuantity: 1, unitPrice: 1 },
      { minQuantity: 1000, unitPrice: 0.7 },
    ])
    // Photos de la première couleur illustrée (la première n'en a pas).
    assert.equal(front.imageWithAreaUrl, 'https://positions.fixture.example/FX1001-WH_POS1.jpg')
    assert.isNull(arm.imageWithAreaUrl)
    assert.deepEqual(midoceanMarkingPositions(undefined, index), [])
  })
})

test.group('Midocean — normalizeMidoceanProduct', () => {
  test('textile : tailles, galerie, certifications, documents et marquage', ({ assert }) => {
    const product = normalizeMidoceanProduct(productOf('FX1001'), fixtureIndex())

    assert.include(product, {
      externalId: 'FX1001',
      name: 'T-shirt homme 150 g FIXTEE',
      brand: 'FixBrand',
      originCountry: 'BD',
      categoryRaw: 'Vêtements et habillement > T-shirts > Manches courtes',
      lifecycleStatus: 'active',
      releasedAt: '2020-09-15',
      currency: 'EUR',
      gender: 'Hommes',
      leadTimeDays: null,
      videoUrl: null,
    })
    assert.deepEqual(
      product.variants.map((variant) => [variant.sku, variant.sizeLabel, variant.stockQuantity]),
      [
        ['FX1001-WH-S', 'S', 1200],
        ['FX1001-WH-M', 'M', 0],
        ['FX1001-FM-M', 'M', 40],
      ]
    )
    // Fiche : la grille la moins chère de ses déclinaisons.
    assert.deepEqual(product.priceTiers, [{ minQuantity: 1, unitPrice: 2.1 }])
    assert.deepEqual(product.images, [
      { url: 'https://cdn.fixture.example/image/original/fx1001-wh.jpg', role: 'primary' },
      { url: 'https://cdn.fixture.example/image/original/fx1001-wh-back.jpg', role: 'view' },
    ])
    assert.deepEqual(product.certificationLabels, ['OEKO-TEX'])
    assert.deepEqual(
      product.documents.map((document) => [document.type, document.name]),
      [
        ['certificate', 'Certificat OEKO-TEX'],
        ['spec_sheet', 'Guide des tailles'],
        ['certificate', 'Déclaration de conformité'],
      ]
    )
    assert.deepEqual(
      product.markingPositions.map((position) => position.name),
      ['FRONT', 'ARM LEFT']
    )
    assert.equal(product.packaging?.innerCartonQty, 10)
    // Grille de marquage de la fixture sans échéance (« 9999-12-31 »).
    assert.isNull(product.markingPriceValidUntil)
  })

  test('validité de la grille de marquage reprise de printpricelist', ({ assert }) => {
    const index = { ...fixtureIndex(), markingPriceValidUntil: '2027-06-30' }
    const product = normalizeMidoceanProduct(productOf('FX4004'), index)
    assert.equal(product.markingPriceValidUntil, '2027-06-30')
    assert.equal(product.variants[0].priceValidUntil, '2098-01-31')
  })

  test('objet : statut mixte standard, documents de la fiche et des déclinaisons', ({ assert }) => {
    const product = normalizeMidoceanProduct(productOf('FX2002'), fixtureIndex())

    // Une déclinaison NEW, une COLLECTION : la fiche reste standard.
    assert.equal(product.lifecycleStatus, 'active')
    assert.equal(product.releasedAt, '2024-01-10')
    assert.equal(product.capacityMl, 500)
    assert.deepEqual(product.certificationLabels, ['REACH'])
    assert.lengthOf(product.documents, 5)
    assert.deepEqual(product.documents.at(-1), {
      url: 'https://cdn.fixture.example/document/doc/fx2002-03-doc.pdf',
      type: 'certificate',
      name: 'Déclaration de conformité',
    })
    assert.equal(product.images[0].role, 'primary')
    assert.lengthOf(product.images, 4)
    assert.isNull(product.variants[1].pantone)
    // Technique connue du seul libellé anglais, sans prix exploitable.
    assert.deepEqual(product.markingPositions[1].techniques, [
      { label: 'Round screen', maxColors: 1, setupCharge: null, isDefault: true, priceTiers: [] },
    ])
  })

  test('fin de série sans prix, sans image ni marquage', ({ assert }) => {
    const product = normalizeMidoceanProduct(productOf('FX3003'), fixtureIndex())

    assert.equal(product.lifecycleStatus, 'end_of_series')
    assert.equal(product.name, 'Carnet A5 fin de série')
    assert.isNull(product.description)
    assert.isNull(product.releasedAt)
    assert.deepEqual(product.priceTiers, [])
    assert.deepEqual(product.images, [])
    assert.deepEqual(product.markingPositions, [])
    assert.deepEqual(product.documents, [])
    assert.equal(product.variants[0].stockQuantity, 12)
  })

  test('nouveauté à prix dégressifs, sans ligne de stock', ({ assert }) => {
    const product = normalizeMidoceanProduct(productOf('FX4004'), fixtureIndex())

    assert.equal(product.lifecycleStatus, 'new')
    assert.deepEqual(product.priceTiers, [
      { minQuantity: 1, unitPrice: 3.9 },
      { minQuantity: 100, unitPrice: 3.7 },
      { minQuantity: 500, unitPrice: 3.4 },
      { minQuantity: 2000, unitPrice: 3.1 },
    ])
    assert.isNull(product.variants[0].stockQuantity)
    assert.deepEqual(product.certificationLabels, ['RoHS'])
    const [position] = product.markingPositions
    assert.include(position, { name: 'FRONT', maxWidthMm: 25, maxHeightMm: 10, templateUrl: null })
    // Manutention « Z » à 0 : grille de la technique inchangée.
    assert.deepEqual(position.techniques[0].priceTiers, [
      { minQuantity: 1, unitPrice: 0.9 },
      { minQuantity: 500, unitPrice: 0.65 },
    ])
  })

  test('flux annexes indisponibles : fiche sans prix, stock ni marquage', ({ assert }) => {
    const product = normalizeMidoceanProduct(productOf('FX1001'), emptyIndex())

    assert.equal(product.currency, 'EUR')
    assert.deepEqual(product.priceTiers, [])
    assert.deepEqual(product.markingPositions, [])
    assert.isTrue(product.variants.every((variant) => variant.stockQuantity === null))
    assert.lengthOf(product.images, 2)
  })

  test('fiche sans déclinaison : vide mais valide', ({ assert }) => {
    const product = normalizeMidoceanProduct({ master_code: 'FX0' }, emptyIndex())
    assert.include(product, {
      externalId: 'FX0',
      name: 'FX0',
      categoryRaw: null,
      lifecycleStatus: 'active',
    })
    assert.deepEqual(product.variants, [])
  })
})
