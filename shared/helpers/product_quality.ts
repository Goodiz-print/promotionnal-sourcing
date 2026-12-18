import {
  PRODUCT_QUALITY_COUNT_KEYS,
  PRODUCT_QUALITY_FILTERS,
  PRODUCT_QUALITY_ISSUES,
  REQUIRED_CONTENT_LOCALES,
  type ProductQualityCounts,
  type ProductQualityCountsRow,
  type ProductQualityFilter,
  type ProductQualityInput,
  type ProductQualityIssue,
  type ProductQualityReport,
  type ProductQualityTranslationInput,
  type MissingRequiredAttribute,
  type RequiredFacetInput,
  type ProductQualityAlertLine,
  type AdminProductQualityStats,
} from '../types/product_quality.js'
import type { ContentLocale } from '../types/i18n.js'
import { latestDecisionIsRejectedSql } from './moderation.js'

/** Texte présent : chaîne non vide une fois les espaces retirés. */
function hasText(value: string | null): boolean {
  return typeof value === 'string' && value.trim() !== ''
}

/** La traduction porte-t-elle un nom et une description ? */
function isCompleteTranslation(translation: ProductQualityTranslationInput | undefined): boolean {
  return !!translation && hasText(translation.name) && hasText(translation.description)
}

/** Langues requises (fr, en) dont le nom ou la description manque. */
export function missingRequiredLocales(
  translations: readonly ProductQualityTranslationInput[]
): ContentLocale[] {
  return REQUIRED_CONTENT_LOCALES.filter(
    (locale) => !isCompleteTranslation(translations.find((row) => row.locale === locale))
  )
}

/** Ni pays ni zone d'origine : la provenance est inconnue. */
export function isOriginMissing(
  input: Pick<ProductQualityInput, 'originCountry' | 'originZone'>
): boolean {
  return !hasText(input.originCountry) && !hasText(input.originZone)
}

/** Manques de la fiche, famille par famille (cf. `productQualityReport`). */
function qualityFlags(
  input: ProductQualityInput,
  missingLocales: readonly ContentLocale[]
): Record<ProductQualityIssue, boolean> {
  const hasNoImage = input.imageCount === 0
  const hasVariantWithoutImage = input.variants.some(
    (variant) => variant.isActive && variant.imageId === null
  )
  return {
    missing_image: hasNoImage,
    missing_variant_image: !hasNoImage && hasVariantWithoutImage,
    missing_translation: missingLocales.length > 0,
    missing_required_attribute: input.missingAttributes.length > 0,
    missing_origin: isOriginMissing(input),
  }
}

/**
 * Manques d'une fiche produit : galerie vide, variante active sans image,
 * traduction requise incomplète, caractéristique obligatoire non renseignée,
 * origine inconnue. Une galerie vide masque le manque par variante (les deux se
 * corrigent en ajoutant des images). Aucun manque ne bloque la publication.
 */
export function productQualityReport(input: ProductQualityInput): ProductQualityReport {
  const missingLocales = missingRequiredLocales(input.translations)
  const flags = qualityFlags(input, missingLocales)
  const issues = PRODUCT_QUALITY_ISSUES.filter((issue) => flags[issue])
  return { issues, missingLocales, missingAttributes: [...input.missingAttributes] }
}

/**
 * Condition SQL : le produit `idColumn` n'a aucune image, ou a une variante
 * active sans image. `idColumn` est une colonne écrite par le code (jamais une
 * saisie) : elle est interpolée telle quelle.
 */
export function missingImageSql(idColumn: string): string {
  return `(NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = ${idColumn})
    OR EXISTS (SELECT 1 FROM product_variants pv
      WHERE pv.product_id = ${idColumn} AND pv.is_active = true AND pv.image_id IS NULL))`
}

/**
 * Condition SQL : le produit `idColumn` n'a pas de nom et de description non
 * vides dans chacune des langues requises (fr, en). Mêmes précautions que
 * `missingImageSql` sur `idColumn` ; les langues viennent d'une constante.
 */
export function missingTranslationSql(idColumn: string): string {
  const locales = REQUIRED_CONTENT_LOCALES.map((locale) => `'${locale}'`).join(', ')
  return `((SELECT COUNT(*) FROM product_translations pt
    WHERE pt.product_id = ${idColumn} AND pt.locale IN (${locales})
      AND btrim(coalesce(pt.name, '')) <> '' AND btrim(coalesce(pt.description, '')) <> ''
  ) < ${REQUIRED_CONTENT_LOCALES.length})`
}

/**
 * Condition SQL : le produit `idColumn` n'a ni pays (`origin_country`) ni zone
 * (`origin_zone`) d'origine. Mêmes précautions que `missingImageSql`.
 */
export function missingOriginSql(idColumn: string): string {
  return `EXISTS (SELECT 1 FROM products po WHERE po.id = ${idColumn}
    AND btrim(coalesce(po.origin_country, '')) = '' AND po.origin_zone IS NULL)`
}

/** Nom du CTE des caractéristiques obligatoires par catégorie (cf. `requiredCategoryAttributesSql`). */
export const REQUIRED_CATEGORY_ATTRIBUTES_CTE = 'required_category_attributes'

/**
 * Corps du CTE `required_category_attributes(category_id, attribute_id)` :
 * pour chaque catégorie, les attributs obligatoires hérités de la catégorie et
 * de ses ancêtres. Mêmes règles que `CatalogueFacetsService.resolveForCategory` :
 * pour un attribut rattaché à plusieurs niveaux, le lien le plus proche
 * l'emporte (`DISTINCT ON` par profondeur). Non corrélé : la requête qui
 * l'attache (`withMaterialized`) le calcule une seule fois, quel que soit le
 * nombre de produits. La profondeur est bornée : un cycle accidentel ne boucle pas.
 */
export function requiredCategoryAttributesSql(): string {
  return `WITH RECURSIVE chain AS (
      SELECT c.id AS category_id, c.id AS ancestor_id, c.parent_id, 0 AS depth FROM categories c
      UNION ALL
      SELECT chain.category_id, c.id, c.parent_id, chain.depth + 1 FROM chain
        JOIN categories c ON c.id = chain.parent_id WHERE chain.depth < 10
    ), links AS (
      SELECT DISTINCT ON (chain.category_id, ca.attribute_id)
        chain.category_id, ca.attribute_id, ca.is_required_for_publication
      FROM chain JOIN category_attributes ca ON ca.category_id = chain.ancestor_id
      ORDER BY chain.category_id, ca.attribute_id, chain.depth
    )
    SELECT links.category_id, links.attribute_id FROM links
    WHERE links.is_required_for_publication = true`
}

/**
 * Requête SQL des attributs obligatoires non renseignés du produit `idColumn`.
 * Lit le CTE `REQUIRED_CATEGORY_ATTRIBUTES_CTE`, que la requête appelante doit
 * attacher. Un attribut est renseigné dès qu'une ligne `product_attributes` le
 * porte (valeur de liste, nombre, oui / non ou texte, saisie ou flux).
 */
export function missingRequiredAttributeIdsSql(idColumn: string): string {
  return `SELECT rca.attribute_id FROM products pc
    JOIN ${REQUIRED_CATEGORY_ATTRIBUTES_CTE} rca ON rca.category_id = pc.category_id
    WHERE pc.id = ${idColumn}
      AND NOT EXISTS (SELECT 1 FROM product_attributes pa
        WHERE pa.product_id = ${idColumn} AND pa.attribute_id = rca.attribute_id)`
}

/** Condition SQL : le produit `idColumn` a une caractéristique obligatoire non renseignée. */
export function missingRequiredAttributeSql(idColumn: string): string {
  return `EXISTS (${missingRequiredAttributeIdsSql(idColumn)})`
}

/**
 * Expression SQL : slugs (triés) des caractéristiques obligatoires non
 * renseignées du produit `idColumn`, tableau vide s'il n'en manque aucune.
 */
export function missingRequiredAttributeSlugsSql(idColumn: string): string {
  return `ARRAY(SELECT a.slug FROM attributes a
    WHERE a.id IN (${missingRequiredAttributeIdsSql(idColumn)}) ORDER BY a.slug)`
}

const QUALITY_FILTER_SQL: Record<ProductQualityFilter, (idColumn: string) => string> = {
  missing_image: missingImageSql,
  missing_translation: missingTranslationSql,
  missing_required_attribute: missingRequiredAttributeSql,
  missing_origin: missingOriginSql,
}

/** Condition SQL d'une famille de manque (filtres de liste). */
export function productQualityFilterSql(filter: ProductQualityFilter, idColumn: string): string {
  return QUALITY_FILTER_SQL[filter](idColumn)
}

/**
 * Colonnes booléennes des manques du produit `idColumn`, une par famille
 * (alias = nom de la famille). Seules les `families` demandées sont évaluées ;
 * les autres valent `false` sans coût. Chaque condition est évaluée une seule
 * fois par produit : l'agrégation (`productQualityAggregateColumns`) ne lit
 * plus que ces booléens.
 */
export function productQualityFlagColumns(
  families: readonly ProductQualityFilter[],
  idColumn: string
): string[] {
  return PRODUCT_QUALITY_FILTERS.map((family) =>
    families.includes(family)
      ? `(${productQualityFilterSql(family, idColumn)}) AS ${family}`
      : `false AS ${family}`
  )
}

/** Condition SQL : au moins un drapeau vrai parmi `families` (colonnes de `alias`). */
export function productQualityAnyFlagSql(
  families: readonly ProductQualityFilter[],
  alias: string
): string {
  if (families.length === 0) return 'false'
  return `(${families.map((family) => `${alias}.${family}`).join(' OR ')})`
}

/**
 * Colonnes agrégées des compteurs sur les drapeaux de `alias` : une par
 * famille, et `total` sur les seules `families` (un produit y compte une fois).
 */
export function productQualityAggregateColumns(
  families: readonly ProductQualityFilter[],
  alias: string
): string[] {
  return [
    ...PRODUCT_QUALITY_FILTERS.map(
      (family) => `COUNT(*) FILTER (WHERE ${alias}.${family}) AS ${family}`
    ),
    `COUNT(*) FILTER (WHERE ${productQualityAnyFlagSql(families, alias)}) AS total`,
  ]
}

/** Familles concernées (compteur non nul), dans l'ordre des filtres. */
export function productQualityAlertLines(counts: ProductQualityCounts): ProductQualityAlertLine[] {
  return PRODUCT_QUALITY_FILTERS.map((filter) => {
    const key = PRODUCT_QUALITY_COUNT_KEYS[filter]
    return { filter, key, count: counts[key] }
  }).filter((line) => line.count > 0)
}

/**
 * Compteurs qualité de l'accueil du back-office ; tous `null` quand ils n'ont
 * pas été calculés (rôle sans `products.view`).
 */
export function adminProductQualityStats(
  counts: ProductQualityCounts | null
): AdminProductQualityStats {
  return {
    productsMissingImage: counts ? counts.missingImage : null,
    productsMissingTranslation: counts ? counts.missingTranslation : null,
    productsMissingRequiredAttribute: counts ? counts.missingRequiredAttribute : null,
    productsMissingOrigin: counts ? counts.missingOrigin : null,
    productsWithQualityIssues: counts ? counts.total : null,
  }
}

/** Ligne SQL de comptage → compteurs typés ; aucune ligne = zéros. */
export function productQualityCountsFromRow(
  row: Partial<ProductQualityCountsRow> | undefined | null
): ProductQualityCounts {
  const value = (column: keyof ProductQualityCountsRow) => Number(row?.[column] ?? 0)
  return {
    missingImage: value('missing_image'),
    missingTranslation: value('missing_translation'),
    missingRequiredAttribute: value('missing_required_attribute'),
    missingOrigin: value('missing_origin'),
    total: value('total'),
  }
}

/**
 * Filtre de liste où mène une alerte : les images d'abord (les plus visibles
 * au catalogue), sinon les traductions. Données d'une notification acceptées
 * telles quelles : une valeur non numérique compte pour zéro.
 */
export function productQualityFilterFor(counts: { missingImage?: unknown }): ProductQualityFilter {
  return Number(counts.missingImage ?? 0) > 0 ? 'missing_image' : 'missing_translation'
}

/**
 * Condition SQL : produit publié (même définition que le filtre admin
 * `visibility=published`) — actif, non archivé, dernière décision de modération
 * autre qu'un rejet. `table` est un nom ou alias écrit par le code.
 */
export function publishedProductSql(table: string): string {
  return `(${table}.is_active = true AND ${table}.lifecycle_status <> 'retired'
    AND NOT ${latestDecisionIsRejectedSql('product', `${table}.id`)})`
}

/**
 * Liste de chaînes lue d'une valeur non typée (colonne SQL calculée,
 * `$extras`) : tout ce qui n'est pas un tableau donne `[]`, les éléments non
 * textuels sont écartés.
 */
export function stringListOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

/**
 * Caractéristiques obligatoires non renseignées : facettes résolues de la
 * catégorie (propres + héritées, cf. `resolveForCategory`) marquées
 * obligatoires et dont l'attribut n'est pas dans `presentIds`.
 */
export function missingRequiredFromFacets(
  facets: readonly RequiredFacetInput[],
  presentIds: Iterable<number>
): MissingRequiredAttribute[] {
  const present = new Set(presentIds)
  return facets
    .filter((facet) => facet.isRequiredForPublication && !present.has(facet.attributeId))
    .map(({ attributeId, slug, name }) => ({ attributeId, slug, name }))
}

/** Attributs renseignés : réunion des `attributeId` de plusieurs listes de lignes. */
export function presentAttributeIds(
  ...groups: ReadonlyArray<readonly { attributeId: number }[]>
): Set<number> {
  return new Set(groups.flatMap((rows) => rows.map((row) => row.attributeId)))
}

/** Libellés des caractéristiques manquantes : nom traduit, slug à défaut. */
export function missingAttributeLabels(attributes: readonly MissingRequiredAttribute[]): string[] {
  return attributes.map((attribute) => attribute.name ?? attribute.slug)
}

/**
 * Énumération lisible dans la langue de l'interface : `['A', 'B', 'C']` →
 * « A, B et C » en français, « A, B, and C » en anglais. Langue inconnue
 * de `Intl` : repli sur des virgules.
 */
export function formatList(items: readonly string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items)
  } catch {
    return items.join(', ')
  }
}

/** Codes de langue lisibles dans un message : `['fr', 'en']` → `FR, EN`. */
export function formatLocaleCodes(locales: readonly string[]): string {
  return locales.map((locale) => locale.toUpperCase()).join(', ')
}

/**
 * Query string du lien d'une alerte fournisseur : filtre (cf.
 * `productQualityFilterFor`) et organisation visée quand elle est connue.
 */
export function productQualityAlertQuery(data: {
  missingImage?: unknown
  organizationId?: unknown
}): string {
  const query = `quality=${productQualityFilterFor(data)}`
  return typeof data.organizationId === 'number'
    ? `${query}&organization=${data.organizationId}`
    : query
}
