import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import CategoryAttribute from '#models/category_attribute'
import ProductAttribute from '#models/product_attribute'
import CatalogueReferentialService from '#services/catalogue_referential_service'
import ReferenceDataService from '#services/reference_data_service'
import { isReferentialDiffEmpty } from '#shared/helpers/catalogue_referential_diff'
import type {
  Referential,
  ReferentialAttribute,
  ReferentialLink,
  ReferentialValue,
} from '#shared/types/catalogue_spec'
import { useDatabase } from '#tests/utils/setup'

function value(slug: string, overrides: Partial<ReferentialValue> = {}): ReferentialValue {
  return {
    slug,
    labels: { fr: `Libellé ${slug}` },
    position: 0,
    synonyms: [],
    hex: null,
    parentKey: null,
    managedBy: 'spec',
    ...overrides,
  }
}

function attribute(
  slug: string,
  overrides: Partial<ReferentialAttribute> = {}
): ReferentialAttribute {
  return {
    slug,
    type: 'enum',
    names: { fr: `Nom ${slug}` },
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any',
    isVariantAxis: false,
    managedBy: 'spec',
    values: [],
    ...overrides,
  }
}

function link(
  categorySlug: string,
  attributeSlug: string,
  overrides: Partial<ReferentialLink> = {}
): ReferentialLink {
  return {
    categorySlug,
    attributeSlug,
    isRequiredForPublication: false,
    isFilter: true,
    isDefaultVisible: true,
    position: 10,
    ranges: [],
    managedBy: 'spec',
    ...overrides,
  }
}

const AUTHORITATIVE = { mode: 'authoritative' as const }

/** Référentiel d'essai : une famille et sa nuance, un nombre à tranches. */
function referential(categorySlug: string): Referential {
  return {
    attributes: [
      attribute('t-shade', {
        values: [value('navy', { parentKey: 't-family/blue', hex: '#001F5B' })],
      }),
      attribute('t-family', {
        names: { fr: 'Famille', en: 'Family' },
        isMultiple: true,
        isVariantAxis: true,
        values: [value('blue', { synonyms: ['bleu'] }), value('red', { position: 1 })],
      }),
      attribute('t-capacity', { type: 'number', unit: 'ml' }),
    ],
    links: [
      link(categorySlug, 't-family', { isRequiredForPublication: true }),
      link(categorySlug, 't-capacity', {
        isDefaultVisible: false,
        position: 11,
        ranges: [
          { minValue: null, maxValue: 400 },
          { minValue: 400, maxValue: null },
        ],
      }),
      link('categorie-inconnue', 't-family'),
    ],
  }
}

async function service(): Promise<CatalogueReferentialService> {
  return app.container.make(CatalogueReferentialService)
}

async function findValue(attributeSlug: string, slug: string): Promise<AttributeValue | null> {
  const owner = await Attribute.findByOrFail('slug', attributeSlug)
  return AttributeValue.query().where('attributeId', owner.id).where('slug', slug).first()
}

test.group('CatalogueReferentialService', (group) => {
  useDatabase(group)

  test('écrit attributs, traductions, valeurs, parent, liens et tranches', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()

    await referentialService.apply(referential(category.slug), AUTHORITATIVE)

    const family = await Attribute.query()
      .where('slug', 't-family')
      .preload('translations')
      .firstOrFail()
    const blue = await findValue('t-family', 'blue')
    const navy = await findValue('t-shade', 'navy')
    const links = await CategoryAttribute.query()
      .where('categoryId', category.id)
      .preload('ranges', (ranges) => ranges.orderBy('position'))
      .orderBy('position')
    assert.isTrue(family.isMultiple)
    assert.isTrue(family.isVariantAxis)
    assert.equal(family.managedBy, 'spec')
    assert.sameDeepMembers(
      family.translations.map((translation) => [translation.locale, translation.name]),
      [
        ['fr', 'Famille'],
        ['en', 'Family'],
      ]
    )
    assert.deepEqual(blue?.synonyms, ['bleu'])
    assert.equal(blue?.value, 'blue')
    assert.equal(navy?.parentValueId, blue?.id)
    assert.equal(navy?.hex, '#001F5B')
    assert.deepEqual(
      links.map((row) => [row.position, row.isRequiredForPublication, row.isDefaultVisible]),
      [
        [10, true, true],
        [11, false, false],
      ]
    )
    assert.deepEqual(
      links[1].ranges.map((range) => [range.minValue, range.maxValue].map((v) => v && Number(v))),
      [
        [null, 400],
        [400, null],
      ]
    )
    assert.equal(links[1].managedBy, 'spec')
  })

  test('un second passage n’écrit rien', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    await referentialService.apply(referential(category.slug), AUTHORITATIVE)
    const before = await db.from('attributes').max('updated_at as at').firstOrFail()

    const second = await referentialService.apply(referential(category.slug), AUTHORITATIVE)

    const after = await db.from('attributes').max('updated_at as at').firstOrFail()
    assert.isTrue(isReferentialDiffEmpty(second))
    assert.deepEqual(second.kept, [])
    assert.deepEqual(after.at, before.at)
  })

  test('n’écrit que l’écart : une valeur modifiée à la main est rétablie', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    await referentialService.apply(referential(category.slug), AUTHORITATIVE)
    const red = await findValue('t-family', 'red')
    await red!.merge({ position: 42, managedBy: 'admin' }).save()

    const diff = await referentialService.apply(referential(category.slug), AUTHORITATIVE)

    await red!.refresh()
    assert.deepEqual(
      diff.valuesToSave.map((entry) => entry.value.slug),
      ['red']
    )
    assert.lengthOf(diff.attributesToSave, 0)
    assert.lengthOf(diff.linksToSave, 0)
    assert.equal(red!.position, 1)
    assert.equal(red!.managedBy, 'spec')
  })

  test('retire une ligne `spec` disparue du référentiel, garde les lignes `admin`', async ({
    assert,
  }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const wanted = referential(category.slug)
    await referentialService.apply(wanted, AUTHORITATIVE)
    const manual = await Attribute.create({ slug: 't-manual', type: 'boolean', managedBy: 'admin' })

    const diff = await referentialService.apply(
      {
        attributes: wanted.attributes
          .filter((item) => item.slug !== 't-capacity')
          .map((item) => ({ ...item, values: item.values.filter((v) => v.slug !== 'red') })),
        links: wanted.links.filter((item) => item.attributeSlug !== 't-capacity'),
      },
      AUTHORITATIVE
    )

    assert.deepEqual(diff.attributesToRemove, ['t-capacity'])
    assert.isNull(await Attribute.findBy('slug', 't-capacity'))
    assert.isNull(await findValue('t-family', 'red'))
    assert.isNotNull(await findValue('t-family', 'blue'))
    assert.isNotNull(await Attribute.find(manual.id))
    assert.lengthOf(await CategoryAttribute.query().where('categoryId', category.id), 1)
  })

  test('sans perte : une valeur et un attribut portés par un produit sont conservés', async ({
    assert,
  }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const wanted = referential(category.slug)
    await referentialService.apply(wanted, AUTHORITATIVE)
    const product = await ProductFactory.with('supplier').with('category').create()
    const capacity = await Attribute.findByOrFail('slug', 't-capacity')
    const red = await findValue('t-family', 'red')
    await ProductAttribute.create({
      productId: product.id,
      attributeId: capacity.id,
      valueNumber: '500',
    })
    await ProductAttribute.create({
      productId: product.id,
      attributeId: red!.attributeId,
      attributeValueId: red!.id,
    })

    const diff = await referentialService.apply(
      {
        attributes: wanted.attributes
          .filter((item) => item.slug !== 't-capacity')
          .map((item) => ({ ...item, values: item.values.filter((v) => v.slug !== 'red') })),
        links: wanted.links.filter((item) => item.attributeSlug !== 't-capacity'),
      },
      AUTHORITATIVE
    )

    assert.sameMembers(diff.kept, ['attribute:t-capacity', 'value:t-family/red'])
    assert.isNotNull(await Attribute.findBy('slug', 't-capacity'))
    assert.isNotNull(await findValue('t-family', 'red'))
    assert.lengthOf(await ProductAttribute.query().where('productId', product.id), 2)
    // L'attribut gardé est détaché de sa catégorie.
    assert.lengthOf(
      await CategoryAttribute.query()
        .where('categoryId', category.id)
        .where('attributeId', capacity.id),
      0
    )
  })

  test('une famille dont dépend une nuance n’est pas retirée', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const wanted = referential(category.slug)
    await referentialService.apply(wanted, AUTHORITATIVE)

    const diff = await referentialService.apply(
      {
        ...wanted,
        attributes: wanted.attributes.map((item) =>
          item.slug === 't-family' ? { ...item, values: [value('red', { position: 1 })] } : item
        ),
      },
      AUTHORITATIVE
    )

    assert.deepEqual(diff.kept, ['value:t-family/blue'])
    assert.isNotNull(await findValue('t-family', 'blue'))
  })

  test('mode bootstrap : crée ce qui manque en `admin`, n’écrase ni ne retire rien', async ({
    assert,
  }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const family = await Attribute.create({
      slug: 't-family',
      type: 'enum',
      isMultiple: false,
      managedBy: 'spec',
    })
    const legacy = await Attribute.create({ slug: 't-legacy', type: 'boolean', managedBy: 'spec' })

    const diff = await referentialService.apply(referential(category.slug), { mode: 'bootstrap' })

    await family.refresh()
    const capacity = await Attribute.findByOrFail('slug', 't-capacity')
    const blue = await findValue('t-family', 'blue')
    assert.isFalse(family.isMultiple)
    assert.equal(capacity.managedBy, 'admin')
    assert.equal(blue?.managedBy, 'admin')
    assert.isNotNull(await Attribute.find(legacy.id))
    assert.deepEqual(diff.attributesToRemove, [])
    assert.sameMembers(
      diff.attributesToSave.map((item) => item.slug),
      ['t-shade', 't-capacity']
    )
  })

  test('après une écriture, le cache des attributs est rechargé', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const referenceData = await app.container.make(ReferenceDataService)
    const before = await referenceData.attributes()

    await referentialService.apply(referential(category.slug), AUTHORITATIVE)

    const after = await referenceData.attributes()
    const slugs = [...after.values()].map((item) => item.slug)
    assert.isFalse([...before.values()].some((item) => item.slug === 't-family'))
    assert.includeMembers(slugs, ['t-family', 't-shade', 't-capacity'])
  })

  test('une erreur en cours de passage n’écrit rien (une transaction)', async ({ assert }) => {
    const category = await CategoryFactory.create()
    const referentialService = await service()
    const wanted = referential(category.slug)
    const broken: Referential = {
      ...wanted,
      links: [...wanted.links, link(category.slug, 't-attribut-absent')],
    }

    await assert.rejects(() => referentialService.apply(broken, AUTHORITATIVE))

    assert.isNull(await Attribute.findBy('slug', 't-family'))
  })

  test('sync charge le référentiel de la portée demandée', async ({ assert }) => {
    const referentialService = await service()

    const reviewed = await referentialService.sync({ scope: 'reviewed', mode: 'authoritative' })

    // Référentiel d'aujourd'hui (14) + `size`, seul attribut des classeurs validé.
    assert.lengthOf(reviewed.attributesToSave, 15)
    assert.isNotNull(await Attribute.findBy('slug', 'ink-type'))
    assert.isNotNull(await Attribute.findBy('slug', 'size'))
    assert.isNull(await Attribute.findBy('slug', 'taille-couvre-chef'))
  })
})
