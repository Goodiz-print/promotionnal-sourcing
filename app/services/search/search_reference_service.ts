import db from '@adonisjs/lucid/services/db'
import { ENTITY_TRANSLATION_TABLES, type TranslatableEntity } from '#shared/types/ai'
import { ORIGIN_ZONES, type ProductDirectoryFilters } from '#shared/types/product'
import { buildFilterChips } from '#shared/helpers/search_chips'
import type {
  SearchFilterChipType,
  SearchFilterLabels,
  SearchVocabulary,
  SearchVocabularyEntry,
} from '#shared/types/search_interpretation'

/** Attributs dont les valeurs entrent dans le référentiel montré au modèle. */
const MATERIAL_ATTRIBUTE = 'material'
const COLOR_ATTRIBUTE = 'color'

/** Restriction d'une lecture de libellés : par identifiants, ou par attribut (valeurs). */
interface LabelScope {
  ids?: number[]
  attributeSlug?: string
}

/**
 * Libellés localisés du référentiel de recherche (catégories, valeurs d'attribut,
 * certifications, techniques de marquage) :
 *
 * - `vocabulary` : le référentiel fermé donné au modèle qui interprète une requête ;
 * - `labels` : les libellés des entités référencées par des filtres, pour les
 *   pastilles de la barre de recherche.
 *
 * Un libellé absent dans la langue demandée est pris dans la langue source de
 * l'entité. Lecture par `db` : aucun modèle n'est nécessaire.
 */
export default class SearchReferenceService {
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

  /** Libellés des entités que ces filtres référencent, par identifiant. */
  async labels(
    filters: Pick<
      ProductDirectoryFilters,
      'categoryId' | 'attributeValueIds' | 'certificationIds' | 'markingTechniqueIds'
    >,
    locale: string,
    extraCategoryIds: number[] = []
  ): Promise<SearchFilterLabels> {
    const categoryIds = [...(filters.categoryId ? [filters.categoryId] : []), ...extraCategoryIds]
    const [categories, attributeValues, certifications, markingTechniques] = await Promise.all([
      this.byId('category', locale, categoryIds),
      this.byId('attribute_value', locale, filters.attributeValueIds),
      this.byId('certification', locale, filters.certificationIds),
      this.byId('marking_technique', locale, filters.markingTechniqueIds),
    ])
    return { categories, attributeValues, certifications, markingTechniques }
  }

  /** Pastilles des filtres actifs, libellées dans `locale` (barre de recherche). */
  async chips(filters: ProductDirectoryFilters, locale: string): Promise<SearchFilterChipType[]> {
    return buildFilterChips(filters, await this.labels(filters, locale))
  }

  private async byId(
    entity: TranslatableEntity,
    locale: string,
    ids: number[]
  ): Promise<Record<number, string>> {
    if (ids.length === 0) return {}
    const entries = await this.entries(entity, locale, { ids })
    return Object.fromEntries(entries.map((entry) => [entry.id, entry.label]))
  }

  /**
   * Entités d'un type avec leur libellé dans `locale`, sinon dans leur langue
   * source. Les entités sans aucun libellé sont écartées.
   */
  private async entries(
    entity: TranslatableEntity,
    locale: string,
    scope: LabelScope = {}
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
