import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import CatalogueFacetsService from '#services/catalogue_facets_service'
import { ProductAttributeValueInvalidException } from '#exceptions/catalogue_errors'
import { COMMON_FILTER_ATTRIBUTE_SLUGS } from '#shared/types/catalogue_filters'
import {
  isValidScalarValue,
  scalarValueField,
  scalarValueOf,
  type ScalarAttributeType,
  type ScalarValueField,
} from '#shared/helpers/product_attributes'
import {
  missingAttributeLabels,
  missingRequiredFromFacets,
  presentAttributeIds,
} from '#shared/helpers/product_quality'
import type { RequiredFacetInput } from '#shared/types/product_quality'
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
    const inCategory = categoryId === null ? [] : await this.facets.resolveForCategory(categoryId)
    const common = await Attribute.query()
      .whereIn('slug', [...COMMON_FILTER_ATTRIBUTE_SLUGS])
      .select('id')
    return new Set([
      ...inCategory.map((facet) => facet.attributeId),
      ...common.map((attribute) => attribute.id),
    ])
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
   * Caractéristiques obligatoires de la catégorie (ou d'un ancêtre) que le
   * produit ne renseigne pas, par leur nom traduit (slug à défaut). Alerte
   * qualité non bloquante : la publication n'en dépend pas. `categoryFacets` :
   * facettes déjà résolues pour **la catégorie du produit** (évite de les
   * résoudre deux fois) ; absentes, elles sont résolues ici.
   */
  async missingRequiredLabels(
    product: Product,
    locale: Locale,
    categoryFacets?: readonly RequiredFacetInput[]
  ): Promise<string[]> {
    const facets =
      categoryFacets ?? (await this.facets.resolveForCategory(product.categoryId, locale))
    const present = await this.presentAttributeIds(product)
    return missingAttributeLabels(missingRequiredFromFacets(facets, present))
  }

  /**
   * Attributs renseignés sur le produit : lus des relations préchargées par
   * `findOwned` (valeurs de liste + scalaires) quand elles le sont, sinon en
   * une requête sur `product_attributes`.
   */
  private async presentAttributeIds(product: Product): Promise<Set<number>> {
    const preloaded = product.$preloaded
    if (preloaded.attributeValues && preloaded.productAttributes) {
      return presentAttributeIds(product.attributeValues, product.productAttributes)
    }
    const rows = await ProductAttribute.query().where('productId', product.id).select('attributeId')
    return presentAttributeIds(rows)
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
