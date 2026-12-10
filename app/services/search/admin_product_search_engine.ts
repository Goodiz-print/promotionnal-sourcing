import type { AdminProductSearchDocument } from '#shared/types/admin_product'

/**
 * Index de recherche du back-office (#340) : tous les produits, publiés ou non,
 * cherchés par mots-clés. Classe abstraite = jeton d'injection ; l'implémentation
 * (Meilisearch ou inerte) est liée dans `providers/search_provider.ts`.
 *
 * Distinct de `SearchEngine` (index public) : un produit non publié ne doit
 * jamais pouvoir remonter au catalogue. PostgreSQL reste la source de vérité ;
 * toutes les écritures sont idempotentes.
 */
export default abstract class AdminProductSearchEngine {
  /** `false` pour le moteur inerte (pas de `MEILISEARCH_HOST`). */
  abstract readonly enabled: boolean

  /** Crée ou remplace ces documents (clé : `id`). */
  abstract upsert(documents: AdminProductSearchDocument[]): Promise<void>

  /** Retire ces produits de l'index (ids absents ignorés). */
  abstract remove(ids: number[]): Promise<void>

  /**
   * Reconstruit tout l'index à partir de ces lots (index temporaire échangé
   * atomiquement avec l'index actif). Renvoie le nombre de documents indexés.
   */
  abstract replaceAll(batches: AsyncIterable<AdminProductSearchDocument[]>): Promise<number>

  /**
   * Identifiants des produits qui correspondent à `query` (tous les mots
   * exigés), `limit` au plus, par pertinence. L'appelant recharge, filtre, trie
   * et pagine depuis PostgreSQL. Lève si le moteur est injoignable ou l'index
   * absent : l'appelant retombe alors sur la recherche PostgreSQL.
   */
  abstract search(query: string, limit: number): Promise<number[]>
}
