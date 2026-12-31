import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import ProductImage from '#models/product_image'
import ProductPriceTier from '#models/product_price_tier'
import ProductVariant from '#models/product_variant'
import ProductVariantAttribute from '#models/product_variant_attribute'
import { invalidVariantInput } from '#exceptions/catalogue_errors'
import { pickDefined } from '#shared/helpers/collections'
import {
  hasSeveralValuesPerAttribute,
  variantAxisValueRefs,
} from '#shared/helpers/product_variants'
import { earliestDate, isoDate } from '#shared/helpers/supplier_feed'
import type Product from '#models/product'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  ProductPriceTierInput,
  ProductVariantInput,
  VariantAttributeValueRef,
  VariantAttributesSync,
} from '#shared/types/product'

/**
 * Variantes et paliers de prix d'un produit. Appelé par `SupplierProductService`
 * **dans la transaction du produit** : toute incohérence (SKU en double, palier
 * dupliqué…) lève une erreur de validation qui annule l'ensemble.
 *
 * Sémantique « remplace l'ensemble » : `undefined` = inchangé ; un tableau (même
 * vide) devient l'état cible. Les variantes sont rapprochées par SKU, les
 * paliers sont réécrits.
 */
@inject()
export default class ProductVariantService {
  /**
   * Applique variantes puis paliers, puis recalcule les champs dénormalisés du
   * produit : fourchette de prix (`price_min`/`price_max`) et, quand les
   * variantes changent, fin de validité des prix (`price_valid_until`).
   */
  async sync(
    trx: TransactionClientContract,
    product: Product,
    variants: ProductVariantInput[] | undefined,
    priceTiers: ProductPriceTierInput[] | undefined
  ): Promise<void> {
    if (variants !== undefined) {
      await this.syncVariants(trx, product, variants)
      await this.refreshPriceValidity(trx, product)
    }
    if (priceTiers !== undefined) await this.syncPriceTiers(trx, product, priceTiers)
    if (variants !== undefined || priceTiers !== undefined) {
      await this.refreshPriceRange(trx, product)
    }
  }

  /**
   * Variantes par SKU : mise à jour des existantes, création des nouvelles,
   * suppression des absentes (leurs paliers partent en cascade).
   */
  private async syncVariants(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductVariantInput[]
  ): Promise<void> {
    const seen = new Set<string>()
    inputs.forEach((input, index) => {
      if (seen.has(input.sku)) {
        throw invalidVariantInput(`variants.${index}.sku`, 'Duplicate SKU', 'unique')
      }
      seen.add(input.sku)
    })

    await this.assertImagesBelong(trx, product, inputs)

    const existing = await ProductVariant.query({ client: trx }).where('productId', product.id)
    const bySku = new Map(existing.map((variant) => [variant.sku, variant]))

    const kept = new Set<number>()
    for (const [index, input] of inputs.entries()) {
      let variant = bySku.get(input.sku)
      if (variant) {
        variant.useTransaction(trx)
        variant.merge({
          isActive: input.isActive ?? variant.isActive,
          imageId: input.imageId === undefined ? variant.imageId : input.imageId,
          gtin: input.gtin === undefined ? variant.gtin : input.gtin,
          // Stock (plan L98) : `undefined` = inchangé, comme `gtin`.
          stockQuantity:
            input.stockQuantity === undefined ? variant.stockQuantity : input.stockQuantity,
          stockStatus: input.stockStatus === undefined ? variant.stockStatus : input.stockStatus,
          ...this.feedColumns(input),
        })
        await variant.save()
      } else {
        variant = await ProductVariant.create(
          {
            productId: product.id,
            sku: input.sku,
            isActive: input.isActive ?? true,
            imageId: input.imageId ?? null,
            gtin: input.gtin ?? null,
            // Stock (plan L98) : absent = inconnu (`null`).
            stockQuantity: input.stockQuantity ?? null,
            stockStatus: input.stockStatus ?? null,
            ...this.feedColumns(input),
          },
          { client: trx }
        )
      }
      kept.add(variant.id)
      if (input.attributeValueIds !== undefined) {
        await this.syncAttributes(trx, variant, { index, valueIds: input.attributeValueIds })
      }
    }

    const removed = existing.filter((variant) => !kept.has(variant.id)).map((v) => v.id)
    if (removed.length > 0) {
      await ProductVariant.query({ client: trx }).whereIn('id', removed).delete()
    }
  }

  /**
   * Colonnes alimentées par les flux fournisseurs (couleur brute, Pantone,
   * réassort, fin de validité du prix), limitées aux champs **fournis** :
   * `undefined` = inchangé (les formulaires ne les envoient pas), `null` =
   * effacé. Les dates (`AAAA-MM-JJ`) deviennent des dates Lucid.
   */
  private feedColumns(input: ProductVariantInput) {
    const { nextArrivalDate, priceValidUntil, ...columns } = pickDefined(input, [
      'colorLabel',
      'colorCode',
      'pantone',
      'nextArrivalDate',
      'nextArrivalQty',
      'priceValidUntil',
    ])
    const dates = {
      nextArrivalDate: this.lucidDate(nextArrivalDate),
      priceValidUntil: this.lucidDate(priceValidUntil),
    }
    return { ...columns, ...pickDefined(dates, ['nextArrivalDate', 'priceValidUntil']) }
  }

  /**
   * Date `AAAA-MM-JJ` → date Lucid : `undefined` = inchangée, invalide = effacée.
   * Reste ici (et non dans `shared/helpers/`) : produit un `DateTime` luxon.
   */
  private lucidDate(value: string | null | undefined): DateTime | null | undefined {
    if (value === undefined) return undefined
    const date = isoDate(value)
    return date === null ? null : DateTime.fromISO(date)
  }

  /**
   * Recalcule `products.price_valid_until` : la plus proche des fins de
   * validité des variantes **actives** (`null` si aucune n'en a). Une fiche
   * dont une variante active a un prix expiré affiche donc « Prix expirés ».
   */
  private async refreshPriceValidity(
    trx: TransactionClientContract,
    product: Product
  ): Promise<void> {
    const variants = await ProductVariant.query({ client: trx })
      .where('productId', product.id)
      .where('isActive', true)
      .select('priceValidUntil')
    const validUntil = earliestDate(variants.map((variant) => variant.priceValidUntil?.toISODate()))
    product.useTransaction(trx)
    await product
      .merge({ priceValidUntil: validUntil === null ? null : DateTime.fromISO(validUntil) })
      .save()
  }

  /**
   * Valeurs d'attribut de la variante (couleur = rouge) : toutes existantes,
   * une seule par attribut. Seuls les axes de déclinaison (couleur, nuance,
   * taille) sont écrits ; une valeur d'un autre attribut est **ignorée**, sans
   * erreur, comme un attribut hors catégorie dans la saisie du produit (ADR
   * 0009) : une déclinaison saisie avant les axes se réenregistre, et un axe
   * retiré au back-office ne bloque pas l'import d'un flux.
   */
  private async syncAttributes(
    trx: TransactionClientContract,
    variant: ProductVariant,
    { index, valueIds }: VariantAttributesSync
  ): Promise<void> {
    const field = `variants.${index}.attributeValueIds`
    const requested = await this.requestedValues(trx, valueIds, field)
    const values = variantAxisValueRefs(requested)
    this.reportIgnored(variant, requested.length - values.length)
    if (hasSeveralValuesPerAttribute(values)) {
      throw invalidVariantInput(field, 'One value per attribute', 'unique')
    }

    await ProductVariantAttribute.query({ client: trx }).where('variantId', variant.id).delete()
    await ProductVariantAttribute.createMany(
      values.map((value) => ({
        variantId: variant.id,
        attributeId: value.attributeId,
        attributeValueId: value.id,
      })),
      { client: trx }
    )
  }

  /**
   * Trace des valeurs hors axe ignorées : un axe décoché au back-office fait
   * disparaître ses valeurs des déclinaisons importées, sans autre signal.
   */
  private reportIgnored(variant: ProductVariant, ignored: number): void {
    if (ignored === 0) return
    logger.warn(
      { productId: variant.productId, sku: variant.sku, ignored },
      'product variant: values of non-axis attributes ignored'
    )
  }

  /**
   * Valeurs demandées, avec leur attribut et son statut d'axe, en une requête.
   * Une valeur inconnue lève une erreur de validation sur `field`.
   */
  private async requestedValues(
    trx: TransactionClientContract,
    valueIds: number[],
    field: string
  ): Promise<VariantAttributeValueRef[]> {
    const ids = [...new Set(valueIds)]
    if (ids.length === 0) return []
    const rows: VariantAttributeValueRef[] = await trx
      .from('attribute_values')
      .join('attributes', 'attributes.id', 'attribute_values.attribute_id')
      .whereIn('attribute_values.id', ids)
      .select(
        'attribute_values.id',
        'attribute_values.attribute_id as attributeId',
        'attributes.is_variant_axis as isVariantAxis'
      )
    if (rows.length !== ids.length) {
      throw invalidVariantInput(field, 'Unknown attribute value', 'exists')
    }
    return rows
  }

  /**
   * Les images référencées doivent appartenir à la galerie du produit.
   */
  private async assertImagesBelong(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductVariantInput[]
  ): Promise<void> {
    const wanted = new Set<number>()
    for (const input of inputs) if (input.imageId) wanted.add(input.imageId)
    if (wanted.size === 0) return

    const owned = await ProductImage.query({ client: trx })
      .where('productId', product.id)
      .whereIn('id', [...wanted])
      .select('id')
    if (owned.length === wanted.size) return

    const index = inputs.findIndex(
      (input) => input.imageId && !owned.some((image) => image.id === input.imageId)
    )
    throw invalidVariantInput(`variants.${index}.imageId`, 'Unknown product image', 'exists')
  }

  /**
   * Paliers : réécrits à chaque synchronisation. `variantSku` est résolu sur les
   * variantes **après** leur synchronisation ; unicité (variante, quantité).
   */
  private async syncPriceTiers(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductPriceTierInput[]
  ): Promise<void> {
    const variants = await ProductVariant.query({ client: trx }).where('productId', product.id)
    const idBySku = new Map(variants.map((variant) => [variant.sku, variant.id]))

    const seen = new Set<string>()
    const rows = inputs.map((input, index) => {
      let variantId: number | null = null
      if (input.variantSku) {
        const id = idBySku.get(input.variantSku)
        if (id === undefined) {
          throw invalidVariantInput(`priceTiers.${index}.variantSku`, 'Unknown SKU', 'exists')
        }
        variantId = id
      }
      const key = `${variantId ?? 'product'}:${input.minQuantity}`
      if (seen.has(key)) {
        throw invalidVariantInput(`priceTiers.${index}.minQuantity`, 'Duplicate tier', 'unique')
      }
      seen.add(key)

      return {
        productId: product.id,
        variantId,
        minQuantity: input.minQuantity,
        unitPrice: String(input.unitPrice),
        currency: product.currency,
      }
    })

    await ProductPriceTier.query({ client: trx }).where('productId', product.id).delete()
    if (rows.length > 0) await ProductPriceTier.createMany(rows, { client: trx })
  }

  /**
   * Recalcule `products.price_min`/`price_max` (dénormalisés pour le tri et les
   * cartes) depuis les paliers. Sans palier, la saisie manuelle est conservée.
   */
  private async refreshPriceRange(trx: TransactionClientContract, product: Product): Promise<void> {
    const range = await ProductPriceTier.query({ client: trx })
      .where('productId', product.id)
      .min('unit_price as min')
      .max('unit_price as max')
      .first()
    const min = range?.$extras.min as string | null | undefined
    const max = range?.$extras.max as string | null | undefined
    if (min === null || min === undefined || max === null || max === undefined) return

    product.useTransaction(trx)
    await product.merge({ priceMin: min, priceMax: max }).save()
  }
}
