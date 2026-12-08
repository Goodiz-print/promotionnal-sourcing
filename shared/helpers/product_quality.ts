import {
  REQUIRED_CONTENT_LOCALES,
  type ProductQualityCounts,
  type ProductQualityCountsRow,
  type ProductQualityFilter,
  type ProductQualityInput,
  type ProductQualityIssue,
  type ProductQualityReport,
  type ProductQualityTranslationInput,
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

/**
 * Manques d'une fiche produit : galerie vide, variante active sans image,
 * traduction requise incomplète. Une galerie vide masque le manque par variante
 * (les deux se corrigent en ajoutant des images).
 */
export function productQualityReport(input: ProductQualityInput): ProductQualityReport {
  const missingLocales = missingRequiredLocales(input.translations)
  const hasNoImage = input.imageCount === 0
  const hasVariantWithoutImage = input.variants.some(
    (variant) => variant.isActive && variant.imageId === null
  )
  const flags: Record<ProductQualityIssue, boolean> = {
    missing_image: hasNoImage,
    missing_variant_image: !hasNoImage && hasVariantWithoutImage,
    missing_translation: missingLocales.length > 0,
  }
  const issues = (Object.keys(flags) as ProductQualityIssue[]).filter((issue) => flags[issue])
  return { issues, missingLocales }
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

const QUALITY_FILTER_SQL: Record<ProductQualityFilter, (idColumn: string) => string> = {
  missing_image: missingImageSql,
  missing_translation: missingTranslationSql,
}

/** Condition SQL d'une famille de manque (filtres de liste). */
export function productQualityFilterSql(filter: ProductQualityFilter, idColumn: string): string {
  return QUALITY_FILTER_SQL[filter](idColumn)
}

/** Ligne SQL de comptage → compteurs typés ; aucune ligne = zéros. */
export function productQualityCountsFromRow(
  row: ProductQualityCountsRow | undefined | null
): ProductQualityCounts {
  return {
    missingImage: Number(row?.missing_image ?? 0),
    missingTranslation: Number(row?.missing_translation ?? 0),
    total: Number(row?.total ?? 0),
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
