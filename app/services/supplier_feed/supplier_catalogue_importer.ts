import ProductAttributeService from '#services/product_attribute_service'
import { SUPPLIER_REFERENCE_MAX_LENGTH } from '#shared/helpers/product_reference'
import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import emitter from '@adonisjs/core/services/emitter'
import logger from '@adonisjs/core/services/logger'
import stringHelpers from '@adonisjs/core/helpers/string'
import Product from '#models/product'
import ProductImage from '#models/product_image'
import ProductImageVariant from '#models/product_image_variant'
import ProductPackaging from '#models/product_packaging'
import ProductTranslation from '#models/product_translation'
import ProductChanged from '#events/product_changed'
import supplierFeedsConfig from '#config/supplier_feeds'
import ProductVariantService from '#services/product_variant_service'
import ProductMarkingService from '#services/product_marking_service'
import ProductOriginService from '#services/product_origin_service'
import ProductEcoService from '#services/product_eco_service'
import ProductStockService from '#services/product_stock_service'
import ProductCertificationService from '#services/product_certification_service'
import ProductFeedExtrasService from '#services/product_feed_extras_service'
import StorageService from '#services/storage/storage_service'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import SupplierDocumentService from '#services/supplier_feed/supplier_document_service'
import SupplierMarkingImageService from '#services/supplier_feed/supplier_marking_image_service'
import SupplierReferenceService from '#services/supplier_feed/supplier_reference_service'
import SupplierFeedSnapshotService from '#services/supplier_feed/supplier_feed_snapshot_service'
import { SupplierFeedIncompleteException } from '#exceptions/supplier_feed_errors'
import { isEuEeaCountry } from '#shared/types/country'
import {
  downloadedObjectIds,
  expiredPriceSkus,
  feedImageType,
  isoDate,
  isUpcomingDate,
  openEndedDate,
  packagingColumns,
  productSpecColumns,
  stockStatusFromQuantity,
  variantFeedFields,
} from '#shared/helpers/supplier_feed'
import { sourceTextChanged, type SourceText } from '#shared/helpers/translation_fields'
import {
  firstFreeSlug,
  numberedSlugRegex,
  suffixedSlugPattern,
  truncateSlugBase,
} from '#shared/helpers/slug'
import { retryOnceOnUniqueViolation, violatedConstraint } from '#shared/helpers/database'
import TranslationQueueService from '#services/translation_queue_service'
import GenerateImageVariantsJob from '#jobs/generate_image_variants_job'
import { findVariantUrl, imageIdsMissingVariants } from '#shared/helpers/image_variant'
import {
  productCertificationIds,
  unmatchedCertificationLabels,
  unmatchedSizeLabels,
  unmatchedTechniqueLabels,
  variantAttributeValueIds,
} from '#shared/helpers/supplier_feed_attributes'
import { markingPositionMedia, markingTemplateDocuments } from '#shared/helpers/feed_marking'
import type Supplier from '#models/supplier'
import type SupplierConnector from '#services/supplier_feed/supplier_connector'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { ProductPriceTierInput, ProductVariantInput } from '#shared/types/product'
import type {
  ProductMarkingPositionInput,
  ProductMarkingPriceTierInput,
} from '#shared/types/marking'
import type {
  NormalizedPriceTier,
  NormalizedProduct,
  ResolvedSupplierImage,
  SupplierImageSync,
  SupplierImportOptions,
  SupplierImportSummary,
  SupplierFeedKey,
  SupplierMarkingMedia,
  SupplierMarkingSync,
  SupplierFeedSnapshotInput,
  ResolvedFeedDocuments,
  SupplierProductDownloads,
  SupplierProductWrite,
  SupplierReferences,
  VariantAttributeValueIds,
} from '#shared/types/supplier_feed'

/** Un point d'avancement est journalisé toutes les N fiches (imports complets). */
const PROGRESS_EVERY = 500

/**
 * Contraintes d'unicité qu'un import concurrent peut heurter entre la lecture
 * et l'écriture d'une fiche (slug, couple fournisseur / code) : seules elles
 * justifient de rejouer la transaction, qui relit alors l'état validé. Les
 * autres violations (SKU en double…) échoueraient de nouveau : propagées.
 */
export const PRODUCT_IDENTITY_CONSTRAINTS = [
  'products_slug_unique',
  'products_supplier_id_external_id_unique',
] as const

function sameTiers(a: NormalizedPriceTier[], b: NormalizedPriceTier[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (tier, index) =>
        tier.minQuantity === b[index].minQuantity && tier.unitPrice === b[index].unitPrice
    )
  )
}

/**
 * Persiste un catalogue normalisé (`SupplierConnector.fetchCatalogue`) :
 * fournisseur, produits rapprochés par `(supplier_id, external_id)`, traduction
 * dans la langue du flux, facettes couleur / matière, variantes, paliers de
 * prix, marquage, conditionnement et galerie. **Une transaction par produit** :
 * une fiche invalide est comptée en échec sans bloquer les autres. Idempotent :
 * un second import met à jour, remplace prix et marquages, sans doublon.
 *
 * La réindexation Meilisearch passe par l'événement `ProductChanged` (comme une
 * saisie fournisseur), jamais par un appel direct.
 */
@inject()
export default class SupplierCatalogueImporter {
  constructor(
    protected references: SupplierReferenceService,
    protected variants: ProductVariantService,
    protected marking: ProductMarkingService,
    protected origin: ProductOriginService,
    protected eco: ProductEcoService,
    protected stock: ProductStockService,
    protected storage: StorageService,
    protected http: SupplierHttpClient,
    protected translations: TranslationQueueService,
    protected snapshots: SupplierFeedSnapshotService,
    protected feedExtras: ProductFeedExtrasService,
    protected certifications: ProductCertificationService,
    protected documents: SupplierDocumentService,
    protected markingImages: SupplierMarkingImageService,
    protected productAttributes: ProductAttributeService
  ) {}

  async import(
    connector: SupplierConnector,
    options: SupplierImportOptions
  ): Promise<SupplierImportSummary> {
    const missingFeeds = new Set<string>()
    const snapshots: SupplierFeedSnapshotInput[] = []
    const products = await connector.fetchCatalogue({
      limit: options.limit,
      locale: options.locale,
      refresh: options.refresh,
      onMissingFeed: (feed) => missingFeeds.add(feed),
      onFeedSnapshot: (snapshot) => snapshots.push(snapshot),
    })
    const summary: SupplierImportSummary = {
      supplier: connector.key,
      fetched: products.length,
      created: 0,
      updated: 0,
      failed: 0,
      deactivated: 0,
      deactivationSkipped: 0,
      unmatchedCategories: [],
      unmatchedTechniques: [],
      unmatchedSizes: [],
      unmatchedCertifications: [],
      missingFeeds: [...missingFeeds].sort(),
      expiredPrices: this.countExpiredPrices(connector.key, products),
      errors: [],
    }

    // En dry-run, rien n'est écrit : la catégorie de repli n'est pas créée.
    const refs = await this.references.load({ createFallback: !options.dryRun })
    summary.unmatchedCategories = this.unmatchedCategories(products, refs)
    summary.unmatchedTechniques = unmatchedTechniqueLabels(products, refs.techniques)
    summary.unmatchedSizes = unmatchedSizeLabels(products, refs.sizes)
    summary.unmatchedCertifications = unmatchedCertificationLabels(products, refs.certifications)

    if (options.dryRun) return summary

    // Import intégral amputé d'un flux annexe : l'écrire remplacerait prix,
    // déclinaisons ou marquages existants par du vide sur tout le catalogue.
    if (options.limit === null && summary.missingFeeds.length > 0) {
      throw new SupplierFeedIncompleteException(
        `Import intégral annulé, flux indisponible(s) : ${summary.missingFeeds.join(', ')}`
      )
    }

    const supplier = await this.references.upsertSupplier(connector.identity, options.locale)
    await this.snapshots.record(supplier.id, snapshots)
    // Repli de provenance (écart 9), lu une fois pour tout le flux. Si le
    // fournisseur change sa réponse pendant l'import, les fiches écrites ensuite
    // gardent l'ancienne zone jusqu'à leur prochaine indexation ou au prochain
    // import (cas rare, accepté : une lecture par fiche coûterait une requête de plus).
    const scopedRefs: SupplierReferences = {
      ...refs,
      defaultOriginScope: await this.origin.defaultScopeForSupplier(supplier.id),
    }
    for (const [index, product] of products.entries()) {
      if (index > 0 && index % PROGRESS_EVERY === 0) {
        logger.info(
          { supplier: connector.key, done: index, total: products.length, failed: summary.failed },
          'supplier import progress'
        )
      }
      try {
        const created = await this.persist(
          supplier,
          connector.identity.slug,
          product,
          scopedRefs,
          options
        )
        if (created) summary.created++
        else summary.updated++
      } catch (error) {
        summary.failed++
        const message = error instanceof Error ? error.message : String(error)
        summary.errors.push({ externalId: product.externalId, message })
        logger.warn(
          { supplier: connector.key, externalId: product.externalId, err: error },
          'supplier product import failed'
        )
      }
    }
    const missing = await this.missingProducts(supplier, products, options.limit)
    const { ratio, minimum } = supplierFeedsConfig.massDeactivation
    if (
      !options.allowMassDeactivation &&
      missing.products.length > minimum &&
      missing.products.length > missing.active * ratio
    ) {
      // Aucun flux n'annonce son total (sauf Makito) : un JSON valide mais
      // amputé ferait désactiver des fiches toujours vendues.
      summary.deactivationSkipped = missing.products.length
      logger.warn(
        { supplier: connector.key, missing: missing.products.length, active: missing.active },
        'supplier import: mass deactivation skipped, feed looks truncated'
      )
      return summary
    }
    await this.deactivate(missing.products.map((product) => product.id))
    summary.deactivated = missing.products.length
    return summary
  }

  /**
   * Prix nets déjà expirés à l'import : importés quand même, comptés au bilan
   * et journalisés en `warn` (une ligne par fiche, SKU concernés, sans prix).
   */
  private countExpiredPrices(supplier: SupplierFeedKey, products: NormalizedProduct[]): number {
    const today = DateTime.now().toFormat('yyyy-MM-dd')
    const expired = products
      .map((product) => ({
        externalId: product.externalId,
        skus: expiredPriceSkus(product.variants, today),
      }))
      .filter((entry) => entry.skus.length > 0)
    expired.forEach((entry) =>
      logger.warn({ supplier, ...entry }, 'supplier import: expired net prices imported')
    )
    return expired.reduce((total, entry) => total + entry.skus.length, 0)
  }

  /** Catégories fournisseur (ou noms de fiche) tombées dans « Non classé », triées. */
  private unmatchedCategories(products: NormalizedProduct[], refs: SupplierReferences): string[] {
    const labels = products
      .filter((product) => this.categoryFor(product, refs) === refs.fallbackCategoryId)
      .map((product) => product.categoryRaw ?? product.name)
    return [...new Set(labels)].sort()
  }

  /**
   * Dépublie les fiches en **une requête** (tableau passé en un seul paramètre :
   * pas de limite de paramètres PostgreSQL), puis met en queue leur
   * réindexation. Mise à jour de masse, sans hook de modèle : la visibilité
   * publique stockée (#337) est écrite ici (un produit inactif n'est jamais
   * visible).
   */
  private async deactivate(productIds: number[]): Promise<void> {
    if (productIds.length === 0) return
    await Product.query()
      .whereRaw('id = ANY(?)', [productIds])
      .update({ isActive: false, isPubliclyVisible: false, updatedAt: DateTime.now() })
    await Promise.all(productIds.map((id) => emitter.emit(ProductChanged, new ProductChanged(id))))
  }

  /**
   * Fiches actives du fournisseur **absentes du flux**, à désactiver, et nombre
   * de fiches actives. Vide si le flux n'est pas complet : il l'est sans limite
   * (`--full`), ou avec moins de `limit` produits récupérés (les connecteurs
   * tronquent à `limit`) ; à `limit` pile il peut être tronqué. Un flux vide
   * est traité comme une panne fournisseur. Les fiches en échec d'import
   * restent dans le flux : elles ne sont pas désactivées.
   */
  private async missingProducts(
    supplier: Supplier,
    products: NormalizedProduct[],
    limit: number | null
  ): Promise<{ products: Product[]; active: number }> {
    if (products.length === 0 || (limit !== null && products.length >= limit)) {
      return { products: [], active: 0 }
    }
    // Filtrage en mémoire : un `NOT IN` de tout le catalogue dépasserait la
    // limite de paramètres de PostgreSQL (65 535) sur un gros fournisseur.
    const present = new Set(products.map((product) => product.externalId))
    const active = await Product.query()
      .select('id', 'externalId')
      .where('supplierId', supplier.id)
      .whereNotNull('externalId')
      .where('isActive', true)
    return {
      products: active.filter((product) => !present.has(product.externalId!)),
      active: active.length,
    }
  }

  /**
   * Catégorie la mieux couverte par la catégorie fournisseur **et** le nom du
   * produit ; sinon la catégorie de repli « Non classé ».
   */
  categoryFor(product: NormalizedProduct, refs: SupplierReferences): number {
    const text = [product.categoryRaw, product.name].filter(Boolean).join(' ')
    return refs.categories.best(text) ?? refs.fallbackCategoryId
  }

  /** Persiste une fiche ; `true` si elle vient d'être créée. */
  private async persist(
    supplier: Supplier,
    supplierSlug: string,
    normalized: NormalizedProduct,
    refs: SupplierReferences,
    options: SupplierImportOptions
  ): Promise<boolean> {
    // Téléchargements hors transaction (réseau lent) ; libérés si l'écriture échoue.
    const downloads = await this.download(supplier, normalized, options)
    const storedIds = downloadedObjectIds(downloads)

    const writeOnce = () =>
      db.transaction((trx) =>
        this.write(trx, supplier, supplierSlug, normalized, refs, options, downloads)
      )
    // Import concurrent (voir PRODUCT_IDENTITY_CONSTRAINTS) : rejoué une fois.
    const result = await retryOnceOnUniqueViolation(
      writeOnce,
      PRODUCT_IDENTITY_CONSTRAINTS,
      this.logConcurrentRetry(supplierSlug, normalized.externalId)
    ).catch(async (error: unknown) => {
      await this.storage.discard(storedIds)
      throw error
    })

    await this.storage.dispatchDeletions(result.tombstones)
    await this.queueVariants(result.variantImageIds)
    await emitter.emit(ProductChanged, new ProductChanged(result.productId))
    await this.queueTranslation(result, options.locale)
    return result.created
  }

  /**
   * Images, photos des zones de marquage et documents PDF (gabarits des zones
   * compris) copiés dans Cellar. `null` = laissés tels quels : `--skip-images` /
   * `--skip-documents`, ou galerie en échec de téléchargement.
   */
  private async download(
    supplier: Supplier,
    normalized: NormalizedProduct,
    options: SupplierImportOptions
  ): Promise<SupplierProductDownloads> {
    const images = options.skipImages ? null : await this.resolveImages(supplier, normalized)
    const fresh = (images ?? []).map((image) => image.storageObjectId)
    try {
      const markingImages = options.skipImages
        ? null
        : await this.markingImages.resolve(normalized.markingPositions)
      fresh.push(...(markingImages?.freshStorageObjectIds ?? []))
      const documents = options.skipDocuments
        ? null
        : await this.documents.resolve([
            ...normalized.documents,
            ...markingTemplateDocuments(normalized.markingPositions),
          ])
      return { images, markingImages, documents }
    } catch (error) {
      await this.storage.discard(fresh)
      throw error
    }
  }

  /**
   * Planifie les variantes (carte, fiche, zoom) des images copiées, comme pour
   * un upload. Un échec de queue n'est pas fatal : l'original reste servi et
   * le prochain import replanifie les variantes manquantes.
   */
  private async queueVariants(productImageIds: number[]): Promise<void> {
    await Promise.all(productImageIds.map((id) => this.queueVariant(id)))
  }

  private async queueVariant(productImageId: number): Promise<void> {
    try {
      await GenerateImageVariantsJob.dispatch({ productImageId })
    } catch (error) {
      logger.warn({ err: error, productImageId }, 'failed to queue image variants')
    }
  }

  /**
   * Fiche traduite comme une saisie fournisseur (tous les champs, toutes les langues
   * de contenu), par un job : sans cela, une fiche importée ne se trouve que dans
   * sa langue (`docs/search.md`). Jamais pour une fiche désactivée ; idempotent,
   * donc sans appel au modèle quand le texte source n'a pas changé.
   */
  private async queueTranslation(
    result: SupplierProductWrite,
    locale: SupplierImportOptions['locale']
  ) {
    if (!result.isActive || !result.needsTranslation) return
    await this.translations.queue('product', result.productId, locale)
  }

  /**
   * Écrit le texte de la fiche dans sa langue source et dit s'il est à traduire
   * (`needsTranslation`, évalué avant l'écriture).
   */
  private async writeSourceText(
    trx: TransactionClientContract,
    product: Product,
    normalized: NormalizedProduct
  ): Promise<boolean> {
    const sourceText = {
      name: normalized.name.slice(0, 255),
      description: normalized.description,
      keywords: normalized.keywords.length > 0 ? normalized.keywords : null,
    }
    const needsTranslation = await this.needsTranslation(trx, product, sourceText)
    await ProductTranslation.updateOrCreate(
      { productId: product.id, locale: product.sourceLocale },
      { ...sourceText, isAuto: false },
      { client: trx }
    )
    return needsTranslation
  }

  /**
   * La fiche est-elle à traduire ? Oui si son texte source est nouveau ou a changé,
   * ou si elle n'a encore aucune traduction automatique (job précédent en échec,
   * traduction coupée à l'époque). Sinon l'import ne met rien en file : un flux
   * de dizaines de milliers de fiches inchangées n'encombre pas la queue.
   * À appeler **avant** d'écrire le nouveau texte source.
   */
  private async needsTranslation(
    trx: TransactionClientContract,
    product: Product,
    next: SourceText
  ): Promise<boolean> {
    const rows = await ProductTranslation.query({ client: trx })
      .where('productId', product.id)
      .select('locale', 'name', 'description', 'keywords', 'isAuto')
    const previous = rows.find((row) => row.locale === product.sourceLocale) ?? null
    return sourceTextChanged(previous, next) || !rows.some((row) => row.isAuto)
  }

  /**
   * Journalise le rejeu d'une fiche après une violation d'unicité concurrente.
   * Méthode à effet (logger), pas un calcul : elle reste dans le service.
   */
  private logConcurrentRetry(supplierSlug: string, externalId: string) {
    return (error: unknown) =>
      logger.warn(
        { supplier: supplierSlug, externalId, constraint: violatedConstraint(error) },
        'supplier:import — violation d’unicité concurrente, transaction de la fiche rejouée'
      )
  }

  private async write(
    trx: TransactionClientContract,
    supplier: Supplier,
    supplierSlug: string,
    normalized: NormalizedProduct,
    refs: SupplierReferences,
    options: SupplierImportOptions,
    { images, markingImages, documents }: SupplierProductDownloads
  ): Promise<SupplierProductWrite> {
    const existing = await Product.query({ client: trx })
      .where('supplierId', supplier.id)
      .where('externalId', normalized.externalId)
      .forUpdate()
      .first()

    const originCountry = normalized.originCountry
    const madeInEurope = originCountry !== null && isEuEeaCountry(originCountry)
    const columns = {
      supplierId: supplier.id,
      externalId: normalized.externalId,
      categoryId: this.categoryFor(normalized, refs),
      // Référence interne `<PRÉFIXE>-<NUMÉRO>` attribuée par le modèle à la création.
      supplierReference: normalized.externalId.slice(0, SUPPLIER_REFERENCE_MAX_LENGTH),
      currency: normalized.currency,
      minQuantity: normalized.priceTiers[0]?.minQuantity ?? null,
      brand: normalized.brand,
      hsCode: normalized.hsCode,
      originCountry,
      madeInEurope,
      originZone: this.origin.deriveZone(originCountry, madeInEurope, refs.defaultOriginScope),
      lifecycleStatus: normalized.lifecycleStatus,
      releasedAt: this.releasedAt(normalized, existing),
      markingPriceValidUntil: this.markingPriceValidUntil(normalized),
      ...productSpecColumns(normalized),
      supplierCategoryRaw: normalized.categoryRaw?.slice(0, 255) ?? null,
      leadTimeDays: normalized.leadTimeDays,
      videoUrl: normalized.videoUrl,
      // `isActive` n'est posé qu'à la création : une fiche désactivée (admin,
      // fournisseur ou absente d'un flux complet) n'est jamais republiée par un import.
      isConfigurable: normalized.variants.length > 1,
      printable: normalized.markingPositions.length > 0,
      sourceLocale: options.locale,
    }

    let product: Product
    if (existing) {
      product = existing.merge(columns)
      await product.save()
    } else {
      const slug = await this.uniqueSlug(
        trx,
        truncateSlugBase(
          `${supplierSlug}-${stringHelpers.slug(normalized.externalId, { lower: true })}`
        )
      )
      product = await Product.create({ ...columns, slug, isActive: true }, { client: trx })
    }

    const needsTranslation = await this.writeSourceText(trx, product, normalized)

    // Facettes : couleurs (nuance + famille) et tailles des variantes, matières.
    const valuesBySku = new Map(
      normalized.variants.map((variant) => [variant.sku, variantAttributeValueIds(variant, refs)])
    )
    const materialIds = normalized.materialLabels.flatMap((label) => refs.materials.matchAll(label))
    const facetIds = new Set([
      ...[...valuesBySku.values()].flatMap((values) => values.facets),
      ...materialIds,
    ])
    // Écrit en `source = feed` : ne remplace que les lignes venues du flux, et
    // jamais un attribut saisi à la main (ADR 0009).
    const feedRows = [...facetIds].flatMap((id) => {
      const value = refs.values.get(id)
      return value ? [{ attributeId: value.attributeId, attributeValueId: id }] : []
    })
    await this.productAttributes.replaceFromFeed(trx, product, feedRows)

    const { tombstones, variantImageIds } =
      images === null
        ? { tombstones: [], variantImageIds: [] }
        : await this.syncImages(trx, product, images)

    const variantInputs = this.variantInputs(normalized, valuesBySku)
    await this.variants.sync(
      trx,
      product,
      variantInputs,
      this.priceTierInputs(normalized, variantInputs)
    )

    await this.syncPackaging(trx, product, normalized)
    await this.syncFeedExtras(trx, product, normalized)
    // Documents d'abord : les zones de marquage pointent leurs gabarits.
    const documentTombstones = await this.syncDocuments(trx, product, documents)
    const markingTombstones = await this.syncMarking(trx, product, {
      normalized,
      refs,
      images: markingImages,
    })

    product.stockStatus = this.stock.deriveStatus(
      variantInputs.map((input) => ({ isActive: true, stockStatus: input.stockStatus ?? null }))
    )
    await this.certifications.syncFromFeed(
      trx,
      product,
      productCertificationIds(normalized, refs.certifications)
    )
    // Labels éco importés ou saisis au formulaire : tous comptent pour `is_eco`.
    product.isEco = this.eco.deriveIsEco({
      recycledContentPercent: product.recycledContentPercent,
      materialSlugs: materialIds.map((id) => refs.values.get(id)?.slug ?? ''),
      hasEcoCertification: await this.certifications.hasEcoCertification(trx, product),
    })
    await product.save()

    return {
      productId: product.id,
      created: !existing,
      isActive: product.isActive,
      needsTranslation,
      tombstones: [...tombstones, ...documentTombstones, ...markingTombstones],
      variantImageIds,
    }
  }

  /** Documents PDF du flux (`null` = laissés tels quels) ; pierres tombales à purger. */
  private async syncDocuments(
    trx: TransactionClientContract,
    product: Product,
    documents: ResolvedFeedDocuments | null
  ): Promise<number[]> {
    if (documents === null) return []
    return this.documents.syncFromFeed(trx, product, documents)
  }

  /**
   * Zones et grille de marquage, gabarits rattachés aux documents tout juste
   * synchronisés ; pierres tombales des photos de zone à purger.
   */
  private async syncMarking(
    trx: TransactionClientContract,
    product: Product,
    { normalized, refs, images }: SupplierMarkingSync
  ): Promise<number[]> {
    const templateUrls = markingTemplateDocuments(normalized.markingPositions).map(({ url }) => url)
    const templateIds = await this.documents.templateIds(trx, product, templateUrls)
    const { positions, tiers } = this.markingInputs(normalized, refs, { templateIds, images })
    return this.marking.sync(trx, product, positions, tiers)
  }

  /**
   * Date de sortie à écrire : celle du flux quand il la fournit ; sinon la date
   * déjà en base, ou la date d'import pour une nouveauté à la création.
   */
  private releasedAt(normalized: NormalizedProduct, existing: Product | null): DateTime | null {
    const date = isoDate(normalized.releasedAt)
    if (date !== null) return DateTime.fromISO(date, { zone: 'utc' })
    if (existing) return existing.releasedAt
    return normalized.lifecycleStatus === 'new' ? DateTime.now() : null
  }

  /**
   * Fin de validité de la grille de marquage : toujours celle du flux (écrasée
   * à chaque import, `null` sans échéance). La validité des prix produit
   * (`price_valid_until`) est recalculée par `ProductVariantService`.
   */
  private markingPriceValidUntil(normalized: NormalizedProduct): DateTime | null {
    const date = openEndedDate(normalized.markingPriceValidUntil)
    return date === null ? null : DateTime.fromISO(date, { zone: 'utc' })
  }

  /**
   * Slug libre, suffixé `-2`, `-3`… au besoin : deux codes fournisseur peuvent
   * donner le même slug (`AB 12` / `AB-12`) ou heurter une fiche existante.
   */
  private async uniqueSlug(trx: TransactionClientContract, base: string): Promise<string> {
    // Une seule lecture, quel que soit le nombre de collisions (issue #248) :
    // le suffixe libre se calcule en mémoire.
    // Le `LIKE` par préfixe est servi par `products_slug_pattern_index` ; la
    // regex ne garde que les suffixes numériques (pas les codes voisins).
    const taken = await Product.query({ client: trx })
      .where((query) => {
        query.where('slug', base).orWhere((suffixed) => {
          suffixed
            .whereLike('slug', suffixedSlugPattern(base))
            .whereRaw('slug ~ ?', [numberedSlugRegex(base)])
        })
      })
      .select('slug')
      .pojo<{ slug: string }>()
    return firstFreeSlug(
      base,
      taken.map((row) => row.slug)
    )
  }

  private variantInputs(
    normalized: NormalizedProduct,
    valuesBySku: Map<string, VariantAttributeValueIds>
  ): ProductVariantInput[] {
    const seen = new Set<string>()
    const today = DateTime.now().toFormat('yyyy-MM-dd')
    return normalized.variants
      .filter((variant) => variant.sku !== '' && !seen.has(variant.sku) && seen.add(variant.sku))
      .map((variant) => {
        const quantity = variant.stockQuantity
        const feedFields = variantFeedFields(variant)
        return {
          sku: variant.sku.slice(0, 100),
          isActive: true,
          gtin: variant.gtin?.slice(0, 14) ?? null,
          stockQuantity: quantity === null ? null : Math.round(quantity),
          // Stock à zéro avec un réassort à venir : « sur commande ». Une date
          // passée reste enregistrée mais n'annonce plus rien.
          stockStatus: stockStatusFromQuantity(
            quantity,
            isUpcomingDate(feedFields.nextArrivalDate ?? null, today)
          ),
          ...feedFields,
          attributeValueIds: valuesBySku.get(variant.sku)?.variant ?? [],
        }
      })
  }

  /** Paliers du produit + paliers propres aux variantes dont la grille diffère. */
  private priceTierInputs(
    normalized: NormalizedProduct,
    variants: ProductVariantInput[]
  ): ProductPriceTierInput[] {
    const kept = new Set(variants.map((variant) => variant.sku))
    const tiers: ProductPriceTierInput[] = normalized.priceTiers.map((tier) => ({
      minQuantity: tier.minQuantity,
      unitPrice: tier.unitPrice,
    }))
    for (const variant of normalized.variants) {
      if (!kept.has(variant.sku) || variant.priceTiers.length === 0) continue
      if (sameTiers(variant.priceTiers, normalized.priceTiers)) continue
      kept.delete(variant.sku)
      for (const tier of variant.priceTiers) {
        tiers.push({
          variantSku: variant.sku,
          minQuantity: tier.minQuantity,
          unitPrice: tier.unitPrice,
        })
      }
    }
    return tiers
  }

  /**
   * Positions et grille de marquage. Une technique non reconnue est ignorée
   * (signalée dans le bilan) ; la grille est par technique, la première
   * position qui la propose fait foi.
   */
  private markingInputs(
    normalized: NormalizedProduct,
    refs: SupplierReferences,
    media: SupplierMarkingMedia
  ): { positions: ProductMarkingPositionInput[]; tiers: ProductMarkingPriceTierInput[] } {
    const pricedTechniques = new Set<number>()
    const tiers: ProductMarkingPriceTierInput[] = []
    const positions = normalized.markingPositions.map((position) => {
      const seen = new Set<number>()
      const matched = position.techniques.map((technique) => ({
        technique,
        id: refs.techniques.match(technique.label),
      }))
      // Une seule technique « par défaut » par position : la première que le
      // flux marque ainsi (deux libellés peuvent désigner la même technique).
      const defaultId =
        matched.find(({ technique, id }) => technique.isDefault && id !== null)?.id ?? null
      const techniques = matched.flatMap(({ technique, id }) => {
        if (id === null || seen.has(id)) return []
        seen.add(id)
        if (!pricedTechniques.has(id)) {
          pricedTechniques.add(id)
          const quantities = new Set<number>()
          for (const tier of technique.priceTiers) {
            if (quantities.has(tier.minQuantity)) continue
            quantities.add(tier.minQuantity)
            tiers.push({
              markingTechniqueId: id,
              minQuantity: tier.minQuantity,
              unitPrice: tier.unitPrice,
            })
          }
        }
        return [
          {
            markingTechniqueId: id,
            maxColors: technique.maxColors,
            defaultSetupCharge: technique.setupCharge,
            isDefault: id === defaultId,
          },
        ]
      })
      return {
        name: position.name.slice(0, 255),
        maxWidthMm: position.maxWidthMm,
        maxHeightMm: position.maxHeightMm,
        ...markingPositionMedia(position, media),
        techniques,
      }
    })
    return { positions, tiers }
  }

  /**
   * Champs du flux sans colonne (`product_feed_extras`), réécrits seulement
   * s'ils ont changé. Rien pour un connecteur qui n'en fournit pas.
   */
  private async syncFeedExtras(
    trx: TransactionClientContract,
    product: Product,
    normalized: NormalizedProduct
  ): Promise<void> {
    if (!normalized.feedExtras) return
    await this.feedExtras.sync(trx, {
      productId: product.id,
      supplierId: product.supplierId,
      extras: normalized.feedExtras,
    })
  }

  private async syncPackaging(
    trx: TransactionClientContract,
    product: Product,
    normalized: NormalizedProduct
  ): Promise<void> {
    // Aucun champ renseigné : la ligne existante n'est pas touchée.
    const columns = packagingColumns(normalized.packaging)
    if (columns === null) return
    await ProductPackaging.updateOrCreate({ productId: product.id }, columns, { client: trx })
  }

  /**
   * Images retenues (galerie puis images de variantes, dédoublonnées), au plus
   * `maxImagesPerProduct`. Chacune est copiée dans Cellar (clé sha256,
   * dédoublonnage) — jamais d'URL fournisseur servie —, sauf si elle l'a déjà été pour cette fiche
   * (même URL source) : elle est alors réutilisée **sans re-téléchargement**.
   *
   * Un téléchargement en échec (timeout, 5xx) renvoie `null` : la galerie
   * existante est laissée intacte (le prochain import réessaiera) plutôt que
   * remplacée par une galerie amputée. Une réponse qui n'est pas une image
   * (échec déterministe) est seulement écartée.
   */
  private async resolveImages(
    supplier: Supplier,
    normalized: NormalizedProduct
  ): Promise<ResolvedSupplierImage[] | null> {
    const seen = new Set<string>()
    const candidates = [
      ...normalized.images,
      ...normalized.variants.flatMap((variant) => variant.images),
    ]
      .filter((image) => !seen.has(image.url) && seen.add(image.url))
      .slice(0, supplierFeedsConfig.maxImagesPerProduct)

    const alreadyStored = await this.storedImages(supplier, normalized.externalId)
    const resolved: ResolvedSupplierImage[] = []
    const fresh: number[] = []
    try {
      for (const image of candidates) {
        const known = alreadyStored.get(image.url)
        if (known) {
          resolved.push({ ...known, sourceUrl: image.url, role: image.role })
          continue
        }
        let download: { content: Buffer; mimeType: string }
        try {
          download = await this.http.getBuffer(image.url)
        } catch (error) {
          logger.warn(
            { err: error, externalId: normalized.externalId },
            'supplier image download failed, gallery left untouched'
          )
          await this.storage.discard(fresh)
          return null
        }
        const type = feedImageType(download.mimeType, download.content)
        if (!type) continue
        const object = await this.storage.storeContent(
          download.content,
          type.extension,
          type.mimeType
        )
        fresh.push(object.id)
        resolved.push({
          url: this.storage.urlFor(object),
          sourceUrl: image.url,
          role: image.role,
          storageObjectId: object.id,
        })
      }
    } catch (error) {
      await this.storage.discard(fresh)
      throw error
    }
    return resolved
  }

  /** Images de la fiche déjà copiées dans Cellar, par URL source. */
  private async storedImages(
    supplier: Supplier,
    externalId: string
  ): Promise<Map<string, { url: string; storageObjectId: number }>> {
    const rows = await ProductImage.query()
      .select('sourceUrl', 'secureUrl', 'storageObjectId')
      .whereNotNull('sourceUrl')
      .whereNotNull('storageObjectId')
      .whereHas('product', (query) =>
        query.where('supplierId', supplier.id).where('externalId', externalId)
      )
    const stored = new Map<string, { url: string; storageObjectId: number }>()
    for (const row of rows) {
      if (row.sourceUrl && row.storageObjectId) {
        stored.set(row.sourceUrl, { url: row.secureUrl, storageObjectId: row.storageObjectId })
      }
    }
    return stored
  }

  /**
   * Galerie : inchangée si les mêmes images (URL source + objet Cellar)
   * reviennent dans le même ordre (seuls rôle et URL source sont recalés) ;
   * sinon remplacée. Les nouvelles lignes sont écrites **avant** la libération des anciens objets, pour qu'un objet
   * dédoublonné encore référencé ne soit jamais libéré. Renvoie les pierres
   * tombales à purger après le commit et les images dont les variantes
   * (miniatures) sont à générer.
   */
  private async syncImages(
    trx: TransactionClientContract,
    product: Product,
    images: ResolvedSupplierImage[]
  ): Promise<SupplierImageSync> {
    const current = await ProductImage.query({ client: trx })
      .where('productId', product.id)
      .orderBy('position')
    // Comparaison par URL source (repli sur `secure_url` pour les lignes
    // antérieures à `source_url`) et par objet Cellar.
    const unchanged =
      current.length === images.length &&
      current.every(
        (image, index) =>
          (image.sourceUrl ?? image.secureUrl) === images[index].sourceUrl &&
          image.storageObjectId === images[index].storageObjectId
      )

    if (unchanged) {
      for (const [index, image] of current.entries()) {
        const { role, sourceUrl } = images[index]
        if (image.role === role && image.sourceUrl === sourceUrl) continue
        await image.useTransaction(trx).merge({ role, sourceUrl }).save()
      }
      const variants = await this.currentVariants(trx, current)
      product.imageUrl = images[0]?.url ?? null
      // Variante `card` de l'image principale déjà générée (#334).
      product.cardImageUrl = findVariantUrl(
        variants.filter((variant) => variant.productImageId === current[0]?.id),
        'card'
      )
      return { tombstones: [], variantImageIds: imageIdsMissingVariants(current, variants) }
    }

    const derived = current.length
      ? await ProductImageVariant.query({ client: trx }).whereIn(
          'productImageId',
          current.map((image) => image.id)
        )
      : []
    const released = [
      ...current.map((image) => image.storageObjectId),
      ...derived.map((variant) => variant.storageObjectId),
    ].filter((id): id is number => id !== null)

    if (current.length > 0) {
      // Variantes d'image en cascade ; `product_variants.image_id` repasse à NULL.
      await ProductImage.query({ client: trx }).where('productId', product.id).delete()
    }
    const created = await ProductImage.createMany(
      images.map((image, position) => ({
        productId: product.id,
        secureUrl: image.url,
        sourceUrl: image.sourceUrl,
        storageObjectId: image.storageObjectId,
        role: image.role,
        position,
      })),
      { client: trx }
    )
    product.imageUrl = images[0]?.url ?? null
    // Nouvelles images : leur variante `card` est à générer (le job la renseigne).
    product.cardImageUrl = null

    const tombstones: Array<number | null> = []
    for (const id of released) tombstones.push(await this.storage.release(trx, id))
    return { tombstones, variantImageIds: created.map((image) => image.id) }
  }

  /**
   * Variantes déjà générées d'une galerie inchangée : celles qui manquent (job
   * en échec, import antérieur) sont à replanifier, et la variante `card` de
   * l'image principale alimente les cartes.
   */
  private async currentVariants(
    trx: TransactionClientContract,
    images: ProductImage[]
  ): Promise<ProductImageVariant[]> {
    if (images.length === 0) return []
    return ProductImageVariant.query({ client: trx })
      .select('productImageId', 'name', 'url')
      .whereIn(
        'productImageId',
        images.map((image) => image.id)
      )
  }
}
