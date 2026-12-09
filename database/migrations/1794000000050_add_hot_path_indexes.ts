import { BaseSchema } from '@adonisjs/lucid/schema'
import { createIndexesConcurrently, dropIndexesConcurrently } from '#database/concurrent_index'
import type { ConcurrentIndex } from '#shared/types/database'

const INDEXES: ConcurrentIndex[] = [
  // Adhésions de l'utilisateur, à chaque page.
  { name: 'organization_users_user_id_index', table: 'organization_users', columns: 'user_id' },
  // Tableau de bord, filtre admin des produits, `organization.supplier`.
  { name: 'suppliers_organization_id_index', table: 'suppliers', columns: 'organization_id' },
  // Liste admin des produits, triée et paginée.
  { name: 'products_created_at_id_index', table: 'products', columns: 'created_at, id' },
  // Navigation du catalogue par catégorie, triée par slug.
  {
    name: 'products_active_category_id_slug_index',
    table: 'products',
    columns: 'category_id, slug',
    where: 'is_active',
  },
  // Dates filtrées par période par les KPI admin.
  { name: 'organizations_created_at_index', table: 'organizations', columns: 'created_at' },
  { name: 'users_created_at_index', table: 'users', columns: 'created_at' },
  {
    name: 'users_last_login_at_index',
    table: 'users',
    columns: 'last_login_at',
    where: 'last_login_at IS NOT NULL',
  },
  { name: 'rfqs_created_at_index', table: 'rfqs', columns: 'created_at' },
  {
    name: 'rfqs_published_at_index',
    table: 'rfqs',
    columns: 'published_at',
    where: 'published_at IS NOT NULL',
  },
  {
    name: 'rfq_suppliers_sent_at_index',
    table: 'rfq_suppliers',
    columns: 'sent_at',
    where: 'sent_at IS NOT NULL',
  },
  {
    name: 'quotes_submitted_at_index',
    table: 'quotes',
    columns: 'submitted_at',
    where: 'submitted_at IS NOT NULL',
  },
  {
    name: 'quotes_decided_at_index',
    table: 'quotes',
    columns: 'decided_at',
    where: 'decided_at IS NOT NULL',
  },
  { name: 'orders_created_at_index', table: 'orders', columns: 'created_at' },
  {
    name: 'orders_delivered_at_index',
    table: 'orders',
    columns: 'delivered_at',
    where: 'delivered_at IS NOT NULL',
  },
]

/**
 * Index des chemins chauds (#335). PostgreSQL n'indexe pas les clés
 * étrangères ; ces colonnes sont lues à chaque page ou par les écrans les plus
 * consultés :
 *
 * - `organization_users.user_id` : `OrganizationContextService.membershipsFor`.
 *   L'unique `(organization_id, user_id)` commence par l'organisation et ne
 *   sert pas une recherche par utilisateur.
 * - `suppliers.organization_id` : clé étrangère sans index.
 * - `products(created_at, id)` : la page 1 de la liste admin se lit dans
 *   l'index, sans trier toute la table.
 * - `products(category_id, slug) WHERE is_active` : `products(is_active)` est
 *   peu sélectif ; l'index partiel donne les produits actifs d'une catégorie
 *   déjà dans l'ordre du slug.
 * - dates des KPI admin (`AdminKpiService`, une vingtaine de comptages par
 *   période). Les dates facultatives sont indexées en partiel
 *   (`IS NOT NULL`) : un filtre `>= début` exclut déjà les `NULL`.
 *
 * `products` reçoit les écritures des imports et du back-office : tous les
 * index sont construits et retirés `CONCURRENTLY`, hors transaction, sans
 * bloquer les écritures. Après un échec, la migration se relance telle quelle
 * (`createIndexConcurrently` retire l'index invalide laissé par l'échec).
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.defer(async (db) => {
      await createIndexesConcurrently(db, INDEXES)
    })
  }

  async down() {
    this.defer(async (db) => {
      await dropIndexesConcurrently(
        db,
        INDEXES.map((index) => index.name)
      )
    })
  }
}
