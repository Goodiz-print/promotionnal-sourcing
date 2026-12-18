import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import CatalogueFacetsService from '#services/catalogue_facets_service'
import { ProductAttributeValueInvalidException } from '#exceptions/catalogue_errors'
import { COMMON_FILTER_ATTRIBUTE_SLUGS } from '#shared/types/catalogue_filters'
import { sortedByReference } from '#shared/helpers/collections'
import {
  isValidScalarValue,
  scalarValueField,
  scalarValueOf,
  type ScalarAttributeType,
  type ScalarValueField,
} from '#shared/helpers/product_attributes'
import type { Locale } from '#shared/types/i18n'
import type {
  ProductAttributesInput,
  ProductFeedAttributeRow,
  ProductScalarAttributeInput,
} from '#shared/types/product'

/** Ligne de `product_attributes` prête à écrire pour une saisie scalaire. */
interface ScalarRow {
  attributeId: number
  valueNumber: string | null
  valueBoolean: boolean | null
  valueString: string | null
}

/**
 * Écriture des valeurs d'attributs portées par un produit (ADR 0009).
 *
 * Deux origines, deux règles :
 * - **saisie** (`manual`, formulaire fournisseur) : remplace tout ce que le
 *   produit porte pour les attributs autorisés par sa catégorie (et les
 *   attributs communs). Un attribut hors de la catégorie est ignoré.
 * - **flux** (`feed`, import) : remplace seulement les lignes `feed`, et ne
 *   recouvre jamais un attribut déjà saisi à la main.
 */
@inject()
export default class ProductAttributeService {
  constructor(protected facets: CatalogueFacetsService) {}

  /**
   * Attributs qu'un produit de cette catégorie peut porter : ceux de la
   * catégorie et de ses ancêtres, plus les attributs communs (couleur, nuance,
   * matière) disponibles sans catégorie.
   */
  async allowedAttributeIds(categoryId: number | null): Promise<Set<number>> {
    return new Set(await this.orderedAllowedAttributeIds(categoryId))
  }

  /**
   * Mêmes attributs, dans l'ordre d'affichage : les communs d'abord (ordre du
   * registre des filtres communs), puis ceux de la catégorie (ordre du classeur).
   */
  private async orderedAllowedAttributeIds(categoryId: number | null): Promise<number[]> {
    const inCategory = categoryId === null ? [] : await this.facets.resolveForCategory(categoryId)
    const common = await Attribute.query()
      .whereIn('slug', [...COMMON_FILTER_ATTRIBUTE_SLUGS])
      .select('id', 'slug')
    const orderedCommon = sortedByReference(common, (attribute) => attribute.slug, [
      ...COMMON_FILTER_ATTRIBUTE_SLUGS,
    ])
    return [
      ...orderedCommon.map((attribute) => attribute.id),
      ...inCategory.map((facet) => facet.attributeId),
    ]
  }

  /**
   * Champs du formulaire pour une catégorie : attributs de la catégorie et de
   * ses ancêtres, dans l'ordre du classeur, avec leurs valeurs et leur type.
   */
  categoryFacets(categoryId: number | null, locale: Locale) {
    if (categoryId === null) return Promise.resolve([])
    return this.facets.resolveForCategory(categoryId, locale)
  }

  /**
   * Axes de déclinaison proposés sur chaque ligne de variante : attributs
   * `is_variant_axis` que le produit peut porter (les communs couleur / nuance,
   * puis ceux de sa catégorie et de ses ancêtres dans l'ordre du classeur), avec
   * leurs valeurs.
   */
  async variantAxes(categoryId: number | null): Promise<Attribute[]> {
    const ordered = await this.orderedAllowedAttributeIds(categoryId)
    const axes = await Attribute.query()
      .where('isVariantAxis', true)
      .whereIn('id', ordered)
      .preload('translations')
      .preload('values', (values) => values.preload('translations').orderBy('slug'))
    return sortedByReference(axes, (axis) => axis.id, ordered)
  }

  /**
   * Remplace la saisie manuelle du produit pour les attributs autorisés. À
   * appeler dans la transaction qui sauvegarde le produit.
   */
  async replaceManual(
    trx: TransactionClientContract,
    product: Product,
    input: ProductAttributesInput
  ): Promise<void> {
    const allowed = await this.allowedAttributeIds(product.categoryId)
    const values = await this.allowedValues(trx, input.valueIds, allowed)
    const scalars = await this.scalarRows(trx, input.scalars, allowed)

    await ProductAttribute.query({ client: trx })
      .where('productId', product.id)
      .whereIn('attributeId', [...allowed])
      .delete()

    const rows = [
      ...values.map((value) => ({
        productId: product.id,
        attributeId: value.attributeId,
        attributeValueId: value.id,
        source: 'manual' as const,
      })),
      ...scalars.map((scalar) => ({
        productId: product.id,
        attributeValueId: null,
        source: 'manual' as const,
        ...scalar,
      })),
    ]
    if (rows.length > 0) await ProductAttribute.createMany(rows, { client: trx })
  }

  /**
   * Remplace les valeurs de liste venues d'un flux. Un attribut déjà saisi à la
   * main (ligne `manual`) n'est pas recouvert : la saisie prime sur le flux.
   */
  async replaceFromFeed(
    trx: TransactionClientContract,
    product: Product,
    rows: ProductFeedAttributeRow[]
  ): Promise<void> {
    await ProductAttribute.query({ client: trx })
      .where('productId', product.id)
      .where('source', 'feed')
      .delete()

    const manual = await ProductAttribute.query({ client: trx })
      .where('productId', product.id)
      .where('source', 'manual')
      .select('attributeId')
    const manualAttributeIds = new Set(manual.map((row) => row.attributeId))
    const kept = rows.filter((row) => !manualAttributeIds.has(row.attributeId))

    if (kept.length === 0) return
    await ProductAttribute.createMany(
      kept.map((row) => ({
        productId: product.id,
        attributeId: row.attributeId,
        attributeValueId: row.attributeValueId,
        source: 'feed' as const,
      })),
      { client: trx }
    )
  }

  /** Valeurs de liste demandées qui appartiennent à un attribut autorisé. */
  private async allowedValues(
    trx: TransactionClientContract,
    valueIds: number[],
    allowed: Set<number>
  ): Promise<AttributeValue[]> {
    if (valueIds.length === 0) return []
    const values = await AttributeValue.query({ client: trx })
      .whereIn('id', [...new Set(valueIds)])
      .select('id', 'attributeId')
    return values.filter((value) => allowed.has(value.attributeId))
  }

  /**
   * Lignes scalaires à écrire : attributs autorisés, de type nombre / oui-non /
   * texte, avec une valeur. Une valeur hors type lève une erreur ; une liste ou
   * un attribut inconnu est ignoré.
   */
  private async scalarRows(
    trx: TransactionClientContract,
    inputs: ProductScalarAttributeInput[],
    allowed: Set<number>
  ): Promise<ScalarRow[]> {
    const candidates = inputs.filter((input) => allowed.has(input.attributeId))
    if (candidates.length === 0) return []

    const attributes = await Attribute.query({ client: trx })
      .whereIn('id', [...new Set(candidates.map((input) => input.attributeId))])
      .select('id', 'type')
    const typeById = new Map(attributes.map((attribute) => [attribute.id, attribute.type]))

    return candidates.flatMap((input) => {
      const type = typeById.get(input.attributeId)
      const field = type === undefined ? null : scalarValueField(type)
      if (type === undefined || field === null) return []
      const scalarType = type as ScalarAttributeType
      const value = scalarValueOf(scalarType, input)
      if (value === null) return []
      if (!isValidScalarValue(scalarType, value)) {
        throw new ProductAttributeValueInvalidException()
      }
      return [{ attributeId: input.attributeId, ...scalarColumns(field, value) }]
    })
  }
}

/**
 * Colonnes scalaires d'une ligne : seule celle du type de l'attribut est
 * renseignée, les deux autres restent `null`. `value_number` est un décimal
 * (écrit en chaîne).
 */
function scalarColumns(
  field: ScalarValueField,
  value: number | boolean | string
): Omit<ScalarRow, 'attributeId'> {
  return {
    valueNumber: field === 'valueNumber' ? String(value) : null,
    valueBoolean: field === 'valueBoolean' ? Boolean(value) : null,
    valueString: field === 'valueString' ? String(value) : null,
  }
}
