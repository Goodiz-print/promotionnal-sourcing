import factory from '@adonisjs/lucid/factories'
import AttributeValue from '#models/attribute_value'
import type { CatalogueManager } from '#shared/types/attribute'
import type { TranslationLocale } from '#shared/types/i18n'

/**
 * Valeur d'attribut de test. `attributeId` est à fournir par l'appelant
 * (`.merge({ attributeId })`) ; `value` reprend le slug, comme à la création
 * par l'admin.
 */
export const AttributeValueFactory = factory
  .define(AttributeValue, ({ faker }) => {
    const slug = `val-${faker.string.alphanumeric({ length: 10, casing: 'lower' })}`
    return {
      slug,
      value: slug,
      synonyms: [] as string[],
      hex: null,
      parentValueId: null,
      position: 0,
      managedBy: 'admin' as CatalogueManager,
      sourceLocale: 'fr' as TranslationLocale,
    }
  })
  .build()
