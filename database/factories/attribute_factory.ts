import factory from '@adonisjs/lucid/factories'
import Attribute from '#models/attribute'
import type {
  AttributeDataType,
  AttributeFilterMode,
  CatalogueManager,
} from '#shared/types/attribute'
import type { TranslationLocale } from '#shared/types/i18n'

/**
 * Attribut (facette) de test. `slug` aléatoire (unique) ; le nom affichable vit
 * dans `attribute_translations`. Liste simple en OU par défaut ; les états
 * couvrent les autres natures de filtre (ADR 0009).
 */
export const AttributeFactory = factory
  .define(Attribute, ({ faker }) => ({
    slug: `attr-${faker.string.alphanumeric({ length: 10, casing: 'lower' })}`,
    type: 'enum' as AttributeDataType,
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any' as AttributeFilterMode,
    isVariantAxis: false,
    managedBy: 'admin' as CatalogueManager,
    sourceLocale: 'fr' as TranslationLocale,
  }))
  .state('number', (attribute) => {
    attribute.type = 'number'
  })
  .state('boolean', (attribute) => {
    attribute.type = 'boolean'
  })
  .state('multipleAll', (attribute) => {
    attribute.isMultiple = true
    attribute.filterMode = 'all'
  })
  .state('spec', (attribute) => {
    attribute.managedBy = 'spec'
  })
  .build()
