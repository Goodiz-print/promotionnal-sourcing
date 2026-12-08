import db from '@adonisjs/lucid/services/db'
import {
  missingImageSql,
  missingTranslationSql,
  productQualityCountsFromRow,
  publishedProductSql,
} from '#shared/helpers/product_quality'
import type {
  OrganizationProductQualityCounts,
  ProductQualityCounts,
  OrganizationProductQualityCountsRow,
} from '#shared/types/product_quality'

/** Les brouillons sont exclus des compteurs : ils ne sont pas encore traduits. */
const PUBLISHED_SQL = publishedProductSql('p')

const MISSING_IMAGE_SQL = missingImageSql('p.id')
const MISSING_TRANSLATION_SQL = missingTranslationSql('p.id')

/** Colonnes agrégées des compteurs (un produit compte une fois dans `total`). */
const COUNT_COLUMNS = [
  `COUNT(*) FILTER (WHERE ${MISSING_IMAGE_SQL}) AS missing_image`,
  `COUNT(*) FILTER (WHERE ${MISSING_TRANSLATION_SQL}) AS missing_translation`,
  `COUNT(*) FILTER (WHERE ${MISSING_IMAGE_SQL} OR ${MISSING_TRANSLATION_SQL}) AS total`,
]

/**
 * Alertes « qualité » du catalogue : produits publiés sans image (galerie vide
 * ou variante active sans image) ou sans nom/description en fr et en. La règle
 * par fiche est `productQualityReport` (`shared/helpers/product_quality.ts`) ;
 * ce service en fait les comptages SQL.
 */
export default class ProductQualityService {
  /** Produits publiés incomplets de l'organisation fournisseur. */
  async countsForOrganization(organizationId: number): Promise<ProductQualityCounts> {
    const row = await this.publishedProducts()
      .where('s.organization_id', organizationId)
      .select(COUNT_COLUMNS.map((column) => db.raw(column)))
      .first()
    return productQualityCountsFromRow(row)
  }

  /** Produits publiés incomplets de toute la plateforme. */
  async countsForPlatform(): Promise<ProductQualityCounts> {
    const row = await db
      .from('products as p')
      .whereRaw(PUBLISHED_SQL)
      .select(COUNT_COLUMNS.map((column) => db.raw(column)))
      .first()
    return productQualityCountsFromRow(row)
  }

  /** Organisations fournisseurs ayant au moins un produit publié incomplet. */
  async countsByOrganization(): Promise<OrganizationProductQualityCounts[]> {
    const rows = await this.publishedProducts()
      .whereNotNull('s.organization_id')
      .select('s.organization_id')
      .select(COUNT_COLUMNS.map((column) => db.raw(column)))
      .groupBy('s.organization_id')
      .havingRaw(`COUNT(*) FILTER (WHERE ${MISSING_IMAGE_SQL} OR ${MISSING_TRANSLATION_SQL}) > 0`)
      .orderBy('s.organization_id')
    return rows.map((row: OrganizationProductQualityCountsRow) => ({
      organizationId: Number(row.organization_id),
      ...productQualityCountsFromRow(row),
    }))
  }

  /** Produits publiés joints à leur fiche fournisseur (pour l'organisation). */
  private publishedProducts() {
    return db
      .from('products as p')
      .join('suppliers as s', 's.id', 'p.supplier_id')
      .whereRaw(PUBLISHED_SQL)
  }
}
