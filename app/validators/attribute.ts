import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import {
  ATTRIBUTE_DATA_TYPES,
  ATTRIBUTE_FILTER_MODES,
  ATTRIBUTE_VALUE_MOVE_DIRECTIONS,
  type AttributeValidationMeta,
} from '#shared/types/attribute'
import { isListSettingAllowed } from '#shared/helpers/attribute_settings'
import { CONTENT_LOCALES } from '#shared/types/i18n'
import { perContentLocale } from '#validators/localized_content'

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Nom localisé d'une facette (fabrique : un nœud VineJS neuf par appel).
 */
const localizedName = () => vine.object({ name: vine.string().minLength(2).maxLength(255).trim() })

const partialLocalizedName = () =>
  vine.object({ name: vine.string().minLength(2).maxLength(255).trim().optional() })

const localizedLabel = () =>
  vine.object({ label: vine.string().minLength(1).maxLength(255).trim() })

const partialLocalizedLabel = () =>
  vine.object({ label: vine.string().minLength(1).maxLength(255).trim().optional() })

/**
 * « Liste multiple » et le mode de filtre ET n'ont de sens que pour une liste
 * de valeurs (ADR 0009). Le type vient de la saisie à la création (champ voisin)
 * et du contexte à la mise à jour (`meta.attributeType`, le type étant figé).
 * Message traduit : `validator.shared.messages.listAttributeOnly`.
 */
const listAttributeOnly = vine.createRule(
  (value: unknown, _options: undefined, field: FieldContext) => {
    const meta = field.meta as Partial<AttributeValidationMeta>
    const type = meta.attributeType ?? (field.parent as { type?: unknown }).type
    if (isListSettingAllowed(type, value)) return
    field.report(
      'The {{ field }} setting only applies to a list of values',
      'listAttributeOnly',
      field
    )
  }
)

/** Réglages de filtre communs à la création et à la mise à jour (nœuds neufs à chaque appel). */
const filterSettings = () => ({
  isMultiple: vine.boolean().use(listAttributeOnly()).optional(),
  filterMode: vine.enum(ATTRIBUTE_FILTER_MODES).use(listAttributeOnly()).optional(),
  isVariantAxis: vine.boolean().optional(),
})

/**
 * Création d'une facette : slug unique, type et langue source. Seule la
 * traduction de la langue source est requise (contrôlé par le service).
 */
export const createAttributeValidator = vine.create({
  slug: vine
    .string()
    .maxLength(255)
    .regex(slugRegex)
    .unique({ table: 'attributes', column: 'slug' }),
  type: vine.enum(ATTRIBUTE_DATA_TYPES),
  unit: vine.string().maxLength(30).trim().optional().nullable(),
  isFilterable: vine.boolean().optional(),
  ...filterSettings(),
  sourceLocale: vine.enum(CONTENT_LOCALES),
  translations: vine.object(perContentLocale(localizedName)),
})

/**
 * Mise à jour partielle. Le slug et le type ne sont pas modifiables : les
 * produits, les filtres et les URLs du catalogue s'appuient dessus. Le type de
 * l'attribut édité est passé en `meta` pour contrôler les réglages de filtre.
 */
export const updateAttributeValidator = vine.withMetaData<AttributeValidationMeta>().create({
  unit: vine.string().maxLength(30).trim().optional().nullable(),
  isFilterable: vine.boolean().optional(),
  ...filterSettings(),
  sourceLocale: vine.enum(CONTENT_LOCALES).optional(),
  translations: vine.object(perContentLocale(partialLocalizedName)).optional(),
})

export const createAttributeValueValidator = vine.create({
  slug: vine.string().maxLength(255).regex(slugRegex),
  sourceLocale: vine.enum(CONTENT_LOCALES),
  synonyms: vine.array(vine.string().maxLength(100)).optional(),
  translations: vine.object(perContentLocale(localizedLabel)),
})

export const updateAttributeValueValidator = vine.create({
  sourceLocale: vine.enum(CONTENT_LOCALES).optional(),
  synonyms: vine.array(vine.string().maxLength(100)).optional(),
  translations: vine.object(perContentLocale(partialLocalizedLabel)).optional(),
})

/** Déplacement d'une valeur d'un cran dans l'ordre d'affichage de son attribut. */
export const moveAttributeValueValidator = vine.create({
  direction: vine.enum(ATTRIBUTE_VALUE_MOVE_DIRECTIONS),
})
