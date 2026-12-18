import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import Product from '#models/product'
import Category from '#models/category'
import ModerationDecisionRecord from '#models/moderation_decision'
import ProductImageTransformer from '#transformers/product_image_transformer'
import AdminProductIndexService from '#services/admin_product_index_service'
import { AdminProductNotFoundException } from '#exceptions/admin_product_errors'
import { currentStatusSql, latestDecisionIsRejectedSql } from '#shared/helpers/moderation'
import { orderCategoriesAsTree } from '#shared/helpers/category_tree'
import {
  REQUIRED_CATEGORY_ATTRIBUTES_CTE,
  productQualityFilterSql,
  requiredCategoryAttributesSql,
} from '#shared/helpers/product_quality'
import { resolveTranslation } from '#shared/helpers/translations'
import { escapeLikePattern } from '#shared/helpers/slug'
import { CONTENT_LOCALES } from '#shared/types/i18n'
import type { ModelPaginatorContract, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type {
  AdminProductIndexFilters,
  AdminProductCategoryOption,
  AdminProductSupplierOption,
  AdminProductVisibilityStatus,
  AdminProductModerationHistory,
  AdminProductTranslation,
  AdminProductCertification,
  AdminProductAttribute,
  AdminProductVariant,
  AdminProductPriceTier,
} from '#shared/types/admin_product'
import type { TranslationLocale } from '#shared/types/i18n'
import type { ProductImageType } from '#shared/types/product'

interface ListOptions extends AdminProductIndexFilters {
  page: number
  perPage: number
  locale: TranslationLocale
}

export interface AdminProductDetails {
  product: Product
  visibilityStatus: AdminProductVisibilityStatus
  moderationStatus: string
  moderationHistory: AdminProductModerationHistory[]
  variants: AdminProductVariant[]
  priceTiers: AdminProductPriceTier[]
  images: ProductImageType[]
  translations: AdminProductTranslation[]
  certifications: AdminProductCertification[]
  attributes: AdminProductAttribute[]
  supplierName: string | null
  supplierSlug: string | null
  supplierOrganizationId: number | null
  categoryName: string | null
  categorySlug: string | null
  variantsCount: number
  imagesCount: number
}

/** Langue de repli du nom d'un produit quand la langue de l'écran manque. */
const FALLBACK_LOCALE = 'fr'

/**
 * Consultation des produits par l'équipe plateforme : tous les produits,
 * y compris inactifs, archivés ou masqués.
 */
@inject()
export default class AdminProductService {
  constructor(private searchIndex: AdminProductIndexService) {}

  /**
   * Liste paginée, filtrable par fournisseur, catégorie, visibilité, qualité,
   * avec recherche sur nom traduit, slug, référence interne ou fournisseur, SKU
   * de variante ou nom d'organisation (voir `applySearch`).
   * Les plus récents d'abord.
   */
  async list(
    options: ListOptions
  ): Promise<{ paginator: ModelPaginatorContract<Product>; names: Map<number, string> }> {
    const { page, perPage, search, supplierId, categoryId, visibility, quality, locale } = options

    let query = Product.query()
      .preload('supplier', (supplier) => supplier.preload('organization'))
      .preload('category', (category) => category.preload('translations'))
      .withCount('variants', (q) => q.as('variants_count'))
      .withCount('images', (q) => q.as('images_count'))

    if (search) await this.applySearch(query, search)

    // Filtre par fournisseur (organisation)
    if (supplierId) {
      query = query.whereHas('supplier', (s) => s.where('organizationId', supplierId))
    }

    // Filtre par catégorie (inclut les sous-catégories)
    if (categoryId) {
      const categoryIds = await this.getCategoryWithDescendants(categoryId)
      query = query.whereIn('categoryId', categoryIds)
    }

    // Filtre de visibilité
    if (visibility) {
      switch (visibility) {
        case 'published':
          // is_active=true ET lifecycle_status!='retired' ET dernière décision != rejected
          query = query
            .where('isActive', true)
            .where('lifecycleStatus', '!=', 'retired')
            .whereRaw(`NOT ${latestDecisionIsRejectedSql('product', 'products.id')}`)
          break
        case 'unpublished':
          // is_active=false
          query = query.where('isActive', false)
          break
        case 'hidden':
          // dernière décision = rejected
          query = query.whereRaw(latestDecisionIsRejectedSql('product', 'products.id'))
          break
        case 'archived':
          // lifecycle_status='retired'
          query = query.where('lifecycleStatus', 'retired')
          break
      }
    }

    // Filtre de qualité
    if (quality) {
      switch (quality) {
        case 'no_image':
          query = query.whereDoesntHave('images', () => {})
          break
        case 'no_translation':
          // Moins de traductions que de locales de contenu
          query = query.whereRaw(
            '(SELECT COUNT(*) FROM product_translations WHERE product_id = products.id) < ?',
            [CONTENT_LOCALES.length]
          )
          break
        case 'no_variant':
          query = query.whereDoesntHave('variants', () => {})
          break
        case 'missing_required_attribute':
          // La condition lit le CTE des caractéristiques obligatoires (calculé une fois).
          query = query
            .withMaterialized(
              REQUIRED_CATEGORY_ATTRIBUTES_CTE,
              db.raw(requiredCategoryAttributesSql())
            )
            .whereRaw(productQualityFilterSql(quality, 'products.id'))
          break
        case 'missing_image':
        case 'missing_translation':
        case 'missing_origin':
          // Règle des alertes qualité (tableau de bord, notifications).
          query = query.whereRaw(productQualityFilterSql(quality, 'products.id'))
          break
      }
    }

    const paginator = await query
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .paginate(page, perPage)

    // Charge les noms traduits
    const productIds = paginator.all().map((p) => p.id)
    const names = await this.productNames(productIds, locale)

    return { paginator, names }
  }

  /**
   * Restreint la liste aux produits qui correspondent à `search` (#340) :
   *
   * - **champs du produit** (slug, références, noms traduits, SKU) : index
   *   admin Meilisearch, qui renvoie des identifiants ; filtres, tri par date et
   *   pagination restent faits par PostgreSQL, sur ces identifiants ;
   * - **nom d'organisation** : `ILIKE` sur `organizations` (petite table), puis
   *   les produits de leurs fiches par `products.supplier_id` (indexé) — un
   *   renommage ne demande ainsi aucune réindexation.
   *
   * Index indisponible (recherche désactivée, moteur injoignable, index pas
   * encore construit) : repli sur les `ILIKE` d'origine, plus lents mais
   * équivalents.
   */
  private async applySearch(query: ModelQueryBuilderContract<typeof Product>, search: string) {
    const pattern = `%${escapeLikePattern(search)}%`
    const organizationSuppliers = db
      .from('suppliers')
      .join('organizations', 'organizations.id', 'suppliers.organization_id')
      .whereILike('organizations.name', pattern)
      .select('suppliers.id')

    const ids = await this.searchIndex.matchingIds(search)
    if (ids === null) {
      query.where((sub) =>
        sub
          .whereILike('slug', pattern)
          .orWhereILike('reference', pattern)
          .orWhereILike('supplierReference', pattern)
          .orWhereHas('translations', (t) => t.whereILike('name', pattern))
          .orWhereHas('variants', (v) => v.whereILike('sku', pattern))
          .orWhereIn('supplierId', organizationSuppliers)
      )
      return
    }

    query.where((sub) =>
      sub.whereIn('products.id', ids).orWhereIn('supplierId', organizationSuppliers)
    )
  }

  /**
   * Recherche le produit par id, sans lever d'exception.
   */
  find(id: number): Promise<Product | null> {
    return Product.find(id)
  }

  /**
   * Fiche d'un produit : toutes les informations détaillées.
   */
  async details(id: number, locale: TranslationLocale): Promise<AdminProductDetails> {
    const product = await Product.query()
      .where('id', id)
      .preload('supplier', (supplier) => supplier.preload('organization').preload('translations'))
      .preload('category', (category) => category.preload('translations'))
      .preload('translations')
      .preload('variants')
      .preload('priceTiers')
      .preload('images', (images) => images.preload('variants').orderBy('position', 'asc'))
      .preload('certifications', (certs) => certs.preload('translations'))
      .preload('productAttributes', (attrs) =>
        attrs
          .preload('attribute', (attr) => attr.preload('translations'))
          .preload('attributeValue', (val) => val.preload('translations'))
      )
      .first()

    if (!product) throw new AdminProductNotFoundException()

    // Statut de visibilité calculé
    const visibilityStatus = await this.computeVisibilityStatus(product)

    // Statut de modération courant
    const moderationStatus = await this.getModerationStatus(product.id)

    // Historique de modération
    const moderationRecords = await ModerationDecisionRecord.query()
      .where('targetType', 'product')
      .where('targetId', product.id)
      .preload('decidedBy')
      .orderBy('decidedAt', 'desc')
      .orderBy('id', 'desc')

    const moderationHistory: AdminProductModerationHistory[] = moderationRecords.map((record) => ({
      id: record.id,
      status: record.status,
      reason: record.reason,
      decidedByEmail: record.decidedBy?.email ?? null,
      decidedAt: record.decidedAt.toISO()!,
    }))

    // Variantes
    const variants: AdminProductVariant[] = product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      stockStatus: v.stockStatus,
      isActive: v.isActive,
    }))

    // Paliers de prix
    const priceTiers: AdminProductPriceTier[] = product.priceTiers.map((tier) => ({
      id: tier.id,
      variantId: tier.variantId,
      minQuantity: tier.minQuantity,
      unitPrice: tier.unitPrice,
      currency: tier.currency,
    }))

    // Images
    const images: ProductImageType[] = product.images.map((img) =>
      new ProductImageTransformer(img).toObject()
    )

    // Traductions
    const translations: AdminProductTranslation[] = CONTENT_LOCALES.map((loc) => {
      const translation = product.translations.find((t) => t.locale === loc)
      return {
        locale: loc,
        name: translation?.name ?? null,
        hasDescription: Boolean(translation?.description),
      }
    })

    // Certifications
    const certifications: AdminProductCertification[] = product.certifications.map((cert) => {
      const resolved = resolveTranslation(cert.translations, locale, {
        sourceLocale: cert.sourceLocale,
        fallback: FALLBACK_LOCALE,
      })
      return {
        id: cert.id,
        slug: cert.slug,
        name: resolved?.name ?? null,
      }
    })

    // Attributs
    const attributes: AdminProductAttribute[] = product.productAttributes.flatMap((row) => {
      const attrResolved = resolveTranslation(row.attribute?.translations, locale, {
        sourceLocale: row.attribute?.sourceLocale,
        fallback: FALLBACK_LOCALE,
      })
      const valResolved = row.attributeValue
        ? resolveTranslation(row.attributeValue.translations, locale, {
            sourceLocale: row.attributeValue.sourceLocale,
            fallback: FALLBACK_LOCALE,
          })
        : null
      const label =
        valResolved?.label ?? row.valueString ?? (row.valueNumber ? `${row.valueNumber}` : null)
      if (!attrResolved?.name || !label) return []
      return [
        {
          attributeSlug: row.attribute.slug,
          attributeName: attrResolved.name,
          label,
        },
      ]
    })

    // Infos fournisseur
    const supplierResolved = resolveTranslation(product.supplier?.translations, locale, {
      fallback: FALLBACK_LOCALE,
    })
    const supplierName = supplierResolved?.name ?? product.supplier?.organization?.name ?? null
    const supplierSlug = product.supplier?.slug ?? null
    const supplierOrganizationId = product.supplier?.organizationId ?? null

    // Infos catégorie
    const categoryResolved = product.category
      ? resolveTranslation(product.category.translations, locale, {
          sourceLocale: product.category.sourceLocale,
          fallback: FALLBACK_LOCALE,
        })
      : null
    const categoryName = categoryResolved?.name ?? null
    const categorySlug = product.category?.slug ?? null

    return {
      product,
      visibilityStatus,
      moderationStatus,
      moderationHistory,
      variants,
      priceTiers,
      images,
      translations,
      certifications,
      attributes,
      supplierName,
      supplierSlug,
      supplierOrganizationId,
      categoryName,
      categorySlug,
      variantsCount: product.variants.length,
      imagesCount: product.images.length,
    }
  }

  /**
   * Liste des catégories pour le filtre (arbre aplati avec profondeur).
   */
  async categoryOptions(locale: TranslationLocale): Promise<AdminProductCategoryOption[]> {
    const categories = await Category.query().preload('translations')
    const byParent = new Map<number | null, Category[]>()
    for (const entry of orderCategoriesAsTree(categories)) {
      const key = entry.category.parentId
      byParent.set(key, [...(byParent.get(key) ?? []), entry.category])
    }

    const result: AdminProductCategoryOption[] = []
    const roots = byParent.get(null) ?? []

    const walk = (cats: Category[], depth: number) => {
      for (const cat of cats) {
        const resolved = resolveTranslation(cat.translations, locale, {
          sourceLocale: cat.sourceLocale,
          fallback: FALLBACK_LOCALE,
        })
        result.push({
          id: cat.id,
          name: resolved?.name ?? cat.slug,
          depth,
        })
        const children = byParent.get(cat.id) ?? []
        if (children.length > 0) walk(children, depth + 1)
      }
    }

    walk(roots, 0)
    return result
  }

  /**
   * Liste des fournisseurs (organisations) pour le filtre.
   */
  async supplierOptions(): Promise<AdminProductSupplierOption[]> {
    const suppliers = await db
      .from('suppliers')
      .join('organizations', 'organizations.id', 'suppliers.organization_id')
      .whereNotNull('suppliers.organization_id')
      .select('organizations.id', 'organizations.name')
      .orderBy('organizations.name', 'asc')
      .groupBy('organizations.id', 'organizations.name')

    return suppliers.map((row: { id: number; name: string }) => ({
      id: row.id,
      name: row.name,
    }))
  }

  /**
   * Récupère les ids de la catégorie et de tous ses descendants.
   */
  private async getCategoryWithDescendants(categoryId: number): Promise<number[]> {
    const categories = await Category.query().select('id', 'parentId')
    const ids: number[] = [categoryId]
    let current = [categoryId]

    while (current.length > 0) {
      const children = categories.filter((c) => c.parentId && current.includes(c.parentId))
      const childIds = children.map((c) => c.id)
      ids.push(...childIds)
      current = childIds
    }

    return ids
  }

  /**
   * Calcule le statut de visibilité pour un ensemble de produits.
   */
  async visibilityStatuses(
    products: { id: number; isActive: boolean; lifecycleStatus: string }[]
  ): Promise<Map<number, AdminProductVisibilityStatus>> {
    const result = new Map<number, AdminProductVisibilityStatus>()
    if (products.length === 0) return result

    // Récupère les produits masqués (dernière décision = rejected)
    const ids = products.map((p) => p.id)
    const hiddenRows = await db
      .from('products')
      .whereIn('id', ids)
      .whereRaw(latestDecisionIsRejectedSql('product', 'products.id'))
      .select('id')
    const hiddenIds = new Set<number>(hiddenRows.map((r: { id: number }) => r.id))

    for (const product of products) {
      if (product.lifecycleStatus === 'retired') {
        result.set(product.id, 'archived')
      } else if (hiddenIds.has(product.id)) {
        result.set(product.id, 'hidden')
      } else if (product.isActive) {
        result.set(product.id, 'published')
      } else {
        result.set(product.id, 'unpublished')
      }
    }

    return result
  }

  /**
   * Calcule le statut de visibilité d'un produit.
   */
  private async computeVisibilityStatus(product: Product): Promise<AdminProductVisibilityStatus> {
    // D'abord on vérifie l'archivage
    if (product.lifecycleStatus === 'retired') return 'archived'

    // Ensuite le masquage (modération)
    const isRejected = await this.isLatestDecisionRejected(product.id)
    if (isRejected) return 'hidden'

    // Enfin la publication
    return product.isActive ? 'published' : 'unpublished'
  }

  // `productId` est un entier issu de la base : les helpers SQL répètent la colonne
  // dans plusieurs sous-requêtes, un binding unique ne suffirait pas.
  private async isLatestDecisionRejected(productId: number): Promise<boolean> {
    const result = await db.rawQuery(
      `SELECT ${latestDecisionIsRejectedSql('product', String(Math.trunc(productId)))} AS is_rejected`
    )
    return result.rows[0]?.is_rejected === true
  }

  private async getModerationStatus(productId: number): Promise<string> {
    const result = await db.rawQuery(
      `SELECT ${currentStatusSql('product', String(Math.trunc(productId)))} AS status`
    )
    return result.rows[0]?.status ?? 'pending'
  }

  /**
   * Charge les noms traduits des produits (avec repli).
   */
  private async productNames(
    ids: number[],
    locale: TranslationLocale
  ): Promise<Map<number, string>> {
    const names = new Map<number, string>()
    if (ids.length === 0) return names

    const [translations, products] = await Promise.all([
      db
        .from('product_translations')
        .whereIn('product_id', ids)
        .select('product_id', 'locale', 'name'),
      db.from('products').whereIn('id', ids).select('id', 'source_locale'),
    ])
    const sources = new Map<number, string>(products.map((p) => [p.id, p.source_locale]))

    for (const id of ids) {
      const own = translations.filter((row) => row.product_id === id)
      const picked = resolveTranslation(own, locale, {
        sourceLocale: sources.get(id) as TranslationLocale | undefined,
        fallback: FALLBACK_LOCALE,
      })
      if (picked?.name) names.set(id, picked.name)
    }
    return names
  }
}
