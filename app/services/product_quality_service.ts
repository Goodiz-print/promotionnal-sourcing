import db from '@adonisjs/lucid/services/db'
import {
  REQUIRED_CATEGORY_ATTRIBUTES_CTE,
  productQualityAggregateColumns,
  productQualityAnyFlagSql,
  productQualityCountsFromRow,
  productQualityFlagColumns,
  publishedProductSql,
  requiredCategoryAttributesSql,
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

/** Alias de la sous-requête des drapeaux (un produit par ligne). */
const FLAGS = 'f'

/**
 * Compteurs « qualité » du catalogue : produits publiés sans image (galerie
 * vide ou variante active sans image), sans nom/description en fr et en, avec
 * une caractéristique obligatoire non renseignée, ou sans origine. La règle par
 * fiche est `productQualityReport` (`shared/helpers/product_quality.ts`) ; ce
 * service en fait les comptages SQL, en une passe : une sous-requête évalue
 * une fois par produit les drapeaux des `families` demandées, la requête
 * externe ne fait que compter. Les familles non demandées valent zéro sans
 * être calculées ; `total` ne compte que les `families` (toutes par défaut ;
 * la notification périodique ne retient que les images et les traductions).
 */
export default class ProductQualityService {
  /** Produits publiés incomplets de l'organisation fournisseur. */
  async countsForOrganization(
    organizationId: number,
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<ProductQualityCounts> {
    const flags = this.flags(families).where('s.organization_id', organizationId)
    const row = await this.aggregate(flags, families).first()
    return productQualityCountsFromRow(row)
  }

  /** Produits publiés incomplets de toute la plateforme (fiches sans organisation comprises). */
  async countsForPlatform(
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<ProductQualityCounts> {
    const row = await this.aggregate(this.flags(families), families).first()
    return productQualityCountsFromRow(row)
  }

  /** Organisations fournisseurs ayant au moins un produit publié incomplet (dans `families`). */
  async countsByOrganization(
    families: readonly ProductQualityFilter[] = PRODUCT_QUALITY_FILTERS
  ): Promise<OrganizationProductQualityCounts[]> {
    const flags = this.flags(families).whereNotNull('s.organization_id')
    const rows = await this.aggregate(flags, families)
      .select(`${FLAGS}.organization_id`)
      .groupBy(`${FLAGS}.organization_id`)
      .havingRaw(`COUNT(*) FILTER (WHERE ${productQualityAnyFlagSql(families, FLAGS)}) > 0`)
      .orderBy(`${FLAGS}.organization_id`)
    return rows.map((row: OrganizationProductQualityCountsRow) => ({
      organizationId: Number(row.organization_id),
      ...productQualityCountsFromRow(row),
    }))
  }

  /**
   * Un produit publié par ligne : son organisation et ses drapeaux de manque.
   * Le CTE des caractéristiques obligatoires n'est attaché (et calculé, une
   * seule fois) que si cette famille est demandée.
   */
  private flags(families: readonly ProductQualityFilter[]) {
    return db
      .from('products as p')
      .join('suppliers as s', 's.id', 'p.supplier_id')
      .whereRaw(PUBLISHED_SQL)
      .if(families.includes('missing_required_attribute'), (query) =>
        query.withMaterialized(
          REQUIRED_CATEGORY_ATTRIBUTES_CTE,
          db.raw(requiredCategoryAttributesSql())
        )
      )
      .select('s.organization_id')
      .select(productQualityFlagColumns(families, 'p.id').map((column) => db.raw(column)))
  }

  /** Compteurs agrégés sur la sous-requête des drapeaux. */
  private aggregate(
    flags: ReturnType<ProductQualityService['flags']>,
    families: readonly ProductQualityFilter[]
  ) {
    return db
      .from(flags.as(FLAGS))
      .select(productQualityAggregateColumns(families, FLAGS).map((column) => db.raw(column)))
  }
}
