import { test } from '@japa/runner'
import { asNode, nodeList } from '#services/supplier_feed/feed_tree'
import {
  blankMarkingPositionExtras,
  blankPackagingExtras,
  blankProductExtras,
  blankVariantExtras,
  downloadedObjectIds,
  earliestDate,
  expiredPriceSkus,
  feedImageType,
  groupBy,
  httpUrl,
  indexBy,
  isPresent,
  isoDate,
  isUpcomingDate,
  lengthToMm,
  lowestByKey,
  nextTierStart,
  openEndedDate,
  packagingColumns,
  productSpecColumns,
  roundTo,
  roundedInt,
  sortedPriceTiers,
  stockStatusFromQuantity,
  stripHtml,
  sumByKey,
  truncated,
  exceedsMaxBytes,
  variantFeedFields,
  volumeToMl,
  weightToGrams,
  parseSupplierKeyList,
} from '#shared/helpers/supplier_feed'

test.group('Flux fournisseurs — utilitaires communs', () => {
  test('stripHtml retire les balises, null si rien ne reste', ({ assert }) => {
    assert.equal(stripHtml('<b>Stylo</b> bille'), 'Stylo bille')
    assert.equal(stripHtml('cm<sup>2</sup>'), 'cm2')
    assert.isNull(stripHtml('<br/>'))
    assert.isNull(stripHtml(null))
  })

  test('lengthToMm : centimètres par défaut, millimètres si annoncés', ({ assert }) => {
    assert.equal(lengthToMm('12,5', 'cm'), 125)
    assert.equal(lengthToMm(12.5, undefined), 125)
    assert.equal(lengthToMm(80, 'MM'), 80)
    assert.isNull(lengthToMm(0, 'cm'))
    assert.isNull(lengthToMm('', 'cm'))
    // Mètres (cartons Midocean), décimètres ; unité inconnue lue en centimètres.
    assert.equal(lengthToMm('0.495', 'm'), 495)
    assert.equal(lengthToMm(2, 'dm'), 200)
    assert.equal(lengthToMm(3, 'pouces'), 30)
  })

  test('volumeToMl : millilitres par défaut, unité inconnue refusée', ({ assert }) => {
    assert.equal(volumeToMl('500', 'ml'), 500)
    assert.equal(volumeToMl('0,75', 'L'), 750)
    assert.equal(volumeToMl(33, 'cl'), 330)
    assert.equal(volumeToMl(250, undefined), 250)
    assert.isNull(volumeToMl(1, 'cdm3'))
    assert.isNull(volumeToMl(0, 'ml'))
    assert.isNull(volumeToMl('', 'ml'))
  })

  test('roundTo : arrondi sans bruit flottant', ({ assert }) => {
    assert.equal(roundTo(0.9 + 0.12, 4), 1.02)
    assert.equal(roundTo(1.005, 2), 1.01)
    assert.equal(roundTo(0.45549, 4), 0.4555)
    assert.equal(roundTo(12, 2), 12)
  })

  test('httpUrl : URL http(s) nettoyée, autre schéma ou vide refusés', ({ assert }) => {
    assert.equal(
      httpUrl(' https://cdn.fixture.example/a.jpg '),
      'https://cdn.fixture.example/a.jpg'
    )
    assert.equal(httpUrl('HTTP://cdn.fixture.example/a.jpg'), 'HTTP://cdn.fixture.example/a.jpg')
    assert.isNull(httpUrl('ftp://cdn.fixture.example/a.jpg'))
    assert.isNull(httpUrl('/image/a.jpg'))
    assert.isNull(httpUrl(''))
    assert.isNull(httpUrl(null))
  })

  test('weightToGrams : grammes par défaut, kilogrammes si annoncés', ({ assert }) => {
    assert.equal(weightToGrams(18, 'g'), 18)
    assert.equal(weightToGrams('0,25', 'KG'), 250)
    assert.equal(weightToGrams(18, undefined), 18)
    assert.isNull(weightToGrams(-1, 'g'))
  })

  test('sortedPriceTiers trie et garde le dernier prix d’une quantité', ({ assert }) => {
    assert.deepEqual(
      sortedPriceTiers([
        { minQuantity: 500, unitPrice: 1 },
        { minQuantity: 100, unitPrice: 2 },
        { minQuantity: 500, unitPrice: 0.9 },
      ]),
      [
        { minQuantity: 100, unitPrice: 2 },
        { minQuantity: 500, unitPrice: 0.9 },
      ]
    )
    assert.deepEqual(sortedPriceTiers([]), [])
  })

  test('indexBy écarte les clés et valeurs nulles, la dernière entrée l’emporte', ({ assert }) => {
    const index = indexBy(
      [
        { id: 'a', value: 1 },
        { id: null, value: 2 },
        { id: 'b', value: null },
        { id: 'a', value: 3 },
      ],
      (item) => item.id,
      (item) => item.value
    )
    assert.deepEqual([...index], [['a', 3]])
  })

  test('groupBy regroupe dans l’ordre, sans clés ni valeurs nulles', ({ assert }) => {
    const groups = groupBy(
      [
        { id: 'a', value: 1 },
        { id: 'b', value: 2 },
        { id: 'a', value: 3 },
        { id: null, value: 4 },
        { id: 'b', value: null },
      ],
      (item) => item.id,
      (item) => item.value
    )
    assert.deepEqual(
      [...groups],
      [
        ['a', [1, 3]],
        ['b', [2]],
      ]
    )
  })

  test('lowestByKey et sumByKey agrègent par clé', ({ assert }) => {
    const entries = [
      ['a', 5],
      ['b', 2],
      ['a', 3],
    ] as const
    assert.deepEqual(
      [...lowestByKey([...entries])],
      [
        ['a', 3],
        ['b', 2],
      ]
    )
    assert.deepEqual(
      [...sumByKey([...entries])],
      [
        ['a', 8],
        ['b', 2],
      ]
    )
  })

  test('isPresent et asNode : gardes de lecture', ({ assert }) => {
    assert.deepEqual([0, null, '', undefined, false].filter(isPresent), [0, '', false])
    assert.deepEqual(asNode({ a: 1 }), { a: 1 })
    assert.deepEqual(asNode([1]), {})
    assert.deepEqual(asNode('texte'), {})
    assert.deepEqual(asNode(null), {})
  })

  test('downloadedObjectIds : galerie, photos de zones et documents neufs', ({ assert }) => {
    assert.deepEqual(
      downloadedObjectIds({ images: null, markingImages: null, documents: null }),
      []
    )
    const ids = downloadedObjectIds({
      images: [{ url: 'u', sourceUrl: 's', role: 'primary', storageObjectId: 1 }],
      markingImages: { byUrl: new Map([['z', 9]]), freshStorageObjectIds: [2] },
      documents: { announcedUrls: [], documents: [], freshStorageObjectIds: [3] },
    })
    assert.deepEqual(ids, [1, 2, 3])
  })

  test('feedImageType : type annoncé accepté, paramètres et casse ignorés', ({ assert }) => {
    const any = Buffer.from('contenu')
    assert.deepEqual(feedImageType('image/jpeg', any), { mimeType: 'image/jpeg', extension: 'jpg' })
    assert.deepEqual(feedImageType('IMAGE/PNG; charset=binary', any), {
      mimeType: 'image/png',
      extension: 'png',
    })
    assert.deepEqual(feedImageType('image/webp', any), {
      mimeType: 'image/webp',
      extension: 'webp',
    })
  })

  test('feedImageType : type générique, format reconnu au contenu', ({ assert }) => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00])
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
    const gif = Buffer.from('GIF89a…')
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])
    const octet = 'application/octet-stream'
    assert.deepEqual(feedImageType(octet, jpeg), { mimeType: 'image/jpeg', extension: 'jpg' })
    assert.deepEqual(feedImageType(octet, png), { mimeType: 'image/png', extension: 'png' })
    assert.deepEqual(feedImageType('', gif), { mimeType: 'image/gif', extension: 'gif' })
    assert.deepEqual(feedImageType('binary/octet-stream', webp), {
      mimeType: 'image/webp',
      extension: 'webp',
    })
  })

  test('feedImageType : ni type accepté ni format reconnu → null', ({ assert }) => {
    const octet = 'application/octet-stream'
    assert.isNull(feedImageType('text/html', Buffer.from('<html></html>')))
    assert.isNull(feedImageType('image/svg+xml', Buffer.from('<svg/>')))
    assert.isNull(feedImageType(octet, Buffer.from('%PDF-1.7')))
    assert.isNull(feedImageType(octet, Buffer.from('RIFF0000WAVE')))
    assert.isNull(feedImageType(octet, Buffer.alloc(0)))
  })

  test('exceedsMaxBytes : taille inconnue ou plafond absent ne dépassent jamais', ({ assert }) => {
    assert.isTrue(exceedsMaxBytes(11, 10))
    assert.isFalse(exceedsMaxBytes(10, 10))
    assert.isFalse(exceedsMaxBytes(Number.NaN, 10))
    assert.isFalse(exceedsMaxBytes(1_000_000))
  })

  test('nodeList : les objets d’une liste, vide si ce n’en est pas une', ({ assert }) => {
    assert.deepEqual(nodeList([{ a: 1 }, null, 'texte', [2], { b: 2 }]), [{ a: 1 }, { b: 2 }])
    assert.deepEqual(nodeList({ a: 1 }), [])
    assert.deepEqual(nodeList(null), [])
    assert.deepEqual(nodeList(undefined), [])
  })
})

test.group('Flux fournisseurs — paliers et stock', () => {
  test('nextTierStart : section en mode from, borne précédente + 1 en mode upTo', ({ assert }) => {
    assert.equal(nextTierStart('from', 500, 250), 500)
    assert.equal(nextTierStart('upTo', 500, 250), 251)
  })

  test('stockStatusFromQuantity : inconnu, en stock ou épuisé', ({ assert }) => {
    assert.isNull(stockStatusFromQuantity(null))
    assert.equal(stockStatusFromQuantity(12), 'in_stock')
    assert.equal(stockStatusFromQuantity(0), 'out_of_stock')
    assert.equal(stockStatusFromQuantity(-3), 'out_of_stock')
  })

  test('stockStatusFromQuantity : stock à zéro avec réassort annoncé = sur commande', ({
    assert,
  }) => {
    assert.equal(stockStatusFromQuantity(0, true), 'on_order')
    // Le réassort ne change rien tant qu'il reste du stock, ni si le stock est inconnu.
    assert.equal(stockStatusFromQuantity(5, true), 'in_stock')
    assert.isNull(stockStatusFromQuantity(null, true))
    assert.equal(stockStatusFromQuantity(0, false), 'out_of_stock')
  })

  test('truncated : chaîne nettoyée et coupée, null si vide', ({ assert }) => {
    assert.equal(truncated('  Hommes  ', 50), 'Hommes')
    assert.equal(truncated('abcdef', 3), 'abc')
    assert.isNull(truncated('   ', 10))
    assert.isNull(truncated(null, 10))
  })

  test('isoDate : date ou horodatage ISO → AAAA-MM-JJ, null si invalide', ({ assert }) => {
    assert.equal(isoDate('2026-03-01'), '2026-03-01')
    assert.equal(isoDate('2026-03-01T08:30:00Z'), '2026-03-01')
    assert.equal(isoDate(' 2026-12-31 00:00:00 '), '2026-12-31')
    // Date inexistante, format étranger, valeur vide.
    assert.isNull(isoDate('2026-02-30'))
    assert.isNull(isoDate('2026-13-01'))
    assert.isNull(isoDate('01/03/2026'))
    assert.isNull(isoDate('2026-03-011'))
    assert.isNull(isoDate(''))
    assert.isNull(isoDate(null))
  })

  test('champs à vide des flux les plus pauvres : null et tableaux neufs', ({ assert }) => {
    assert.deepEqual(blankProductExtras(), {
      releasedAt: null,
      lengthMm: null,
      widthMm: null,
      heightMm: null,
      diameterMm: null,
      dimensionsRaw: null,
      netWeightG: null,
      capacityMl: null,
      gender: null,
      certificationLabels: [],
      documents: [],
      markingPriceValidUntil: null,
    })
    // Un tableau par appel : une fiche ne partage pas ses documents avec une autre.
    assert.notStrictEqual(blankProductExtras().documents, blankProductExtras().documents)
    assert.deepEqual(blankVariantExtras(), {
      colorGroupLabel: null,
      colorCode: null,
      pantone: null,
      sizeLabel: null,
      nextArrivalDate: null,
      nextArrivalQty: null,
      priceValidUntil: null,
    })
    assert.deepEqual(blankPackagingExtras(), { innerCartonQty: null, outerCartonVolumeM3: null })
    assert.deepEqual(blankMarkingPositionExtras(), {
      imageWithAreaUrl: null,
      imageWithoutAreaUrl: null,
      templateUrl: null,
    })
  })

  test('productSpecColumns : caractéristiques seules, textes à la taille des colonnes', ({
    assert,
  }) => {
    const specs = {
      ...blankProductExtras(),
      lengthMm: 380,
      widthMm: 420,
      heightMm: 5,
      diameterMm: 70,
      dimensionsRaw: ` ${'X'.repeat(300)} `,
      netWeightG: 120,
      capacityMl: 500,
      gender: 'G'.repeat(60),
    }
    assert.deepEqual(productSpecColumns(specs), {
      lengthMm: 380,
      widthMm: 420,
      heightMm: 5,
      diameterMm: 70,
      dimensionsRaw: 'X'.repeat(255),
      netWeightG: 120,
      capacityMl: 500,
      gender: 'G'.repeat(50),
    })
    // Ni date de sortie, ni certifications, ni documents : ce ne sont pas des colonnes.
    assert.deepEqual(productSpecColumns(blankProductExtras()), {
      lengthMm: null,
      widthMm: null,
      heightMm: null,
      diameterMm: null,
      dimensionsRaw: null,
      netWeightG: null,
      capacityMl: null,
      gender: null,
    })
  })

  test('productSpecColumns : valeurs décimales arrondies à l’entier des colonnes', ({ assert }) => {
    const columns = productSpecColumns({
      ...blankProductExtras(),
      lengthMm: 12.5,
      widthMm: 80.4,
      heightMm: 0.6,
      diameterMm: 69.5,
      netWeightG: 120.49,
      capacityMl: Number.NaN,
    })
    assert.include(columns, {
      lengthMm: 13,
      widthMm: 80,
      heightMm: 1,
      diameterMm: 70,
      netWeightG: 120,
      capacityMl: null,
    })
  })

  test('roundedInt : entier le plus proche, null si absent ou non fini', ({ assert }) => {
    assert.equal(roundedInt(12.5), 13)
    assert.equal(roundedInt(7), 7)
    assert.equal(roundedInt(0), 0)
    assert.isNull(roundedInt(null))
    assert.isNull(roundedInt(Number.NaN))
    assert.isNull(roundedInt(Number.POSITIVE_INFINITY))
  })

  test('isUpcomingDate : le jour même ou après, jamais une date passée ou absente', ({
    assert,
  }) => {
    assert.isTrue(isUpcomingDate('2026-12-11', '2026-12-11'))
    assert.isTrue(isUpcomingDate('2027-01-15', '2026-12-11'))
    assert.isFalse(isUpcomingDate('2026-12-10', '2026-12-11'))
    assert.isFalse(isUpcomingDate('2025-12-31', '2026-01-01'))
    assert.isFalse(isUpcomingDate(null, '2026-12-11'))
  })

  test('variantFeedFields : textes tronqués, dates validées, quantité arrondie', ({ assert }) => {
    assert.deepEqual(
      variantFeedFields({
        colorLabel: ' Blanc ',
        colorCode: 'C'.repeat(60),
        pantone: '286 C',
        nextArrivalDate: '2026-04-15T00:00:00',
        nextArrivalQty: 1499.6,
        priceValidUntil: '2027-01-31',
      }),
      {
        colorLabel: 'Blanc',
        colorCode: 'C'.repeat(50),
        pantone: '286 C',
        nextArrivalDate: '2026-04-15',
        nextArrivalQty: 1500,
        priceValidUntil: '2027-01-31',
      }
    )
    // La taille n'est pas une colonne ; une date invalide est écartée.
    assert.deepEqual(
      variantFeedFields({ ...blankVariantExtras(), colorLabel: null, nextArrivalDate: 'bientôt' }),
      {
        colorLabel: null,
        colorCode: null,
        pantone: null,
        nextArrivalDate: null,
        nextArrivalQty: null,
        priceValidUntil: null,
      }
    )
  })

  test('variantFeedFields : fin de validité « sans échéance » ou invalide → null', ({ assert }) => {
    const fields = (priceValidUntil: string | null) =>
      variantFeedFields({ ...blankVariantExtras(), colorLabel: null, priceValidUntil })
    assert.isNull(fields('9999-12-31').priceValidUntil)
    assert.isNull(fields('2027-02-30').priceValidUntil)
    assert.equal(fields('2027-01-31T00:00:00Z').priceValidUntil, '2027-01-31')
  })

  test('openEndedDate : date ISO, sans échéance (9999-12-31) ou invalide → null', ({ assert }) => {
    assert.equal(openEndedDate('2027-01-31'), '2027-01-31')
    assert.equal(openEndedDate(' 2027-01-31T10:00:00Z '), '2027-01-31')
    assert.isNull(openEndedDate('9999-12-31'))
    assert.isNull(openEndedDate('9999-12-31T00:00:00'))
    assert.isNull(openEndedDate('31/01/2027'))
    assert.isNull(openEndedDate(''))
    assert.isNull(openEndedDate(null))
    assert.isNull(openEndedDate(undefined))
  })

  test('earliestDate : la plus proche des dates valides, null sans aucune', ({ assert }) => {
    assert.equal(earliestDate(['2027-03-01', '2026-12-31', '2027-01-15']), '2026-12-31')
    assert.equal(earliestDate([null, '2027-01-15', undefined, 'bientôt']), '2027-01-15')
    assert.equal(earliestDate(['2027-01-15T08:00:00Z']), '2027-01-15')
    assert.isNull(earliestDate([]))
    assert.isNull(earliestDate([null, undefined, '']))
  })

  test('expiredPriceSkus : SKU à fin de validité passée, ni le jour même ni sans date', ({
    assert,
  }) => {
    const variants = [
      { sku: 'PAST', priceValidUntil: '2026-06-30' },
      { sku: 'TODAY', priceValidUntil: '2026-12-11' },
      { sku: 'FUTURE', priceValidUntil: '2027-01-31' },
      { sku: 'NONE', priceValidUntil: null },
      { sku: 'OPEN', priceValidUntil: '9999-12-31' },
      { sku: 'YESTERDAY', priceValidUntil: '2026-12-10' },
    ]
    assert.deepEqual(expiredPriceSkus(variants, '2026-12-11'), ['PAST', 'YESTERDAY'])
    assert.deepEqual(expiredPriceSkus([], '2026-12-11'), [])
  })

  test('packagingColumns : colonnes du conditionnement, volume en chaîne', ({ assert }) => {
    const packaging = {
      packageType: 'P'.repeat(120),
      unitGrossWeightG: 130,
      innerCartonQty: 10,
      outerCartonQty: 100,
      outerCartonLengthMm: 400,
      outerCartonWidthMm: 300,
      outerCartonHeightMm: 200,
      outerCartonGrossWeightG: 9000,
      outerCartonVolumeM3: 0.024,
    }
    assert.deepEqual(packagingColumns(packaging), {
      ...packaging,
      packageType: 'P'.repeat(100),
      outerCartonVolumeM3: '0.024',
    })
    assert.isNull(
      packagingColumns({ ...packaging, outerCartonVolumeM3: null })?.outerCartonVolumeM3
    )
    // Quantités, dimensions et poids décimaux : arrondis à l'entier des colonnes.
    assert.include(
      packagingColumns({
        ...packaging,
        unitGrossWeightG: 130.4,
        innerCartonQty: 9.5,
        outerCartonQty: 99.6,
        outerCartonLengthMm: 400.2,
        outerCartonGrossWeightG: 9000.5,
      }),
      {
        unitGrossWeightG: 130,
        innerCartonQty: 10,
        outerCartonQty: 100,
        outerCartonLengthMm: 400,
        outerCartonGrossWeightG: 9001,
      }
    )
  })

  test('packagingColumns : null sans conditionnement ou sans aucun champ renseigné', ({
    assert,
  }) => {
    assert.isNull(packagingColumns(null))
    assert.isNull(
      packagingColumns({
        ...blankPackagingExtras(),
        packageType: null,
        unitGrossWeightG: null,
        outerCartonQty: null,
        outerCartonLengthMm: null,
        outerCartonWidthMm: null,
        outerCartonHeightMm: null,
        outerCartonGrossWeightG: null,
      })
    )
  })
})

test.group('parseSupplierKeyList', () => {
  test('clés reconnues sans doublon, casse et espaces ignorés', ({ assert }) => {
    assert.deepEqual(parseSupplierKeyList(' PFConcept, makito ,pfconcept'), {
      keys: ['pfconcept', 'makito'],
      unknown: [],
    })
  })

  test('valeurs inconnues mises à part', ({ assert }) => {
    assert.deepEqual(parseSupplierKeyList('passot,acme,all'), {
      keys: ['passot'],
      unknown: ['acme', 'all'],
    })
  })

  test('chaîne vide ou virgules seules : aucune clé', ({ assert }) => {
    assert.deepEqual(parseSupplierKeyList(''), { keys: [], unknown: [] })
    assert.deepEqual(parseSupplierKeyList(' , ,'), { keys: [], unknown: [] })
  })
})
