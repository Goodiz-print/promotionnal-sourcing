import db from '@adonisjs/lucid/services/db'
import {
  productQualityAnySql,
  productQualityCountColumns,
  productQualityCountsFromRow,
  publishedProductSql,
} from '#shared/helpers/product_quality'
import {
  PRODUCT_QUALITY_FILTERS,
  type OrganizationProductQualityCounts,
  type ProductQualityCounts,
  type OrganizationProductQualityCountsRow,
  type ProductQualityFilter,
} from '#shared/types/product_quality'

/** Les brouillons sont exclus des compteurs : ils ne sont pas encore traduits. */
const PUBLISHED_SQL = publishedProductSql('p')

/** Colonnes agrégées : une par famille, `total` sur les familles demandées. */
function countColumns(families: readonly ProductQualityFilter[]) {
  return productQualityCountColumns(families, 'p.id').map((column) => db.raw(column))
}

/**
 * Compteurs « qualité » du catalogue : produits publiés sans image (galerie
 * vide ou variante active sans image), sans nom/description en fr et en, avec
 * une caractéristique obligatoire non renseignée, ou sans origine. La règle par
 * fiche est `productQualityReport` (`shared/helpers/product_quality.ts`) ; ce
 * service en fait les comptages SQL. `families` choisit les manques qui
 * comptent dans `total` (toutes par défaut ; la notification périodique ne
 * retient que les images et les traductions).
 */
export default class ProductQualityService {
  /** Produits publiés incomplets de l'organisation fournisseur. */
  async countsForOrganization(
    organizationId: number,
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<ProductQualityCounts> {
    const row = await this.publishedProducts()
      .where('s.organization_id', organizationId)
      .select(countColumns(families))
      .first()
    return productQualityCountsFromRow(row)
  }

  /** Produits publiés incomplets de toute la plateforme. */
  async countsForPlatform(
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<ProductQualityCounts> {
    const row = await db
      .from('products as p')
      .whereRaw(PUBLISHED_SQL)
      .select(countColumns(families))
      .first()
    return productQualityCountsFromRow(row)
  }

  /** Organisations fournisseurs ayant au moins un produit publié incomplet (dans `families`). */
  async countsByOrganization(
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<OrganizationProductQualityCounts[]> {
    const rows = await this.publishedProducts()
      .whereNotNull('s.organization_id')
      .select('s.organization_id')
      .select(countColumns(families))
      .groupBy('s.organization_id')
      .havingRaw(`COUNT(*) FILTER (WHERE ${productQualityAnySql(families, 'p.id')}) > 0`)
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
