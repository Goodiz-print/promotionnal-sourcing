import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import {
  POPULAR_SEARCHES_KEPT,
  POPULAR_SEARCH_MIN_SESSIONS,
  POPULAR_SEARCH_WINDOW_DAYS,
  SEARCH_SUGGESTION_LIMIT,
} from '#shared/types/search_suggestion'

/** Source du journal retenue : les recherches saisies dans le catalogue. */
const SOURCE = 'catalogue'

/**
 * Agrégat des recherches populaires : par langue, les termes du catalogue qui ont
 * trouvé des résultats, comptés en visiteurs distincts — le **compte** quand la
 * recherche est connectée (une même personne sur cinq sessions ou appareils ne
 * compte qu'une fois), l'empreinte de session pour un anonyme ; seuls ceux qui atteignent le seuil sont classés, et les
 * premiers de chaque langue gardés. Paramètres : date du calcul, source, début de
 * la fenêtre, seuil de sessions, nombre de termes gardés.
 */
const REFRESH_POPULAR_SQL = `
  insert into popular_searches (locale, query, sessions_count, computed_at)
  select locale, query, sessions_count, ?
  from (
    select locale, query, sessions_count,
           row_number() over (
             partition by locale order by sessions_count desc, query
           ) as position
    from (
      select locale, query,
             count(distinct coalesce('user:' || user_id, session_key)) as sessions_count
      from search_events
      where source = ?
        and query is not null
        and results_count > 0
        and created_at >= ?
        and (session_key is not null or user_id is not null)
      group by locale, query
    ) as counted
    where sessions_count >= ?
  ) as ranked
  where position <= ?
`

/**
 * Suggestions de la barre de recherche vide (lot 2) :
 *
 * - **récentes** : les derniers termes de l'utilisateur connecté, lus dans son
 *   journal `search_events` (un anonyme garde les siens dans son navigateur) ;
 * - **populaires** : l'agrégat `popular_searches`, recalculé chaque nuit.
 *
 * Injecté dans `RefreshPopularSearchesJob`, chargé au boot : accès par `db`, pas
 * de modèle Lucid.
 */
export default class SearchSuggestionService {
  /** Derniers termes distincts cherchés par cet utilisateur, le plus récent d'abord. */
  async recent(userId: number, limit: number = SEARCH_SUGGESTION_LIMIT): Promise<string[]> {
    const rows = await db
      .from('search_events')
      .where('user_id', userId)
      .where('source', SOURCE)
      .whereNotNull('query')
      .groupBy('query')
      .orderByRaw('max(created_at) desc, max(id) desc')
      .limit(limit)
      .select('query')
    return rows.map((row) => row.query as string)
  }

  /** Termes populaires dans cette langue, le plus partagé d'abord. */
  async popular(locale: string, limit: number = SEARCH_SUGGESTION_LIMIT): Promise<string[]> {
    const rows = await db
      .from('popular_searches')
      .where('locale', locale)
      .orderBy('sessions_count', 'desc')
      .orderBy('query')
      .limit(limit)
      .select('query')
    return rows.map((row) => row.query as string)
  }

  /**
   * Recalcule l'agrégat depuis le journal : par langue, les termes du catalogue
   * qui ont trouvé des résultats et qu'au moins `POPULAR_SEARCH_MIN_SESSIONS`
   * visiteurs distincts (compte, ou session pour un anonyme) ont saisis sur la fenêtre ;
   * les `POPULAR_SEARCHES_KEPT` premiers par langue sont gardés. La table est
   * remplacée dans une transaction : un terme qui n'est plus populaire disparaît.
   * Renvoie le nombre de termes gardés.
   */
  async refreshPopular(now: DateTime = DateTime.now()): Promise<number> {
    const since = now.minus({ days: POPULAR_SEARCH_WINDOW_DAYS }).toJSDate()

    return db.transaction(async (trx) => {
      await trx.from('popular_searches').delete()
      const result = await trx.rawQuery(REFRESH_POPULAR_SQL, [
        now.toJSDate(),
        SOURCE,
        since,
        POPULAR_SEARCH_MIN_SESSIONS,
        POPULAR_SEARCHES_KEPT,
      ])
      return Number(result.rowCount ?? 0)
    })
  }
}
