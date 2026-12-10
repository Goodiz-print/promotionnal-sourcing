import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import ReferenceDataService from '#services/reference_data_service'
import { ENTITY_TRANSLATION_TABLES, type TranslatableEntity } from '#shared/types/ai'
import { ORIGIN_ZONES, type ProductDirectoryFilters } from '#shared/types/product'
import { latestDecisionIsRejectedSql } from '#shared/helpers/moderation'
import { buildFilterChips } from '#shared/helpers/search_chips'
import { labelsById } from '#shared/helpers/reference_data'
import type {
  LabelledFilters,
  SearchFilterChipType,
  SearchFilterLabels,
  SearchLabelScope,
  SupplierLabelScope,
  SearchVocabulary,
  SearchVocabularyEntry,
} from '#shared/types/search_interpretation'

/** Attributs dont les valeurs entrent dans le référentiel montré au modèle. */
const MATERIAL_ATTRIBUTE = 'material'
const COLOR_ATTRIBUTE = 'color'

/**
 * Libellés localisés du référentiel de recherche (catégories, valeurs d'attribut,
 * certifications, techniques de marquage) :
 *
 * - `vocabulary` : le référentiel fermé donné au modèle qui interprète une requête ;
 * - `labels` : les libellés des entités référencées par des filtres, pour les
 *   pastilles de la barre de recherche.
 *
 * Un libellé absent dans la langue demandée est pris dans la langue source de
 * l'entité. `vocabulary` lit la base par `db` ; `labels`, appelé à chaque
 * affichage du catalogue, lit le cache des données de référence (#338).
 */
@inject()
export default class SearchReferenceService {
  constructor(private referenceData: ReferenceDataService) {}

  async vocabulary(locale: string): Promise<SearchVocabulary> {
    const [categories, materials, colors, certifications, markingTechniques] = await Promise.all([
      this.entries('category', locale),
      this.entries('attribute_value', locale, { attributeSlug: MATERIAL_ATTRIBUTE }),
      this.entries('attribute_value', locale, { attributeSlug: COLOR_ATTRIBUTE }),
      this.entries('certification', locale),
      this.entries('marking_technique', locale),
    ])
    return {
      categories,
      materials,
      colors,
      certifications,
      markingTechniques,
      originZones: ORIGIN_ZONES,
    }
  }

  /**
   * Libellés des entités que ces filtres référencent, par identifiant. Les
   * entités de référence viennent du cache (sans identifiants imposés : un
   * identifiant inconnu d'une URL ne force pas de rechargement) ; les
   * fournisseurs, de la base.
   */
  async labels(
    filters: LabelledFilters,
    locale: string,
    extraCategoryIds: number[] = []
  ): Promise<SearchFilterLabels> {
    const categoryIds = [...(filters.categoryId ? [filters.categoryId] : []), ...extraCategoryIds]
    const [categories, values, certifications, techniques, suppliers] = await Promise.all([
      this.referenceData.categories(),
      this.referenceData.attributeValues(),
      this.referenceData.certifications(),
      this.referenceData.markingTechniques(),
      this.supplierNames(locale, { ids: filters.supplierIds }),
    ])
    const byName = { locale, label: (row: { name: string }) => row.name }
    return {
      categories: labelsById(categories, categoryIds, byName),
      attributeValues: labelsById(values, filters.attributeValueIds, {
        locale,
        label: (row) => row.label,
      }),
      certifications: labelsById(certifications, filters.certificationIds, byName),
      markingTechniques: labelsById(techniques, filters.markingTechniqueIds, byName),
      suppliers,
    }
  }

  /** Noms publics des fiches fournisseur visées par `scope`, par identifiant. */
  async supplierNames(locale: string, scope: SupplierLabelScope): Promise<Record<number, string>> {
    if (scope.ids?.length === 0) return {}
    const rows: Array<{ id: number; label: string }> = await this.publishedSuppliers(locale, scope)
    return Object.fromEntries(rows.map((row) => [Number(row.id), row.label]))
  }

  /**
   * Fiches fournisseur **publiées** (organisation ni archivée ni rejetée, même
   * règle que `Supplier.fromLiveOrganization`) avec leur nom dans `locale`, sinon
   * dans leur première langue, sinon leur slug. Une fiche masquée n'est jamais
   * nommée. `scope.ids` : ces fiches ; `scope.limit` : les premières par nom,
   * parmi celles qui ont au moins un produit actif.
   */
  private publishedSuppliers(locale: string, scope: SupplierLabelScope) {
    const name = (where: string, order: string) =>
      `(SELECT t.name FROM supplier_translations t WHERE t.supplier_id = e.id ${where} ORDER BY ${order} LIMIT 1)`
    const query = db
      .from('suppliers as e')
      .join('organizations as o', 'o.id', 'e.organization_id')
      .whereNull('o.archived_at')
      .whereRaw(`NOT ${latestDecisionIsRejectedSql('organization', 'o.id')}`)
      .select(
        'e.id as id',
        db.raw(
          `coalesce(${name('AND t.locale = ?', 't.id')}, ${name('', 't.id')}, e.slug) as label`,
          [locale]
        )
      )
      .orderBy('label')
      .orderBy('e.id')

    if (scope.ids) return query.whereIn('e.id', scope.ids)
    return query
      .whereExists((products) =>
        products.from('products as p').whereRaw('p.supplier_id = e.id').where('p.is_active', true)
      )
      .limit(scope.limit ?? 0)
  }

  /** Pastilles des filtres actifs, libellées dans `locale` (barre de recherche). */
  async chips(filters: ProductDirectoryFilters, locale: string): Promise<SearchFilterChipType[]> {
    return buildFilterChips(filters, await this.labels(filters, locale))
  }

  /**
   * Entités d'un type avec leur libellé dans `locale`, sinon dans leur langue
   * source. Les entités sans aucun libellé sont écartées.
   */
  private async entries(
    entity: TranslatableEntity,
    locale: string,
    scope: SearchLabelScope = {}
  ): Promise<SearchVocabularyEntry[]> {
    const { table, foreignKey, parentTable, fields } = ENTITY_TRANSLATION_TABLES[entity]
    const field = fields[0]
    const query = db
      .from(`${parentTable} as e`)
      .leftJoin(`${table} as t`, (join) =>
        join.on(`t.${foreignKey}`, 'e.id').andOnVal('t.locale', locale)
      )
      .leftJoin(`${table} as s`, (join) =>
        join.on(`s.${foreignKey}`, 'e.id').andOn('s.locale', 'e.source_locale')
      )
      .whereRaw(`coalesce(t.${field}, s.${field}) is not null`)
      .orderBy('e.id')
      .select('e.id as id', db.raw(`coalesce(t.${field}, s.${field}) as label`))

    if (scope.ids) query.whereIn('e.id', scope.ids)
    if (scope.attributeSlug) {
      query.whereIn(
        'e.attribute_id',
        db.from('attributes').where('slug', scope.attributeSlug).select('id')
      )
    }

    const rows: Array<{ id: number; label: string }> = await query
    return rows.map((row) => ({ id: Number(row.id), label: row.label }))
  }
}
