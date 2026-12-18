import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import SupplierProductService from '#services/supplier_product_service'
import DocumentService from '#services/document_service'
import SupplierProductListTransformer from '#transformers/supplier_product_list_transformer'
import ProductEditTransformer from '#transformers/product_edit_transformer'
import { categoryIdFromFormQuery } from '#shared/helpers/product_attributes'
import CategoryTransformer from '#transformers/category_transformer'
import AttributeTransformer from '#transformers/attribute_transformer'
import AttributeValueTransformer from '#transformers/attribute_value_transformer'
import CertificationTransformer from '#transformers/certification_transformer'
import MarkingTechniqueTransformer from '#transformers/marking_technique_transformer'
import { ProductNotFoundException } from '#exceptions/catalogue_errors'
import {
  createSupplierProductValidator,
  supplierProductIndexValidator,
  updateSupplierProductValidator,
} from '#validators/supplier_product'
import type { Locale } from '#shared/types/i18n'
import OrganizationContextService from '#services/organization_context_service'
import ProductAttributeService from '#services/product_attribute_service'

/**
 * Gestion des produits par le fournisseur (org courante). CRUD + upload
 * d'images. Controller fin : org + autorisation + validation → service.
 */
@inject()
export default class ProductController {
  constructor(
    private service: SupplierProductService,
    private documents: DocumentService,
    private organizations: OrganizationContextService,
    private productAttributes: ProductAttributeService
  ) {}

  /**
   * Liste des produits de l'organisation courante, avec leurs manques (image,
   * traduction fr/en) ; `?quality=` ne garde que les produits publiés concernés,
   * `?organization=` (lien d'alerte) propose de basculer sur l'organisation visée.
   */
  async index({ auth, bouncer, inertia, i18n, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const org = await this.organizations.currentFor(user)
    await bouncer.authorize('canManageProducts', org)
    const locale = i18n.locale as Locale
    const { quality, organization } = await request.validateUsing(supplierProductIndexValidator, {
      data: request.qs(),
    })

    const products = await this.service.listForOrg(org, quality)
    // Alerte d'une autre organisation de l'utilisateur : l'écran propose de basculer.
    const switchTarget = organization
      ? await this.organizations.otherOrganizationOf(user, organization)
      : null

    return inertia.render('supplier/products/index', {
      products: products.map((product) =>
        new SupplierProductListTransformer(product, locale).toObject()
      ),
      quality: quality ?? null,
      switchTarget,
    })
  }

  /**
   * Formulaire de création.
   */
  async create({ auth, bouncer, inertia, i18n, request }: HttpContext) {
    const org = await this.organizations.currentFor(auth.getUserOrFail())
    await bouncer.authorize('canManageProducts', org)

    const categoryId = categoryIdFromFormQuery(request.input('categoryId'), null)
    return inertia.render(
      'supplier/products/create',
      await this.facetData(i18n.locale as Locale, categoryId)
    )
  }

  /**
   * Crée le produit (get-or-create du fournisseur) puis redirige vers la liste.
   */
  async store({ auth, bouncer, request, response, i18n, session }: HttpContext) {
    const org = await this.organizations.currentFor(auth.getUserOrFail())
    await bouncer.authorize('canManageProducts', org)

    const supplier = await this.service.findSupplier(org)
    const payload = await request.validateUsing(createSupplierProductValidator, {
      meta: { supplierId: supplier?.id ?? null, productId: null },
    })
    await this.service.create(org, payload, payload.images ?? [])

    session.flash('success', i18n.t('products.manage.created'))
    return response.redirect().toRoute('supplier.products.index', { locale: i18n.locale })
  }

  /**
   * Formulaire d'édition (produit possédé par l'org).
   */
  async edit({ auth, bouncer, inertia, params, i18n, request }: HttpContext) {
    const org = await this.organizations.currentFor(auth.getUserOrFail())
    await bouncer.authorize('canManageProducts', org)

    const product = await this.service.findOwned(org, Number(params.id))
    if (!product) throw new ProductNotFoundException()
    const locale = i18n.locale as Locale
    const formCategoryId = categoryIdFromFormQuery(request.input('categoryId'), product.categoryId)
    const facetData = await this.facetData(locale, formCategoryId)
    // Alerte non bloquante : caractéristiques obligatoires non renseignées, pour
    // la catégorie enregistrée (facettes réutilisées si le formulaire l'affiche).
    const missingAttributes = await this.productAttributes.missingRequiredLabels(
      product,
      locale,
      formCategoryId === product.categoryId ? facetData.facets : undefined
    )

    return inertia.render('supplier/products/edit', {
      product: new ProductEditTransformer(
        product,
        this.documents.urlFor,
        locale,
        missingAttributes
      ).toObject(),
      ...facetData,
    })
  }

  /**
   * Met à jour le produit (champs, traductions, facettes, galerie).
   */
  async update({ auth, bouncer, request, response, params, i18n, session }: HttpContext) {
    const org = await this.organizations.currentFor(auth.getUserOrFail())
    await bouncer.authorize('canManageProducts', org)

    const product = await this.service.findOwned(org, Number(params.id))
    if (!product) throw new ProductNotFoundException()

    const payload = await request.validateUsing(updateSupplierProductValidator, {
      meta: { supplierId: product.supplierId, productId: product.id },
    })
    await this.service.update(product, payload, payload.images ?? [], payload.removedImageIds ?? [])

    session.flash('success', i18n.t('products.manage.updated'))
    return response.redirect().toRoute('supplier.products.index', { locale: i18n.locale })
  }

  /**
   * Supprime le produit (et planifie la purge de ses fichiers).
   */
  async destroy({ auth, bouncer, response, params, i18n, session }: HttpContext) {
    const org = await this.organizations.currentFor(auth.getUserOrFail())
    await bouncer.authorize('canManageProducts', org)

    const product = await this.service.findOwned(org, Number(params.id))
    if (!product) throw new ProductNotFoundException()

    await this.service.delete(product)

    session.flash('success', i18n.t('products.manage.deleted'))
    return response.redirect().toRoute('supplier.products.index', { locale: i18n.locale })
  }

  /**
   * Données de facettes du formulaire : catégories + attributs filtrables.
   */
  private async facetData(locale: Locale, categoryId: number | null) {
    const categories = await this.service.allCategories()
    const facets = await this.service.categoryFacets(categoryId, locale)
    const attributes = await this.service.filterableAttributes()
    const certifications = await this.service.allCertifications()
    const markingTechniques = await this.service.allMarkingTechniques()

    return {
      categories: categories.map((category) =>
        new CategoryTransformer(category, locale).toObject()
      ),
      // Attributs de la catégorie choisie (formulaire), rechargés au changement.
      facets,
      attributes: attributes.map((attribute) => ({
        ...new AttributeTransformer(attribute, locale).toObject(),
        values: attribute.values.map((value) =>
          new AttributeValueTransformer(value, locale).toObject()
        ),
      })),
      // Labels de conformité disponibles (écart 4) pour la sélection au formulaire.
      certifications: certifications.map((certification) =>
        new CertificationTransformer(certification, locale).toObject()
      ),
      // Techniques de marquage disponibles (écart 2) pour les positions + grille de prix.
      markingTechniques: markingTechniques.map((technique) =>
        new MarkingTechniqueTransformer(technique, locale).toObject()
      ),
    }
  }
}
