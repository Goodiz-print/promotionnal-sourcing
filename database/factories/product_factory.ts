import factory from '@adonisjs/lucid/factories'
import stringHelpers from '@adonisjs/core/helpers/string'
import Product from '#models/product'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import type { TranslationLocale } from '#shared/types/i18n'
import type { ProductLifecycleStatus } from '#shared/types/product'

/**
 * Produit de test. `supplierId` et `categoryId` sont obligatoires (NOT NULL) :
 * - `.with('supplier').with('category')` les crée automatiquement,
 * - ou `.merge({ supplierId, categoryId })` pour réutiliser des enregistrements
 *   existants.
 *
 * `supplierReference` est aléatoire ; la référence interne s'en déduit avec le
 * préfixe du fournisseur (hook `Product.deriveInternalReference`).
 *
 * L'état `retired` simule un produit archivé (lifecycleStatus='retired',
 * isActive=false).
 */
export const ProductFactory = factory
  .define(Product, ({ faker }) => ({
    slug: stringHelpers.slug(`product-${faker.string.alphanumeric(8)}`, { lower: true }),
    // La référence interne (`reference`) est attribuée par le modèle à l'insert.
    supplierReference: faker.string.alphanumeric({ length: 12, casing: 'upper' }),
    sourceLocale: 'fr' as TranslationLocale,
    lifecycleStatus: 'active' as ProductLifecycleStatus,
    isActive: true,
    currency: 'EUR',
    madeInEurope: false,
    isEco: false,
    isConfigurable: false,
    printable: false,
    rushService: false,
  }))
  .relation('supplier', () => SupplierFactory)
  .relation('category', () => CategoryFactory)
  .state('retired', (product) => {
    product.lifecycleStatus = 'retired'
    product.isActive = false
  })
  .state('unpublished', (product) => {
    product.isActive = false
  })
  .build()
