import { inject } from '@adonisjs/core'
import Product from '#models/product'
import Category from '#models/category'
import Attribute from '#models/attribute'
import type { ModelPaginatorContract } from '@adonisjs/lucid/types/model'
import ReferenceDataService from '#services/reference_data_service'
import CatalogueFilterService from '#services/catalogue_filter_service'
import { applyProductFilter } from '#services/product_filter_query'
import { freezeSharedModel } from '#shared/helpers/reference_data'
import { orderCategoriesAsTree, missingParentIds } from '#shared/helpers/category_tree'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { ProductSearchFilter, ProductSearchSort } from '#shared/types/search'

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
  constructor(
    private referenceData: ReferenceDataService,
    private catalogueFilters: CatalogueFilterService
  ) {}

  /**
   * Liste paginée + filtrable : navigation sans terme de recherche (la recherche
   * par terme est servie par `ProductSearchService`, ADR 0002). OU dans un
   * filtre, ET entre filtres (ADR 0009, `docs/catalogue-filters.md`).
   */
  async list(options: ListOptions): Promise<ModelPaginatorContract<Product>> {
    const { page, perPage } = options
    const filter = await this.catalogueFilters.engineFilter(options)
    const query = this.filtered(filter).preload('translations')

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
    const filter = await this.catalogueFilters.engineFilter(filters)
    return this.filtered(filter).whereIn('products.id', productIds).preload('translations')
  }

  /**
   * Produits visibles par identifiant, traductions préchargées (blocs
   * sponsorisés de l'accueil et de la fiche produit).
   */
  async visibleByIds(productIds: number[]): Promise<Product[]> {
    if (productIds.length === 0) return []
    return this.visibleForRfq().whereIn('products.id', productIds).preload('translations')
  }

  /**
   * Requête des produits visibles respectant le filtre résolu
   * (`CatalogueFilterService.engineFilter`), rendu par le constructeur de requête
   * partagé avec la recherche (`applyProductFilter`). Synchrone : une requête
   * Lucid rendue par une fonction `async` serait exécutée par le `await`.
   */
  private filtered(filter: ProductSearchFilter) {
    const query = Product.query().withScopes((scopes) => scopes.publiclyVisible())
    applyProductFilter(query, filter)
    return query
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
      .withScopes((scopes) => scopes.publiclyVisible())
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
      // Photo et gabarit de chaque zone (lot 4c) : fichiers Cellar affichés.
      .preload('markingPositions', (positions) =>
        positions.withScopes((scopes) => scopes.forProductPage())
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
    return Product.query().withScopes((scopes) => scopes.publiclyVisible())
  }

  /**
   * Catégories du filtre catégorie : celles qui ont au moins un produit actif,
   * **et leurs parents** (l'arbre catégorie > sous-catégorie de la barre a
   * besoin du premier niveau, même sans produit direct ; choisir un parent
   * inclut ses sous-catégories). Liste calculée gardée en cache le temps de sa
   * durée de vie (#338) : un produit activé ou désactivé y apparaît au plus
   * tard à son expiration.
   */
  availableCategories(): Promise<readonly Category[]> {
    return this.referenceData.remember('availableCategories', () => this.loadAvailableCategories())
  }

  private async loadAvailableCategories(): Promise<readonly Category[]> {
    const stocked = await Category.query()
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
    const ancestors = await this.loadMissingAncestors(stocked)
    // Marque lue par `featuredCategories` : un parent ajouté pour l'arbre n'a
    // pas de produit à lui.
    ancestors.forEach((category) => (category.$extras.withoutOwnProducts = true))
    // `position` est relatif aux sœurs : on suit l'arbre plutôt qu'un tri plat.
    // Liste partagée entre requêtes : tableau et modèles figés.
    return Object.freeze(
      orderCategoriesAsTree([...stocked, ...ancestors]).map((entry) =>
        freezeSharedModel(entry.category)
      )
    )
  }

  /**
   * Ancêtres absents de `categories`, remontés niveau par niveau jusqu'aux
   * racines. Étape d'orchestration à effets (une requête par niveau manquant).
   */
  private async loadMissingAncestors(categories: readonly Category[]): Promise<Category[]> {
    const missing = missingParentIds(categories)
    if (missing.length === 0) return []
    const parents = await Category.query().whereIn('id', missing).preload('translations')
    if (parents.length === 0) return []
    const above = await this.loadMissingAncestors([...categories, ...parents])
    return [...parents, ...above]
  }

  /**
   * Catégories mises en avant sur l'accueil : les premières catégories ayant
   * au moins un produit actif (même règle de visibilité que le filtre). Les
   * parents ajoutés pour l'arbre du filtre n'en font pas partie.
   */
  async featuredCategories(limit: number): Promise<Category[]> {
    const categories = await this.availableCategories()
    return categories.filter((category) => !category.$extras.withoutOwnProducts).slice(0, limit)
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
