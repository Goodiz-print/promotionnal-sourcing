import { beforeCreate, belongsTo, hasMany, hasOne, manyToMany, scope } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, HasOne, ManyToMany } from '@adonisjs/lucid/types/relations'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import db from '@adonisjs/lucid/services/db'
import { UnknownProductSupplierError } from '#exceptions/product_reference_errors'
import { ProductSchema } from '#database/schema'
import Supplier from '#models/supplier'
import Category from '#models/category'
import AttributeValue from '#models/attribute_value'
import Certification from '#models/certification'
import ProductAttribute from '#models/product_attribute'
import ProductTranslation from '#models/product_translation'
import type { TranslationLocale } from '#shared/types/i18n'
import type { OriginZone, ProductLifecycleStatus, ProductStockStatus } from '#shared/types/product'
import { latestDecisionIsRejectedSql } from '#shared/helpers/moderation'
import { buildInternalReference } from '#shared/helpers/product_reference'
import ProductImage from '#models/product_image'
import ProductVariant from '#models/product_variant'
import ProductPriceTier from '#models/product_price_tier'
import ProductDocument from '#models/product_document'
import ProductPackaging from '#models/product_packaging'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPriceTier from '#models/product_marking_price_tier'

export default class Product extends ProductSchema {
  static table = 'products'

  /**
   * Référence interne `<PRÉFIXE>-<NUMÉRO>` (`PFC-000123`), jamais saisie :
   * attribuée à la création puis figée. Le numéro est pris sur le compteur du
   * fournisseur, incrémenté atomiquement dans la transaction de l'insertion
   * (verrou de ligne : deux créations simultanées ont deux numéros ; une
   * création annulée rend le sien). Hook de modèle plutôt que service : toutes
   * les voies de création (formulaire fournisseur, imports de flux, seeders,
   * factories) passent par la même règle.
   */
  @beforeCreate()
  static async assignInternalReference(product: Product) {
    const client = product.$trx ?? db.connection()
    const { rows } = await client.rawQuery<{
      rows: { reference_prefix: string; reference_counter: number }[]
    }>(
      `UPDATE suppliers SET reference_counter = reference_counter + 1
       WHERE id = ? RETURNING reference_prefix, reference_counter`,
      [product.supplierId]
    )
    const [supplier] = rows
    if (!supplier) throw new UnknownProductSupplierError(product.supplierId)
    product.reference = buildInternalReference(
      supplier.reference_prefix,
      supplier.reference_counter
    )
  }

  /** Langue dans laquelle le fournisseur a saisi le contenu (#75). */
  declare sourceLocale: TranslationLocale

  /** Statut « cycle de vie » (écart 5) ; distinct de `isActive` (publication). */
  declare lifecycleStatus: ProductLifecycleStatus

  /**
   * Zone de provenance **dérivée** (écart 9) : `ProductOriginService` la calcule
   * à partir de `originCountry`/`madeInEurope`. Jamais saisie à la main.
   */
  declare originZone: OriginZone | null

  /**
   * Statut de stock **agrégé** au niveau produit (plan L98) : colonne **dérivée**
   * recalée par `ProductStockService` depuis les variantes actives (priorité au
   * disponible). Jamais saisie. `null` = aucune variante active n'a de statut.
   */
  declare stockStatus: ProductStockStatus | null

  /**
   * Pendant de `Supplier.fromLiveOrganization` : seuls les produits d'une fiche
   * fournisseur rattachée à une organisation ni archivée ni rejetée (#54) sont
   * publiés. Une fiche sans organisation n'est pas publiée (#240).
   */
  static fromLiveOrganization = scope((query: ModelQueryBuilderContract<typeof Product>) => {
    query.whereHas('supplier', (supplier) =>
      supplier.whereHas('organization', (organization) =>
        organization
          .whereNull('archivedAt')
          .whereRaw(`NOT ${latestDecisionIsRejectedSql('organization', 'organizations.id')}`)
      )
    )
  })

  /**
   * Visible du public : la dernière décision de modération n'est pas un rejet.
   * Une cible sans décision (`pending`) reste visible (#54).
   */
  static notRejected = scope((query: ModelQueryBuilderContract<typeof Product>) => {
    query.whereRaw(`NOT ${latestDecisionIsRejectedSql('product', 'products.id')}`)
  })

  @hasMany(() => ProductTranslation)
  declare translations: HasMany<typeof ProductTranslation>

  @hasMany(() => ProductImage)
  declare images: HasMany<typeof ProductImage>

  @hasMany(() => ProductVariant)
  declare variants: HasMany<typeof ProductVariant>

  @hasMany(() => ProductPriceTier)
  declare priceTiers: HasMany<typeof ProductPriceTier>

  @hasMany(() => ProductDocument)
  declare documents: HasMany<typeof ProductDocument>

  /**
   * Conditionnement / logistique (écart 3). Relation 1:1 (au plus une ligne
   * `product_packagings` par produit, `product_id` unique).
   */
  @hasOne(() => ProductPackaging)
  declare packaging: HasOne<typeof ProductPackaging>

  /**
   * Zones de marquage du produit (écart 2), 1..N. Chaque position porte ses
   * techniques possibles (`techniques`) et peut pointer un gabarit.
   */
  @hasMany(() => ProductMarkingPosition)
  declare markingPositions: HasMany<typeof ProductMarkingPosition>

  /** Grille de prix de marquage (écart 2), par technique et quantité. */
  @hasMany(() => ProductMarkingPriceTier)
  declare markingPriceTiers: HasMany<typeof ProductMarkingPriceTier>

  @belongsTo(() => Supplier)
  declare supplier: BelongsTo<typeof Supplier>

  @belongsTo(() => Category)
  declare category: BelongsTo<typeof Category>

  @hasMany(() => ProductAttribute)
  declare productAttributes: HasMany<typeof ProductAttribute>

  @manyToMany(() => AttributeValue, {
    pivotTable: 'product_attributes',
    pivotColumns: ['attribute_id', 'value_number', 'value_string'],
    pivotTimestamps: false,
  })
  declare attributeValues: ManyToMany<typeof AttributeValue>

  /**
   * Labels de conformité portés par le produit (écart 4), via le pivot
   * `product_certifications`. Alimentent entre autres la dérivation `is_eco`.
   */
  @manyToMany(() => Certification, {
    pivotTable: 'product_certifications',
    pivotTimestamps: false,
  })
  declare certifications: ManyToMany<typeof Certification>
}
