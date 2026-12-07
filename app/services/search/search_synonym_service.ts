import db from '@adonisjs/lucid/services/db'
import type { SynonymGroup } from '#shared/types/search'

/** Entité du référentiel dont les noms et synonymes alimentent le moteur. */
interface SynonymSource {
  /** Table de l'entité, qui porte la colonne `synonyms`. */
  table: string
  /** Table de ses traductions. */
  translations: string
  /** Clé étrangère des traductions vers l'entité. */
  foreignKey: string
  /** Colonne du nom traduit. */
  label: string
}

const SOURCES: readonly SynonymSource[] = [
  {
    table: 'categories',
    translations: 'category_translations',
    foreignKey: 'category_id',
    label: 'name',
  },
  {
    table: 'attribute_values',
    translations: 'attribute_value_translations',
    foreignKey: 'attribute_value_id',
    label: 'label',
  },
  {
    table: 'certifications',
    translations: 'certification_translations',
    foreignKey: 'certification_id',
    label: 'name',
  },
  {
    table: 'marking_techniques',
    translations: 'marking_technique_translations',
    foreignKey: 'marking_technique_id',
    label: 'name',
  },
]

/**
 * Synonymes métier de la recherche, dérivés du référentiel : pour chaque
 * catégorie, valeur d'attribut, certification et technique de marquage qui
 * déclare des `synonyms`, un groupe réunissant ces synonymes et les noms de
 * l'entité dans toutes les langues. « gourde » trouve ainsi « bouteille
 * isotherme » par mots-clés, sans dépendre du modèle sémantique.
 *
 * N'importe **aucun modèle Lucid** (requêtes `db` brutes), comme
 * `FilterableFacetsService` : le pilote Meilisearch l'injecte pour appliquer les
 * réglages de l'index.
 */
export default class SearchSynonymService {
  /** Groupes de termes équivalents, un par entité qui déclare des synonymes. */
  async groups(): Promise<SynonymGroup[]> {
    const perSource = await Promise.all(SOURCES.map((source) => this.groupsOf(source)))
    return perSource.flat()
  }

  private async groupsOf(source: SynonymSource): Promise<SynonymGroup[]> {
    const entities: { id: number; synonyms: string[] }[] = await db
      .from(source.table)
      .whereRaw('cardinality(synonyms) > 0')
      .select('id', 'synonyms')
      .orderBy('id')
    if (entities.length === 0) return []

    const labels: { entityId: number; label: string }[] = await db
      .from(source.translations)
      .whereIn(
        source.foreignKey,
        entities.map((entity) => entity.id)
      )
      .select({ entityId: source.foreignKey, label: source.label })
    const labelsByEntity = Map.groupBy(labels, (row) => row.entityId)

    return entities.map((entity) => [
      ...(labelsByEntity.get(entity.id) ?? []).map((row) => row.label),
      ...entity.synonyms,
    ])
  }
}
