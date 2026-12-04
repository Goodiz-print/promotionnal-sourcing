import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import ActivityEventService from '#services/activity_event_service'
import ProductCatalogueService from '#services/product_catalogue_service'
import ProductSearchService from '#services/product_search_service'
import CatalogueFacetBarService from '#services/catalogue_facet_bar_service'
import CatalogueCertificationFacetService from '#services/catalogue_certification_facet_service'
import CatalogueMarkingFacetService from '#services/catalogue_marking_facet_service'
import CatalogueEnumFacetService from '#services/catalogue_enum_facet_service'
import CatalogueNumericFacetService from '#services/catalogue_numeric_facet_service'
import DocumentService from '#services/document_service'
import OrganizationContextService from '#services/organization_context_service'
import { isImageSearchAvailable } from '#services/vision/image_search_availability'
import QuoteCartService from '#services/quote_cart_service'
import SearchEventService from '#services/search_event_service'
import SearchFallbackService from '#services/search/search_fallback_service'
import SearchInterpretationService from '#services/search/search_interpretation_service'
import SearchReferenceService from '#services/search/search_reference_service'
import SponsoredProductService from '#services/sponsored_product_service'
import ProductTransformer from '#transformers/product_transformer'
import SponsoredProductTransformer from '#transformers/sponsored_product_transformer'
import ProductDetailTransformer from '#transformers/product_detail_transformer'
import CategoryTransformer from '#transformers/category_transformer'
import { ProductNotFoundException } from '#exceptions/catalogue_errors'
import { NoCurrentOrganizationException } from '#exceptions/organization_errors'
import type { Locale } from '#shared/types/i18n'
import { IMAGE_SEARCH_FLASH_KEY } from '#shared/types/image_search'
import type { SearchTrace } from '#shared/types/search_event'
import {
  parsePage,
  parseProductDirectoryFilters,
  parseProductSearchSort,
} from '#shared/helpers/product_search_params'
import type { ProductRfqContextType } from '#shared/types/rfq'
import { catalogueQuery } from '#shared/helpers/catalogue_filters'
import { interpretationVisitorKey } from '#shared/helpers/search_interpretation'
import { SEARCH_INTERPRET_PARAM } from '#shared/types/search_interpretation'

const PER_PAGE = 12

@inject()
export default class ProductsController {
  constructor(
    private service: ProductCatalogueService,
    private productSearch: ProductSearchService,
    private facetBar: CatalogueFacetBarService,
    private certificationFacets: CatalogueCertificationFacetService,
    private markingFacets: CatalogueMarkingFacetService,
    private numericFacets: CatalogueNumericFacetService,
    private enumFacets: CatalogueEnumFacetService,
    private documents: DocumentService,
    private organizations: OrganizationContextService,
    private quoteCart: QuoteCartService,
    private searchEvents: SearchEventService,
    private activityEvents: ActivityEventService,
    private sponsoredProducts: SponsoredProductService,
    private interpretation: SearchInterpretationService,
    private reference: SearchReferenceService,
    private fallback: SearchFallbackService
  ) {}

  /**
   * Catalogue public paginé + filtrable : recherche par terme (Meilisearch),
   * filtre catégorie / made-in-Europe, facettes attributs en ET fiable.
   */
  async index({ inertia, request, response, session, i18n, auth }: HttpContext) {
    const locale = i18n.locale as Locale
    const qs = request.qs()

    // Lecture tolérante : une valeur inconnue ou malformée est ignorée, jamais
    // une erreur (URL partagée ou mise en favori).
    const filters = parseProductDirectoryFilters(qs)
    const page = parsePage(qs.page)
    const sort = parseProductSearchSort(qs.sort)
    // Validation de la barre (`interpret=1`, jamais pendant la frappe) : la phrase
    // est interprétée, puis on redirige vers l'URL du catalogue qui porte le terme
    // résiduel et les filtres extraits. L'URL reste la source de vérité : les
    // pastilles en découlent et survivent à un rechargement.
    if (qs[SEARCH_INTERPRET_PARAM] === '1') {
      const visitor = interpretationVisitorKey(auth.user?.id, request.ip())
      const interpreted = await this.interpretation.apply(filters, locale, visitor)
      // `withQs(false)` : la query string d'origine (dont `interpret`) n'est pas reportée.
      return response
        .redirect()
        .withQs(false)
        .withQs(catalogueQuery(interpreted, sort))
        .toRoute('products.index', { locale })
    }
    // Terme issu d'une photo (recherche par image) : le contrôleur d'envoi le pose en
    // flash le temps de la redirection. Ce n'est pas un paramètre d'URL, donc non falsifiable.
    const imageSearch =
      filters.search !== null &&
      session.flashMessages.get(IMAGE_SEARCH_FLASH_KEY) === filters.search

    // Avec un terme : Meilisearch (ADR 0002). Sans terme, simple navigation par
    // catégories et filtres, servie par PostgreSQL. Moteur indisponible : la
    // recherche l'est aussi, la page le dit au lieu de répondre « aucun résultat ».
    const trace: SearchTrace = {}
    const searched = filters.search
      ? await this.productSearch.search({ ...filters, page, perPage: PER_PAGE, sort }, trace)
      : undefined
    const searchUnavailable = searched === null
    const paginator = filters.search
      ? searched
      : await this.service.list({ ...filters, page, perPage: PER_PAGE, sort })
    // Journal des recherches (#171) : mis en file, n'échoue jamais.
    await this.searchEvents.trackCatalogue({
      filters,
      page,
      mode: trace.mode ?? 'unavailable',
      total: paginator?.total ?? 0,
      user: auth.user ?? null,
      locale,
      fromImage: imageSearch,
      sessionId: session.sessionId,
    })

    // Lectures indépendantes, exécutées en parallèle (un round-trip Meilisearch
    // chacune pour les barres de facettes) :
    // - `categories` : catégories disponibles ;
    // - `facetBar` : barre pilotée par la catégorie sélectionnée — attributs
    //   filtrables résolus (propres + hérités) + compteurs (distributions de
    //   facettes). Sans catégorie, pas de filtres d'attributs (bar vide) ;
    // - `certificationFacet` : barre certifications, transverse aux catégories
    //   (écart 4, ÉTAPE 6), donc globale — disponible même sans catégorie.
    // - `markingFacet` : barre techniques de marquage, transverse aux catégories,
    //   donc globale — disponible même sans catégorie.
    // - `numericFacets` : facettes transverses prix / MOQ à buckets (plan L125),
    //   globales (comme certifications), avec compteurs par tranche.
    // - `enumFacets` : compteurs provenance / stock, pour masquer les options vides.
    // - `sponsored` : produits sponsorisés en tête de liste (cf. `docs/ads.md`),
    //   uniquement ceux qui respectent le terme cherché et tous les filtres.
    const shown = paginator?.all() ?? []
    const searchChips = await this.reference.chips(filters, locale)
    const [
      categories,
      facetBar,
      certificationFacet,
      markingFacet,
      numericFacets,
      enumFacets,
      sponsored,
      searchFallback,
    ] = await Promise.all([
      this.service.availableCategories(),
      this.facetBar.forCategory(filters.categoryId, locale, {
        search: filters.search,
        madeInEurope: filters.madeInEurope,
      }),
      this.certificationFacets.forCatalogue(filters, locale),
      this.markingFacets.forCatalogue(filters, locale),
      this.numericFacets.forCatalogue(filters),
      this.enumFacets.forCatalogue(filters),
      searchUnavailable ? [] : this.sponsoredProducts.forCatalogue(filters, page),
      // Zéro ou peu de résultats : filtres à relâcher, produits proches, catégories.
      this.fallback.forCatalogue({
        filters,
        chips: searchChips,
        sort,
        page,
        total: paginator?.total ?? 0,
        unavailable: searchUnavailable,
        shownIds: shown.map((product) => product.id),
        locale,
      }),
    ])

    return inertia.render('products/index', {
      products: {
        data: shown.map((product) => new ProductTransformer(product, locale).toObject()),
        meta: {
          total: paginator?.total ?? 0,
          perPage: paginator?.perPage ?? PER_PAGE,
          currentPage: paginator?.currentPage ?? 1,
          lastPage: paginator?.lastPage ?? 1,
        },
      },
      sponsored: sponsored.map((selection) =>
        new SponsoredProductTransformer(selection, locale).toObject()
      ),
      searchUnavailable,
      filters,
      sort,
      imageSearch,
      // Bouton d'envoi de photo : fonction active, acheteur connecté et e-mail vérifié
      // (la route l'exige, sinon le clic mènerait à l'écran de vérification).
      imageSearchEnabled: Boolean(auth.user?.emailVerifiedAt) && isImageSearchAvailable(),
      categories: categories.map((category) =>
        new CategoryTransformer(category, locale).toObject()
      ),
      facetBar,
      certificationFacet,
      markingFacet,
      numericFacets,
      enumFacets,
      // Pastilles des filtres actifs, dans la barre de recherche.
      searchChips,
      searchFallback,
    })
  }

  /**
   * Fiche produit publique : produit localisé + fournisseur, catégorie, facettes.
   */
  async show({ inertia, params, i18n, auth, bouncer }: HttpContext) {
    const locale = i18n.locale as Locale
    const product = await this.service.findBySlug(params.slug)

    if (!product) {
      throw new ProductNotFoundException()
    }

    await this.activityEvents.record({
      type: 'product_viewed',
      targetType: 'product',
      targetId: product.id,
      userId: auth.user?.id ?? null,
      organizationId: auth.user?.currentOrganizationId ?? null,
      isStaff: auth.user?.hasBackOffice ?? false,
    })

    const sponsored = await this.sponsoredProducts.forProduct(product)

    return inertia.render('products/show', {
      product: new ProductDetailTransformer(product, locale, this.documents.urlFor).toObject(),
      sponsored: sponsored.map((selection) =>
        new SponsoredProductTransformer(selection, locale).toObject()
      ),
      rfqContext: await this.rfqContext({ auth, bouncer }, product.id),
    })
  }

  /**
   * Ce que l'acheteur connecté peut faire de cette fiche : l'ajouter à son
   * panier de devis (ou voir qu'il y est déjà). Page publique : un visiteur
   * anonyme, ou un utilisateur sans organisation courante, reçoit simplement
   * « non ».
   */
  private async rfqContext(
    { auth, bouncer }: Pick<HttpContext, 'auth' | 'bouncer'>,
    productId: number
  ): Promise<ProductRfqContextType> {
    const none = { canCreateRfq: false, inCartVariantIds: [] }
    if (!auth.user) return none

    let org
    try {
      org = await this.organizations.currentFor(auth.user)
    } catch (error) {
      if (error instanceof NoCurrentOrganizationException) return none
      throw error
    }

    if (!(await bouncer.allows('canCreateRfq', org))) return none

    return {
      canCreateRfq: true,
      inCartVariantIds: await this.quoteCart.cartVariantIds(auth.user, org, productId),
    }
  }
}
