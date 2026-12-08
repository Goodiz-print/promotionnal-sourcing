import { beforeSave, belongsTo, hasMany, hasOne, manyToMany, scope } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, HasOne, ManyToMany } from '@adonisjs/lucid/types/relations'
import type { ModelAttributes, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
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
   * Référence interne `<PRÉFIXE FOURNISSEUR>-<RÉFÉRENCE FOURNISSEUR>`, colonne
   * **dérivée** et jamais saisie : recalculée à chaque écriture qui change la
   * référence fournisseur ou le fournisseur. Hook de modèle plutôt que service :
   * toutes les voies d'écriture (formulaire fournisseur, imports de flux,
   * seeders, factories) passent ainsi par la même règle, dans la transaction
   * de l'écriture.
   */
  @beforeSave()
  static async deriveInternalReference(product: Product) {
    const isAffected =
      product.$dirty.supplierReference !== undefined || product.$dirty.supplierId !== undefined
    if (!isAffected) return

    const prefix = await Product.supplierPrefixOf(product)
    product.reference = buildInternalReference(prefix, product.supplierReference)
  }

  /**
   * Préfixe du fournisseur du produit : celui du fournisseur préchargé s'il
   * correspond (aucune requête — cf. `createForSupplier`), sinon relu en base
   * dans la transaction de l'écriture. Étape d'orchestration du hook (lecture
   * en base), d'où sa place ici plutôt que dans `shared/helpers`.
   */
  private static async supplierPrefixOf(product: Product): Promise<string> {
    const preloaded = product.$preloaded.supplier as Supplier | undefined
    if (preloaded?.id === product.supplierId) return preloaded.referencePrefix

    const supplier = await Supplier.query(product.$trx ? { client: product.$trx } : undefined)
      .select('referencePrefix')
      .where('id', product.supplierId)
      .firstOrFail()
    return supplier.referencePrefix
  }

  /**
   * Crée un produit de `supplier`, déjà chargé par l'appelant : la référence
   * interne en est dérivée sans relire le fournisseur (imports de flux).
   */
  static async createForSupplier(
    supplier: Supplier,
    values: Partial<ModelAttributes<Product>>,
    client?: TransactionClientContract
  ): Promise<Product> {
    const product = new Product()
    product.$setRelated('supplier', supplier)
    product.merge({ ...values, supplierId: supplier.id })
    if (client) product.useTransaction(client)
    await product.save()
    return product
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
