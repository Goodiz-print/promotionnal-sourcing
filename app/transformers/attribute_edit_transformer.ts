import type Attribute from '#models/attribute'
import type AttributeValue from '#models/attribute_value'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { CONTENT_LOCALES, type ContentLocale } from '#shared/types/i18n'
import type {
  AttributeDataType,
  AttributeEditType,
  AttributeValueEditType,
} from '#shared/types/attribute'

/**
 * Formate une facette pour le formulaire d'édition : une entrée de nom par
 * langue de contenu (chaîne vide si absente) et ses valeurs, dont seul le
 * libellé de la langue source est exposé pour l'édition en ligne.
 */
export default class AttributeEditTransformer extends BaseTransformer<Attribute> {
  toObject(): AttributeEditType {
    return {
      id: this.resource.id,
      slug: this.resource.slug,
      type: this.resource.type as AttributeDataType,
      unit: this.resource.unit,
      isFilterable: this.resource.isFilterable,
      isMultiple: this.resource.isMultiple,
      filterMode: this.resource.filterMode,
      isVariantAxis: this.resource.isVariantAxis,
      managedBy: this.resource.managedBy,
      sourceLocale: this.resource.sourceLocale as ContentLocale,
      translations: this.translations(),
      values: this.resource.values.map((value) => this.value(value)),
    }
  }

  /** Lit l'état du transformer (traductions de la ressource) : reste une méthode privée. */
  private translations(): AttributeEditType['translations'] {
    const entries = CONTENT_LOCALES.map((locale) => {
      const translation = this.resource.translations.find((row) => row.locale === locale)
      return [locale, { name: translation?.name ?? '', isAuto: translation?.isAuto ?? false }]
    })
    return Object.fromEntries(entries) as AttributeEditType['translations']
  }

  private value(value: AttributeValue): AttributeValueEditType {
    return {
      id: value.id,
      slug: value.slug,
      sourceLocale: value.sourceLocale as ContentLocale,
      label: value.translations.find((row) => row.locale === value.sourceLocale)?.label ?? '',
      synonyms: value.synonyms ?? [],
      position: value.position,
      managedBy: value.managedBy,
      productsCount: Number(value.$extras.products_count ?? 0),
    }
  }
}
