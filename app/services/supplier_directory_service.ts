import Product from '#models/product'
import Supplier from '#models/supplier'
import { paginateClamped, SUPPLIER_PRODUCTS_PER_PAGE } from '#shared/helpers/pagination'
import type { ModelPaginatorContract } from '@adonisjs/lucid/types/model'
import type { SupplierDirectoryFilters } from '#shared/types/supplier'

interface ListOptions extends SupplierDirectoryFilters {
  page: number
  perPage: number
}

/**
 * Annuaire public des fournisseurs. Toute la logique ORM vit ici (controllers
 * fins). Ne renvoie que des fiches actives, et jamais celles d'une
 * organisation archivée.
 */
export default class SupplierDirectoryService {
  /**
   * Liste paginée + filtrable (recherche par nom localisé, filtre pays).
   */
  list(options: ListOptions): Promise<ModelPaginatorContract<Supplier>> {
    const { page, perPage, search, country } = options

    return Supplier.query()
      .where('isActive', true)
      .withScopes((scopes) => scopes.fromLiveOrganization())
      .if(country, (query) => query.where('country', country!))
      .if(search, (query) =>
        query.whereHas('translations', (t) => t.whereILike('name', `%${search}%`))
      )
      .preload('translations')
      .orderBy('slug')
      .paginate(page, perPage)
  }

  /**
   * Fiche détaillée par slug : traductions, produits actifs (localisés) et
   * profil fournisseur via l'organisation liée. `null` si introuvable/inactive.
   */
  findBySlug(slug: string): Promise<Supplier | null> {
    // Les produits ne sont pas préchargés ici : `productsPage` les pagine.
    return Supplier.query()
      .where('slug', slug)
      .where('isActive', true)
      .withScopes((scopes) => scopes.fromLiveOrganization())
      .preload('translations')
      .preload('organization', (query) =>
        query
          .preload('supplierProfile')
          .preload('documents', (documents) =>
            documents.whereNotNull('storageObjectId').preload('storageObject').orderBy('id')
          )
      )
      .first()
  }

  /**
   * Une page des produits actifs d'une fiche fournisseur, avec leurs
   * traductions, dans l'ordre d'insertion.
   */
  productsPage(supplierId: number, page: number): Promise<ModelPaginatorContract<Product>> {
    const query = Product.query()
      .where('supplierId', supplierId)
      .where('isActive', true)
      .preload('translations')
      .orderBy('id')
    return paginateClamped(query, page, SUPPLIER_PRODUCTS_PER_PAGE)
  }

  /**
   * Codes pays distincts des fournisseurs actifs (pour le filtre).
   */
  async availableCountries(): Promise<string[]> {
    const rows = await Supplier.query()
      .where('isActive', true)
      .withScopes((scopes) => scopes.fromLiveOrganization())
      .distinct('country')
      .orderBy('country')

    return rows.map((row) => row.country)
  }
}
