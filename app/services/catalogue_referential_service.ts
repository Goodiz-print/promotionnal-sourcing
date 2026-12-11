import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import catalogueConfig from '#config/catalogue'
import { wantedReferential } from '#database/data/catalogue/spec/referential'
import Attribute from '#models/attribute'
import AttributeTranslation from '#models/attribute_translation'
import AttributeValue from '#models/attribute_value'
import AttributeValueTranslation from '#models/attribute_value_translation'
import Category from '#models/category'
import CategoryAttribute from '#models/category_attribute'
import CategoryAttributeRange from '#models/category_attribute_range'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import ReferenceDataService from '#services/reference_data_service'
import { sequentially } from '#shared/helpers/async'
import {
  diffReferential,
  isReferentialDiffEmpty,
  referentialAttributeFields,
  referentialValueKey,
} from '#shared/helpers/catalogue_referential_diff'
import type {
  Referential,
  ReferentialAttribute,
  ReferentialDiff,
  ReferentialLink,
  ReferentialOptions,
  ReferentialUsage,
  ReferentialValue,
} from '#shared/types/catalogue_spec'
import type { ContentLocale } from '#shared/types/i18n'

/** Ce que la base contient au début d'un passage. */
interface ReferentialState {
  current: Referential
  usage: ReferentialUsage
  categorySlugs: Set<string>
}

/**
 * Charge le référentiel des attributs (classeurs du catalogue) dans la base,
 * **par écart** : seules les lignes qui manquent ou diffèrent sont écrites, dans
 * une transaction ; un second passage n'écrit rien. **Sans perte** : un attribut
 * ou une valeur encore portés par un produit ne sont jamais supprimés.
 * Voir `docs/catalogue-filters.md`.
 */
@inject()
export default class CatalogueReferentialService {
  constructor(
    private referenceData: ReferenceDataService,
    private cache: ReferenceDataCache
  ) {}

  /** Aligne la base sur le référentiel voulu et rend l'écart qui a été écrit. */
  async sync(
    options: ReferentialOptions = catalogueConfig.referential,
    client: QueryClientContract = db.connection()
  ): Promise<ReferentialDiff> {
    return this.apply(wantedReferential(options.scope), options, client)
  }

  /** Aligne la base sur `wanted` (les liens d'une catégorie inconnue sont ignorés). */
  async apply(
    wanted: Referential,
    options: Pick<ReferentialOptions, 'mode'>,
    client: QueryClientContract = db.connection()
  ): Promise<ReferentialDiff> {
    const diff = await client.transaction(async (trx) => {
      const state = await this.readState(trx)
      const links = wanted.links.filter((link) => state.categorySlugs.has(link.categorySlug))
      const pending = diffReferential({
        wanted: { attributes: wanted.attributes, links },
        current: state.current,
        usage: state.usage,
        mode: options.mode,
      })
      await this.write(pending, trx)
      return pending
    })
    await this.afterWrite(diff)
    return diff
  }

  /** Journalise ce qui a été gardé et signale le changement aux caches de tous les process. */
  private async afterWrite(diff: ReferentialDiff): Promise<void> {
    if (diff.kept.length > 0) {
      logger.warn({ kept: diff.kept }, 'catalogue referential: rows still used by products kept')
    }
    if (isReferentialDiffEmpty(diff)) return
    this.referenceData.invalidate('attributes', 'attributeValues')
    await this.cache.flush()
  }

  private async readState(client: QueryClientContract): Promise<ReferentialState> {
    const attributes = await Attribute.query({ client })
      .preload('translations')
      .preload('values', (values) => values.preload('translations').orderBy('position'))
      .orderBy('id')
    const categories = await Category.query({ client }).select('id', 'slug')
    const links = await CategoryAttribute.query({ client }).preload('ranges', (ranges) =>
      ranges.orderBy('position')
    )
    const valueKeys = this.valueKeysById(attributes)
    return {
      current: {
        attributes: attributes.map((attribute) => this.toAttribute(attribute, valueKeys)),
        links: this.toLinks(links, { attributes, categories }),
      },
      usage: await this.readUsage(client, attributes, valueKeys),
      categorySlugs: new Set(categories.map((category) => category.slug)),
    }
  }

  private valueKeysById(attributes: Attribute[]): Map<number, string> {
    return new Map(
      attributes.flatMap((attribute) =>
        attribute.values.map((value) => [value.id, referentialValueKey(attribute.slug, value.slug)])
      )
    )
  }

  /** Attributs et valeurs portés par un produit ou une déclinaison, ou parents d'une valeur. */
  private async readUsage(
    client: QueryClientContract,
    attributes: Attribute[],
    valueKeys: Map<number, string>
  ): Promise<ReferentialUsage> {
    const productRows = await client
      .from('product_attributes')
      .distinct('attribute_id', 'attribute_value_id')
    const variantRows = await client
      .from('product_variant_attributes')
      .distinct('attribute_id', 'attribute_value_id')
    const rows = [...productRows, ...variantRows]
    const slugById = new Map(attributes.map((attribute) => [attribute.id, attribute.slug]))
    const parentIds = attributes.flatMap((a) => a.values.map((value) => value.parentValueId))
    const usedValueIds = [...rows.map((row) => row.attribute_value_id), ...parentIds]
    return {
      attributeSlugs: new Set(rows.flatMap((row) => slugById.get(row.attribute_id) ?? [])),
      valueKeys: new Set(usedValueIds.flatMap((id) => valueKeys.get(id) ?? [])),
    }
  }

  private toAttribute(attribute: Attribute, valueKeys: Map<number, string>): ReferentialAttribute {
    return {
      slug: attribute.slug,
      type: attribute.type,
      names: Object.fromEntries(attribute.translations.map((t) => [t.locale, t.name])),
      unit: attribute.unit,
      isFilterable: attribute.isFilterable,
      isMultiple: attribute.isMultiple,
      filterMode: attribute.filterMode,
      isVariantAxis: attribute.isVariantAxis,
      managedBy: attribute.managedBy,
      values: attribute.values.map((value) => this.toValue(value, valueKeys)),
    }
  }

  private toValue(value: AttributeValue, valueKeys: Map<number, string>): ReferentialValue {
    return {
      slug: value.slug,
      labels: Object.fromEntries(value.translations.map((t) => [t.locale, t.label])),
      position: value.position,
      synonyms: value.synonyms ?? [],
      hex: value.hex,
      parentKey: value.parentValueId === null ? null : (valueKeys.get(value.parentValueId) ?? null),
      managedBy: value.managedBy,
    }
  }

  private toLinks(
    links: CategoryAttribute[],
    known: { attributes: Attribute[]; categories: Category[] }
  ): ReferentialLink[] {
    const attributeSlugs = new Map(known.attributes.map((a) => [a.id, a.slug]))
    const categorySlugs = new Map(known.categories.map((c) => [c.id, c.slug]))
    return links.map((link) => ({
      categorySlug: categorySlugs.get(link.categoryId) ?? '',
      attributeSlug: attributeSlugs.get(link.attributeId) ?? '',
      isRequiredForPublication: link.isRequiredForPublication,
      isFilter: link.isFilter,
      isDefaultVisible: link.isDefaultVisible,
      position: link.position,
      ranges: link.ranges.map((range) => ({
        minValue: range.minValue === null ? null : Number(range.minValue),
        maxValue: range.maxValue === null ? null : Number(range.maxValue),
      })),
      managedBy: link.managedBy,
    }))
  }

  /** Écrit l'écart, dans l'ordre des dépendances ; une seule connexion, donc en série. */
  private async write(diff: ReferentialDiff, client: QueryClientContract): Promise<void> {
    await sequentially(diff.attributesToSave, (attribute) => this.saveAttribute(attribute, client))
    // Les valeurs sans parent d'abord : une nuance a besoin de l'id de sa famille.
    const values = [...diff.valuesToSave].sort(
      (a, b) => Number(a.value.parentKey !== null) - Number(b.value.parentKey !== null)
    )
    await sequentially(values, (entry) => this.saveValue(entry, client))
    await sequentially(diff.linksToSave, (link) => this.saveLink(link, client))
    await sequentially(diff.linksToRemove, async (link) => {
      const pivot = await this.findLink(link, client)
      await pivot?.delete()
    })
    await sequentially(diff.valuesToRemove, async ({ attributeSlug, valueSlug }) => {
      const value = await this.findValue(referentialValueKey(attributeSlug, valueSlug), client)
      await value?.delete()
    })
    await Attribute.query({ client }).whereIn('slug', diff.attributesToRemove).delete()
  }

  private async saveAttribute(
    attribute: ReferentialAttribute,
    client: QueryClientContract
  ): Promise<void> {
    const { slug, names, ...fields } = referentialAttributeFields(attribute)
    const saved = await Attribute.updateOrCreate({ slug }, fields, { client })
    await sequentially(Object.entries(names), ([locale, name]) =>
      AttributeTranslation.updateOrCreate(
        { attributeId: saved.id, locale: locale as ContentLocale },
        { name },
        { client }
      )
    )
  }

  private async saveValue(
    entry: { attributeSlug: string; value: ReferentialValue },
    client: QueryClientContract
  ): Promise<void> {
    const { slug, labels, parentKey, ...fields } = entry.value
    const attribute = await Attribute.query({ client })
      .where('slug', entry.attributeSlug)
      .firstOrFail()
    const parent = parentKey === null ? null : await this.findValue(parentKey, client)
    const saved = await AttributeValue.updateOrCreate(
      { attributeId: attribute.id, slug },
      { ...fields, value: slug, parentValueId: parent?.id ?? null },
      { client }
    )
    await sequentially(Object.entries(labels), ([locale, label]) =>
      AttributeValueTranslation.updateOrCreate(
        { attributeValueId: saved.id, locale: locale as ContentLocale },
        { label },
        { client }
      )
    )
  }

  private async saveLink(link: ReferentialLink, client: QueryClientContract): Promise<void> {
    const { categorySlug, attributeSlug, ranges, ...fields } = link
    const category = await Category.query({ client }).where('slug', categorySlug).firstOrFail()
    const attribute = await Attribute.query({ client }).where('slug', attributeSlug).firstOrFail()
    const pivot = await CategoryAttribute.updateOrCreate(
      { categoryId: category.id, attributeId: attribute.id },
      fields,
      { client }
    )
    await CategoryAttributeRange.query({ client }).where('categoryAttributeId', pivot.id).delete()
    await sequentially(ranges, (range, position) =>
      CategoryAttributeRange.create(
        {
          categoryAttributeId: pivot.id,
          minValue: range.minValue === null ? null : String(range.minValue),
          maxValue: range.maxValue === null ? null : String(range.maxValue),
          position,
        },
        { client }
      )
    )
  }

  private findLink(
    link: { categorySlug: string; attributeSlug: string },
    client: QueryClientContract
  ): Promise<CategoryAttribute | null> {
    return CategoryAttribute.query({ client })
      .whereHas('category', (category) => category.where('slug', link.categorySlug))
      .whereHas('attribute', (attribute) => attribute.where('slug', link.attributeSlug))
      .first()
  }

  /** Valeur désignée par sa clé `<attribut>/<valeur>` (un slug d'attribut ne contient pas de `/`). */
  private findValue(key: string, client: QueryClientContract): Promise<AttributeValue | null> {
    const [attributeSlug, ...rest] = key.split('/')
    return AttributeValue.query({ client })
      .where('slug', rest.join('/'))
      .whereHas('attribute', (attribute) => attribute.where('slug', attributeSlug))
      .first()
  }
}
