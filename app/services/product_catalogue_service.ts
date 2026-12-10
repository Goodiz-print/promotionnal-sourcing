import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Product from '#models/product'
import Category from '#models/category'
import Attribute from '#models/attribute'
import type { ModelPaginatorContract } from '@adonisjs/lucid/types/model'
import ReferenceDataService from '#services/reference_data_service'
import { applyProductCeilings, applyProductRangeFilters } from '#services/product_range_filters'
import { freezeSharedModel } from '#shared/helpers/reference_data'
import { orderCategoriesAsTree } from '#shared/helpers/category_tree'
import { pickCeilings } from '#shared/helpers/catalogue_filters'
import { NEW_PRODUCT_WINDOW_DAYS, type ProductDirectoryFilters } from '#shared/types/product'
import type { ProductSearchSort } from '#shared/types/search'

interface ListOptions extends ProductDirectoryFilters {
  page: number
  perPage: number
  /** Tri de la navigation ; absent ou `relevance` : ordre stable par slug. */
  sort?: ProductSearchSort | null
}

/**
 * Ordre SQL de chaque tri de la navigation sans terme (les valeurs absentes en
 * fin de liste). `relevance` n'a pas de sens sans terme : ordre par slug seul.
 * `price_asc` / `price_desc` : prix unitaire du premier palier (plus petite quantité).
 */
const FIRST_TIER_PRICE = `(SELECT unit_price FROM product_price_tiers t WHERE t.product_id = products.id ORDER BY t.min_quantity, t.unit_price LIMIT 1)`

const BROWSE_ORDER: Record<ProductSearchSort, string | null> = {
  relevance: null,
  price_asc: `${FIRST_TIER_PRICE} ASC NULLS LAST`,
  price_desc: `${FIRST_TIER_PRICE} DESC NULLS LAST`,
  newest: 'products.released_at DESC NULLS LAST',
  moq_asc: 'products.min_quantity ASC NULLS LAST',
}

/**
 * Catalogue public des produits. Toute la logique ORM vit ici (controllers
 * fins). Ne renvoie que les produits actifs, et jamais ceux d'une
 * organisation archivée.
 */
@inject()
export default class ProductCatalogueService {
  constructor(private referenceData: ReferenceDataService) {}

  /**
   * Liste paginée + filtrable :
   * - navigation sans terme de recherche (la recherche par terme est servie par
   *   `ProductSearchService`, ADR 0002) ;
   * - filtre catégorie et made-in-Europe ;
   * - facettes attributs en **ET fiable** (un `whereHas` par valeur → chaque
   *   contrainte est combinée en `AND`, cf. `docs/catalogue.md`).
   */
  list(options: ListOptions): Promise<ModelPaginatorContract<Product>> {
    const { page, perPage } = options
    const query = this.filtered(options).preload('translations')

    const order = BROWSE_ORDER[options.sort ?? 'relevance']
    if (order) query.orderByRaw(order)

    return query.orderBy('slug').paginate(page, perPage)
  }

  /**
   * Parmi `productIds`, les produits visibles qui respectent **tous** les filtres
   * de navigation — pour les produits sponsorisés d'une navigation sans terme
   * de recherche (cf. `docs/ads.md`). Mêmes règles que `list`.
   */
  async matching(filters: ProductDirectoryFilters, productIds: number[]): Promise<Product[]> {
    if (productIds.length === 0) return []
    return this.filtered(filters).whereIn('products.id', productIds).preload('translations')
  }

  /**
   * Produits visibles par identifiant, traductions préchargées (blocs
   * sponsorisés de l'accueil et de la fiche produit).
   */
  async visibleByIds(productIds: number[]): Promise<Product[]> {
    if (productIds.length === 0) return []
    return this.visibleForRfq().whereIn('products.id', productIds).preload('translations')
  }

  /** Requête des produits visibles respectant les filtres de navigation (ET fiable). */
  private filtered(filters: ProductDirectoryFilters) {
    const {
      categoryId,
      madeInEurope,
      attributeValueIds,
      certificationIds,
      markingTechniqueIds,
      supplierIds,
      originZones,
      stockStatuses,
      priceBuckets,
      moqBuckets,
      attributeRanges,
      newOnly,
      ecoOnly,
    } = filters

    // Nouveautés (écart 5) : début de la fenêtre récente.
    const newThreshold = newOnly
      ? DateTime.now().minus({ days: NEW_PRODUCT_WINDOW_DAYS }).startOf('day')
      : null

    return (
      Product.query()
        .where('isActive', true)
        .withScopes((scopes) => {
          scopes.fromLiveOrganization()
          scopes.notRejected()
        })
        .if(categoryId, (q) => q.where('categoryId', categoryId!))
        .if(madeInEurope, (q) => q.where('madeInEurope', true))
        .if(attributeValueIds.length > 0, (q) => {
          for (const valueId of attributeValueIds) {
            q.whereHas('attributeValues', (av) => av.where('attribute_values.id', valueId))
          }
        })
        // Labels de conformité (écart 4, ÉTAPE 6) : ET fiable, un `whereHas` par
        // label → chaque contrainte combinée en AND (le produit porte *tous* les
        // labels cochés). Mêmes résultats que le filtre du moteur.
        .if(certificationIds.length > 0, (q) => {
          for (const certificationId of certificationIds) {
            q.whereHas('certifications', (c) => c.where('certifications.id', certificationId))
          }
        })
        // Techniques de marquage : ET fiable, un `whereHas` par technique cochée.
        .if(markingTechniqueIds.length > 0, (q) =>
          markingTechniqueIds.forEach((techniqueId) =>
            q.whereHas('markingPositions', (positions) =>
              positions.whereHas('techniques', (rows) =>
                rows.where('marking_technique_id', techniqueId)
              )
            )
          )
        )
        // Fournisseurs : OU entre les fiches cochées.
        .if(supplierIds.length > 0, (q) => q.whereIn('supplierId', supplierIds))
        // Provenance à 3 états (écart 9) : OU entre les zones cochées.
        .if(originZones.length > 0, (q) => q.whereIn('originZone', originZones))
        // Statut de stock (plan L98) : OU entre les statuts cochés ; colonne dérivée
        // agrégée au niveau produit. Mêmes résultats que le filtre du moteur.
        .if(stockStatuses.length > 0, (q) => q.whereIn('stockStatus', stockStatuses))
        // Tranches numériques (plan L125) : prix, MOQ et attributs EAV, `[min, max[`.
        // Mêmes résultats que le filtre du moteur (`applyProductRangeFilters`).
        .if(priceBuckets.length > 0 || moqBuckets.length > 0 || attributeRanges.length > 0, (q) =>
          applyProductRangeFilters(q, { priceBuckets, moqBuckets, attributeRanges })
        )
        // Nouveautés (écart 5).
        .if(newThreshold, (q) => q.where('releasedAt', '>=', newThreshold!.toSQLDate()!))
        // Éco-responsable (écart 4) : filtre dérivé booléen.
        .if(ecoOnly, (q) => q.where('isEco', true))
        // Plafonds libres (prix, MOQ, délai), bornes incluses.
        .if(true, (q) => applyProductCeilings(q, pickCeilings(filters)))
    )
  }

  /**
   * Fiche produit par slug : traductions + fournisseur, catégorie et facettes
   * (attribut + valeur) localisés. `null` si introuvable/inactif.
   *
   * Seuls les **liens** vers les données de référence sont préchargés (lignes
   * d'attribut, certifications, techniques des positions et de la grille) :
   * catégorie, attributs, valeurs et techniques, avec leurs traductions, sont
   * rattachés depuis le cache (`ReferenceDataService.attachToProduct`, #338).
   */
  async findBySlug(slug: string): Promise<Product | null> {
    const product = await Product.query()
      .where('slug', slug)
      .where('isActive', true)
      .withScopes((scopes) => {
        scopes.fromLiveOrganization()
        scopes.notRejected()
      })
      .preload('translations')
      .preload('images', (images) => images.orderBy('position').preload('variants'))
      .preload('variants', (variants) =>
        variants.where('isActive', true).orderBy('id').preload('attributes')
      )
      .preload('priceTiers', (tiers) => tiers.orderBy('minQuantity'))
      .preload('documents', (documents) =>
        documents.whereNotNull('storageObjectId').preload('storageObject').orderBy('id')
      )
      .preload('supplier', (supplier) => supplier.preload('translations'))
      .preload('productAttributes')
      // Labels de conformité (écart 4) : traductions rattachées depuis le cache.
      .preload('certifications')
      // Conditionnement / logistique (écart 3) : relation 1:1.
      .preload('packaging')
      // Marquage structuré (écart 2) : positions (et leurs techniques) + grille de
      // prix de marquage, groupée par technique puis quantité croissante (chaque
      // échelle dégressive reste lisible d'un bloc). Donnée de fiche, jamais un filtre.
      .preload('markingPositions', (positions) =>
        positions.orderBy('position').preload('techniques', (rows) => rows.orderBy('id'))
      )
      .preload('markingPriceTiers', (tiers) =>
        tiers.orderBy('markingTechniqueId').orderBy('minQuantity')
      )
      .first()

    if (product) await this.referenceData.attachToProduct(product)
    return product
  }

  /**
   * Produit visible du catalogue, par identifiant — pour pré-remplir une ligne
   * de demande de devis. Mêmes règles de visibilité que la fiche publique : un
   * produit inactif, rejeté ou d'une organisation archivée n'est pas
   * demandable.
   */
  findForRfq(id: number): Promise<Product | null> {
    return this.visibleForRfq()
      .where('products.id', id)
      .preload('translations')
      .preload('supplier', (supplier) => supplier.preload('organization'))
      .first()
  }

  /**
   * Produits demandables : actifs, d'une organisation vivante et non rejetés.
   */
  private visibleForRfq() {
    return Product.query()
      .where('isActive', true)
      .withScopes((scopes) => {
        scopes.fromLiveOrganization()
        scopes.notRejected()
      })
  }

  /**
   * Catégories ayant au moins un produit actif (pour le filtre catégorie).
   * Liste calculée gardée en cache le temps de sa durée de vie (#338) : un
   * produit activé ou désactivé y apparaît au plus tard à son expiration.
   */
  availableCategories(): Promise<readonly Category[]> {
    return this.referenceData.remember('availableCategories', () => this.loadAvailableCategories())
  }

  private async loadAvailableCategories(): Promise<readonly Category[]> {
    const categories = await Category.query()
      .whereHas('products', (products) =>
        products
          .where('isActive', true)
          .whereHas('supplier', (supplier) =>
            supplier.whereDoesntHave('organization', (organization) =>
              organization.whereNotNull('archivedAt')
            )
          )
      )
      .preload('translations')
    // `position` est relatif aux sœurs : on suit l'arbre plutôt qu'un tri plat.
    // Liste partagée entre requêtes : tableau et modèles figés.
    return Object.freeze(
      orderCategoriesAsTree(categories).map((entry) => freezeSharedModel(entry.category))
    )
  }

  /**
   * Catégories mises en avant sur l'accueil : les premières catégories ayant
   * au moins un produit actif (même règle de visibilité que le filtre).
   */
  async featuredCategories(limit: number): Promise<Category[]> {
    const categories = await this.availableCategories()
    return categories.slice(0, limit)
  }

  /**
   * Attributs filtrables avec leurs valeurs (pour la barre de facettes).
   */
  filterableAttributes(): Promise<Attribute[]> {
    return Attribute.query()
      .where('isFilterable', true)
      .preload('translations')
      .preload('values', (values) => values.preload('translations').orderBy('slug'))
      .orderBy('slug')
  }
}
