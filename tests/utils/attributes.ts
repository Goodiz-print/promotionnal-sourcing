import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import type Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import AttributeValueTranslation from '#models/attribute_value_translation'

/**
 * Attribut de test avec son nom français (langue source), requis pour passer
 * par `AttributeService.update`. `attributes` surcharge les colonnes de la
 * factory (type, `managedBy`, réglages de filtre).
 */
export async function createNamedAttribute(
  name: string,
  attributes: Partial<Attribute> = {}
): Promise<Attribute> {
  const attribute = await AttributeFactory.merge(attributes).create()
  await attribute.related('translations').create({ locale: 'fr', name, isAuto: false })
  return attribute
}

/**
 * Valeurs d'un attribut créées dans l'ordre donné, une par slug, avec leur
 * libellé français (le slug). `position` : rang de départ de chaque valeur, par
 * défaut `0` partout (état d'un attribut jamais ordonné).
 */
export async function createValues(
  attribute: Attribute,
  slugs: readonly string[],
  position: (index: number) => number = () => 0
): Promise<AttributeValue[]> {
  // `createMany` écrit ligne après ligne : une seule connexion par test.
  const values = await AttributeValueFactory.merge(
    slugs.map((slug, index) => ({
      attributeId: attribute.id,
      slug,
      value: slug,
      position: position(index),
    }))
  ).createMany(slugs.length)
  await AttributeValueTranslation.createMany(
    values.map((value) => ({
      attributeValueId: value.id,
      locale: 'fr' as const,
      label: value.slug,
      isAuto: false,
    }))
  )
  return values
}

/** Slugs des valeurs d'un attribut dans l'ordre d'affichage (`position` puis `slug`). */
export async function valueOrder(attribute: Attribute): Promise<string[]> {
  const values = await AttributeValue.query()
    .where('attributeId', attribute.id)
    .orderBy('position')
    .orderBy('slug')
  return values.map((value) => value.slug)
}
