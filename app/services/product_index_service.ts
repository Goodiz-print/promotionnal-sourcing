import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import searchConfig from '#config/search'
import Product from '#models/product'
import type MarkingTechnique from '#models/marking_technique'
import type ProductAttribute from '#models/product_attribute'
import SearchEngine from '#services/search/search_engine'
import ProductOriginService from '#services/product_origin_service'
import ProductEcoService from '#services/product_eco_service'
import ProductStockService from '#services/product_stock_service'
import ImageEmbeddingService from '#services/image_embedding_service'
import { resolveTranslation } from '#shared/helpers/translations'
import { distinctValues, embeddingNames, localizedLists } from '#shared/helpers/search_document'
import { MATERIAL_ATTRIBUTE_SLUG } from '#shared/types/certification'
import type { ContentLocale } from '#shared/types/i18n'
import type { DefaultOriginScope } from '#shared/types/organization'
import {
  FLAG_FACET_VALUE,
  type ProductSearchDocument,
  type ProductSyncResult,
} from '#shared/types/search'

/** Rappel d'avancement d'une indexation : nombre de produits parcourus depuis le début. */
export type IndexProgress = (scanned: number) => Promise<void> | void

/**
 * Synchronisation PostgreSQL → index de recherche (#112).
 *
 * PostgreSQL est la source de vérité : ce service **reconstruit** le document
 * d'un produit à partir de la base à chaque passage, jamais à partir d'un état
 * mémorisé. Il est donc idempotent — rejouer un lot (reprise après échec,
 * doublon de job) donne le même index — et sûr dans le désordre : le dernier
 * passage reflète toujours l'état courant de la base.
 *
 * Un produit devenu invisible (inactif, rejeté, fiche sans organisation,
 * organisation archivée ou rejetée) sort de l'index, mêmes règles que la fiche
 * publique.
 */
/** Longueur maximale du début de description envoyé au modèle d'embeddings. */
const DESCRIPTION_LENGTH = 300

@inject()
export default class ProductIndexService {
  constructor(
    private engine: SearchEngine,
    private origin: ProductOriginService,
    private eco: ProductEcoService,
    private stock: ProductStockService,
    private imageEmbeddings: ImageEmbeddingService
  ) {}

  get enabled(): boolean {
    return this.engine.enabled
  }

  /**
   * Aligne l'index sur la base pour ces produits : les visibles sont (ré)écrits,
   * les autres — y compris supprimés — sont retirés.
   */
  async sync(productIds: number[]): Promise<ProductSyncResult> {
    const ids = [...new Set(productIds)]
    if (ids.length === 0) return { indexed: 0, removed: 0 }

    const documents = await this.documentsFor(ids)
    const present = new Set(documents.map((document) => document.id))
    const gone = ids.filter((id) => !present.has(id))

    await this.engine.upsert(documents)
    await this.engine.remove(gone)
    return { indexed: documents.length, removed: gone.length }
  }

  /**
   * Aligne l'index pour tous les produits d'une organisation — son archivage ou
   * sa modération change la visibilité de tout son catalogue.
   */
  async syncOrganization(organizationId: number): Promise<ProductSyncResult> {
    const rows = await db
      .from('products')
      .join('suppliers', 'suppliers.id', 'products.supplier_id')
      .where('suppliers.organization_id', organizationId)
      .select('products.id')

    const total: ProductSyncResult = { indexed: 0, removed: 0 }
    const ids = rows.map((row: { id: number }) => row.id)
    for (let from = 0; from < ids.length; from += searchConfig.batchSize) {
      const result = await this.sync(ids.slice(from, from + searchConfig.batchSize))
      total.indexed += result.indexed
      total.removed += result.removed
    }
    return total
  }

  /**
   * Aligne l'index pour tous les produits d'un fournisseur (réindexation ciblée
   * depuis le back-office, #176) : par lots, sans reconstruire l'index entier.
   */
  async syncSupplier(supplierId: number, onProgress?: IndexProgress): Promise<ProductSyncResult> {
    const total: ProductSyncResult = { indexed: 0, removed: 0 }
    let afterId = 0
    let scanned = 0
    for (;;) {
      const rows = await db
        .from('products')
        .where('supplier_id', supplierId)
        .where('id', '>', afterId)
        .orderBy('id')
        .limit(searchConfig.batchSize)
        .select('id')
      if (rows.length === 0) return total

      afterId = rows[rows.length - 1].id
      const result = await this.sync(rows.map((row: { id: number }) => row.id))
      total.indexed += result.indexed
      total.removed += result.removed
      scanned += rows.length
      await onProgress?.(scanned)
    }
  }

  /**
   * Retire de l'index tous les produits des fiches fournisseur **non
   * rattachées** à une organisation (#240) : ils ne sont plus publiés. Retrait
   * direct par identifiant, par lots, sans recalculer de document ; idempotent
   * (retirer un document absent est sans effet). Renvoie le nombre de produits
   * retirés.
   */
  async removeUnlinkedProducts(onProgress?: IndexProgress): Promise<number> {
    return this.removeUnlinkedFrom(0, 0, onProgress)
  }

  /**
   * Un lot après `afterId`, puis le suivant. Récursif plutôt qu'une boucle
   * (règle « readability ») : la profondeur reste le nombre de lots.
   */
  private async removeUnlinkedFrom(
    afterId: number,
    removed: number,
    onProgress?: IndexProgress
  ): Promise<number> {
    const ids = await this.unlinkedProductIds(afterId)
    if (ids.length === 0) return removed

    await this.engine.remove(ids)
    await onProgress?.(removed + ids.length)
    return this.removeUnlinkedFrom(ids[ids.length - 1], removed + ids.length, onProgress)
  }

  /** Lot de produits dont la fiche fournisseur n'a pas d'organisation. */
  private async unlinkedProductIds(afterId: number): Promise<number[]> {
    const rows: { id: number }[] = await db
      .from('products')
      .join('suppliers', 'suppliers.id', 'products.supplier_id')
      .whereNull('suppliers.organization_id')
      .where('products.id', '>', afterId)
      .orderBy('products.id')
      .limit(searchConfig.batchSize)
      .select('products.id')
    return rows.map((row) => row.id)
  }

  /** Nombre de produits à parcourir pour une réindexation (tous, ou ceux d'un fournisseur). */
  async countProducts(supplierId?: number): Promise<number> {
    const query = db.from('products')
    if (supplierId !== undefined) query.where('supplier_id', supplierId)
    const row = await query.count('* as total').first()
    return Number(row?.total ?? 0)
  }

  /**
   * Identifiants des produits que l'index doit contenir (visibles, mêmes règles
   * que la fiche publique), par lots, pour mesurer l'écart avec l'index (#176).
   */
  async *visibleProductIds(): AsyncGenerator<number[]> {
    let afterId = 0
    for (;;) {
      const rows = await this.visibleProducts()
        .where('products.id', '>', afterId)
        .orderBy('products.id')
        .limit(searchConfig.batchSize)
        .select('products.id')
      if (rows.length === 0) return
      afterId = rows[rows.length - 1].id
      yield rows.map((row) => row.id)
    }
  }

  /**
   * Reconstruit tout l'index depuis la base (`search:reindex`). Parcours par
   * identifiant croissant, par lots : la mémoire reste bornée quel que soit le
   * volume. L'échange d'index est atomique (cf. `SearchEngine#replaceAll`) : un
   * échec laisse l'ancien index en place, la commande peut être relancée.
   * `onProgress` reçoit le nombre de produits parcourus (suivi du back-office).
   */
  async reindexAll(onProgress?: IndexProgress): Promise<number> {
    return this.engine.replaceAll(this.allDocuments(onProgress))
  }

  private async *allDocuments(onProgress?: IndexProgress): AsyncGenerator<ProductSearchDocument[]> {
    let afterId = 0
    let scanned = 0
    for (;;) {
      const rows = await Product.query()
        .where('id', '>', afterId)
        .orderBy('id')
        .limit(searchConfig.batchSize)
        .select('id')
      if (rows.length === 0) return

      afterId = rows[rows.length - 1].id
      const documents = await this.documentsFor(rows.map((row) => row.id))
      scanned += rows.length
      if (documents.length > 0) yield documents
      await onProgress?.(scanned)
    }
  }

  /** Documents des produits **visibles** parmi ces identifiants. */
  private async documentsFor(ids: number[]): Promise<ProductSearchDocument[]> {
    const products = await this.visibleProducts()
      .whereIn('products.id', ids)
      .preload('translations')
      .preload('category', (category) => category.preload('translations'))
      .preload('productAttributes', (rows) =>
        rows
          .preload('attribute', (attribute) => attribute.preload('translations'))
          .preload('attributeValue', (value) =>
            value
              .preload('translations')
              // La **famille** (N1) d'une nuance (N2) : on l'émet sous
              // `attributes.<slug de la famille>` même sans ligne de facette
              // explicite (cf. `flattenedFacets`).
              .preload('parent', (parent) => parent.preload('attribute'))
          )
      )
      .preload('certifications')
      // Stock agrégé (plan L98) : seules les colonnes utiles à la dérivation.
      // … et les références (SKU, GTIN) cherchables.
      .preload('variants', (variants) =>
        variants.select('id', 'productId', 'isActive', 'stockStatus', 'sku', 'gtin')
      )
      // Techniques de marquage possibles, toutes positions confondues.
      .preload('markingPositions', (positions) =>
        positions.preload('techniques', (rows) =>
          rows.preload('technique', (technique) => technique.preload('translations'))
        )
      )
    if (products.length === 0) return []

    // Backfill : les colonnes dérivées (zone de provenance — écart 9 — et
    // « Éco-responsable » — écart 4) sont recalculées et persistées au passage.
    // PostgreSQL reste la source de vérité ; une réindexation complète rattrape
    // ainsi les fiches dont l'origine, les matières ou les labels ont changé sans
    // repasser par le formulaire. Idempotent : seules les lignes qui changent
    // sont réécrites.
    // La zone retombe sur la provenance par défaut du fournisseur (fiche sans
    // origine propre) : sans elle, chaque passage effacerait ce repli.
    const originScopes = await this.origin.defaultScopesForSuppliers(
      products.map((product) => product.supplierId)
    )
    await this.backfillDerivedColumns(products, originScopes)

    return this.withImageVectors(products.map((product) => this.toDocument(product)))
  }

  /**
   * Ajoute à chaque document les vecteurs de ses images (embedder `image`,
   * `userProvided` — ADR 0007). `null` pour un produit sans image vectorisée :
   * l'embedder exige que chaque document se prononce ; `hasImageVector` l'écarte
   * alors des recherches par photo. Similarité éteinte : les
   * documents sont rendus tels quels.
   */
  private async withImageVectors(
    documents: ProductSearchDocument[]
  ): Promise<ProductSearchDocument[]> {
    if (!this.imageEmbeddings.enabled) return documents

    const vectors = await this.imageEmbeddings.vectorsFor(documents.map((document) => document.id))
    return documents.map((document) => {
      const image = vectors.get(document.id) ?? null
      return {
        ...document,
        _vectors: { image },
        hasImageVector: image !== null && image.length > 0,
      }
    })
  }

  /**
   * Recale les colonnes dérivées (`origin_zone`, écart 9 ; `is_eco`, écart 4 ;
   * `stock_status`, plan L98) sur leur dérivation courante. Idempotent : n'écrit
   * que les lignes qui changent. Attend des produits **tout juste chargés** :
   * `$isDirty` sauverait aussi toute autre modification en cours.
   */
  private async backfillDerivedColumns(
    products: Product[],
    originScopes: Map<number, DefaultOriginScope>
  ): Promise<void> {
    for (const product of products) {
      const zone = this.origin.deriveZone(
        product.originCountry,
        product.madeInEurope,
        originScopes.get(product.supplierId)
      )
      const isEco = this.eco.deriveIsEco({
        recycledContentPercent: product.recycledContentPercent,
        // Seules les valeurs de l'attribut `material` comptent comme matière éco.
        materialSlugs: product.productAttributes.flatMap((row) =>
          row.attribute?.slug === MATERIAL_ATTRIBUTE_SLUG && row.attributeValue
            ? [row.attributeValue.slug]
            : []
        ),
        hasEcoCertification: product.certifications.some((certification) => certification.isEco),
      })
      // Stock agrégé (plan L98) : priorité au disponible, variantes actives seules.
      const stockStatus = this.stock.deriveStatus(product.variants)
      // N'écrit que si une colonne change (`$isDirty` compare à la base).
      product.merge({ originZone: zone, isEco, stockStatus })
      if (product.$isDirty) await product.save()
    }
  }

  /** Mêmes règles de visibilité que la fiche publique (`findBySlug`). */
  private visibleProducts() {
    return Product.query().withScopes((scopes) => scopes.publiclyVisible())
  }

  private toDocument(product: Product): ProductSearchDocument {
    const names: Partial<Record<ContentLocale, string>> = {}
    const descriptions: Partial<Record<ContentLocale, string>> = {}
    for (const translation of product.translations) {
      const locale = translation.locale as ContentLocale
      if (translation.name) names[locale] = translation.name
      if (translation.description) descriptions[locale] = translation.description
    }
    const activeVariants = product.variants.filter((variant) => variant.isActive)
    const techniques = ProductIndexService.markingTechniques(product)

    return {
      id: product.id,
      slug: product.slug,
      reference: product.reference,
      categoryId: product.categoryId,
      supplierId: product.supplierId,
      madeInEurope: product.madeInEurope,
      originCountry: product.originCountry,
      // Provenance dérivée (écart 9) et date de sortie en timestamp Unix pour
      // le filtre « Nouveautés » (écart 5).
      originZone: product.originZone,
      // Statut de stock agrégé (plan L98) — recalé au backfill ci-dessus.
      stockStatus: product.stockStatus,
      // Prix du palier le plus bas et MOQ (plan L125) pour les facettes à buckets
      // « Prix » / « MOQ ». Données directes (colonnes existantes), jamais dérivées :
      // `price_min` est un décimal sérialisé en chaîne → émis en nombre.
      priceMin: product.priceMin === null ? null : Number(product.priceMin),
      moq: product.minQuantity,
      releasedAt: product.releasedAt ? Math.trunc(product.releasedAt.toSeconds()) : null,
      // Filtre dérivé « Éco-responsable » (écart 4) — recalé au backfill ci-dessus.
      isEco: product.isEco,
      attributeValueIds: [
        ...new Set(
          product.productAttributes.flatMap((row) =>
            row.attributeValueId === null ? [] : [row.attributeValueId]
          )
        ),
      ],
      // Labels de conformité (écart 4, ÉTAPE 6) : facette transverse aux
      // catégories. Donnée directe (pivot `product_certifications`, préchargé),
      // jamais dérivée — `search:reindex` suffit à peupler la facette.
      certificationIds: [
        ...new Set(product.certifications.map((certification) => certification.id)),
      ],
      attributes: ProductIndexService.flattenedFacets(product),
      names,
      descriptions,
      brand: product.brand,
      keywords: localizedLists(
        product.translations.map((row) => ({ locale: row.locale, values: row.keywords ?? [] }))
      ),
      marketingPoints: localizedLists(
        product.translations.map((row) => ({
          locale: row.locale,
          values: row.marketingPoints ?? [],
        }))
      ),
      skus: distinctValues(activeVariants.map((variant) => variant.sku)),
      gtins: distinctValues(activeVariants.map((variant) => variant.gtin)),
      markingTechniques: localizedLists(
        techniques.flatMap((technique) =>
          technique.translations.map((row) => ({ locale: row.locale, values: [row.name] }))
        )
      ),
      markingTechniqueIds: techniques.map((technique) => technique.id),
      leadTimeDays: product.leadTimeDays,
      embeddingText: ProductIndexService.embeddingText(product),
    }
  }

  /**
   * Techniques de marquage possibles sur le produit, toutes positions
   * confondues, dédoublonnées. Suppose `markingPositions.techniques.technique`
   * préchargés (avec leurs traductions).
   */
  static markingTechniques(product: Product): MarkingTechnique[] {
    const techniques = product.markingPositions.flatMap((position) =>
      position.techniques.map((row) => row.technique)
    )
    return [...new Map(techniques.map((technique) => [technique.id, technique])).values()]
  }

  /**
   * Facettes **aplaties par slug d'attribut** (`attributes.color`,
   * `attributes.color-shade`…) pour les distributions de facettes et la barre de
   * filtres dépendante de la catégorie :
   *
   * - une valeur énumérée porte son **identifiant** (`attribute_values.id`) sous
   *   le slug de son attribut ;
   * - la **famille** (N1) d'une nuance (N2) est aussi émise sous le slug de la
   *   famille, dérivée du `parent_value_id` — le filtre et le compteur par
   *   famille fonctionnent même sans ligne de facette famille explicite ;
   * - un attribut numérique porte sa **valeur brute** ;
   * - un attribut oui / non porte `[1]` quand il vaut oui (rien pour un non ou une
   *   valeur inconnue) : le filtre est `attributes.<slug> = 1`.
   *
   * Suppose `productAttributes` préchargés avec `attribute`, `attributeValue` et
   * `attributeValue.parent.attribute`.
   */
  static flattenedFacets(product: Product): Record<string, number[]> {
    const entries = product.productAttributes.flatMap((row) =>
      ProductIndexService.facetEntries(row)
    )
    const bySlug = Map.groupBy(entries, ([slug]) => slug)
    return Object.fromEntries(
      [...bySlug].map(([slug, values]) => [slug, [...new Set(values.map(([, value]) => value))]])
    )
  }

  /**
   * Couples `[slug d'attribut, valeur indexée]` d'une ligne d'attribut : la
   * valeur de liste (et sa famille, pour une nuance), le nombre, ou `1` pour un
   * oui. Un non, un texte libre ou une ligne vide n'émettent rien.
   */
  private static facetEntries(row: ProductAttribute): [string, number][] {
    const value = row.attributeValue
    if (value) {
      const family: [string, number][] = value.parent
        ? [[value.parent.attribute.slug, value.parent.id]]
        : []
      return [[row.attribute.slug, value.id], ...family]
    }
    if (row.valueNumber !== null) return [[row.attribute.slug, Number(row.valueNumber)]]
    return row.valueBoolean === true ? [[row.attribute.slug, FLAG_FACET_VALUE]] : []
  }

  /**
   * Une ligne d'attribut dans le texte vectorisé : « attribut : valeur », ou le
   * seul nom de l'attribut pour un oui / non vrai. `null` : rien à citer.
   */
  private static facetText(row: ProductAttribute, locale: string): string | null {
    const attribute = resolveTranslation(row.attribute.translations, locale, {
      sourceLocale: row.attribute.sourceLocale,
    })?.name
    if (!attribute) return null
    if (row.valueBoolean === true) return attribute
    const value = row.attributeValue
      ? resolveTranslation(row.attributeValue.translations, locale, {
          sourceLocale: row.attributeValue.sourceLocale,
        })?.label
      : (row.valueString ??
        (row.valueNumber ? `${row.valueNumber} ${row.attribute.unit ?? ''}` : null))
    return value ? `${attribute} : ${value}`.trim() : null
  }

  /**
   * Texte que Meilisearch vectorise (ADR 0002, décision 4) — conçu pour la
   * recherche, pas pour l'affichage :
   *
   * 1. le nom dans la **langue source** de la fiche, puis ses traductions dans
   *    les langues du site (`embeddingNames`). Le modèle a beau être
   *    multilingue, la mesure montre qu'il rapproche mal un mot isolé d'une
   *    fiche rédigée dans une autre langue : 25 requêtes sur 44 du jeu de
   *    référence sans ces noms, 36 avec. Le vecteur est donc recalculé quand
   *    les noms traduits arrivent — une fois, ils sont écrits d'un bloc ;
   * 2. la marque : une correspondance par mots-clés sur un champ secondaire
   *    score trop bas pour passer devant les voisins sémantiques, la marque doit
   *    donc aussi porter dans le vecteur (jeu de référence `kw-marque`) ;
   * 3. la catégorie, dans la même langue ;
   * 4. les facettes « attribut : valeur » (« couleur : noir ») ; un oui / non
   *    vrai est cité par le seul nom de son attribut (« Isotherme ») ;
   * 5. le début de la description, tronqué à `DESCRIPTION_LENGTH` caractères.
   *
   * Les mots-clés de la fiche n'y entrent **pas** : dans le vecteur, ils
   * rapprochent des fiches sans rapport (jeu de référence `typo-ballpoint`).
   *
   * Suppose `translations`, `category` et `productAttributes` (avec leurs
   * traductions) préchargés. Les libellés absents dans la langue source
   * retombent sur la langue par défaut, puis sur la première traduction.
   */
  static embeddingText(product: Product): string {
    const locale = product.sourceLocale || 'fr'
    const name = resolveTranslation(product.translations, locale)

    const facets = product.productAttributes.flatMap((row) => {
      const text = ProductIndexService.facetText(row, locale)
      return text ? [text] : []
    })

    const description = name?.description?.trim().slice(0, DESCRIPTION_LENGTH)
    const category = product.category
      ? resolveTranslation(product.category.translations, locale, {
          sourceLocale: product.category.sourceLocale,
        })?.name
      : null

    const names = embeddingNames(product.translations, locale)
    return [
      ...(names.length > 0 ? names : [name?.name]),
      product.brand,
      category,
      ...facets,
      description,
    ]
      .filter((part): part is string => Boolean(part))
      .join('\n')
  }
}
