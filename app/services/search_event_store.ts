import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  SEARCH_EVENT_DEDUPE_SECONDS,
  SEARCH_EVENT_PSEUDONYMISE_AFTER_DAYS,
  SEARCH_EVENT_RETENTION_DAYS,
  type SearchEventPayload,
} from '#shared/types/search_event'
import { isTypingContinuation } from '#shared/helpers/search_events'

/**
 * Écriture, dédoublonnage et rétention du journal des recherches (#171).
 *
 * Injecté dans les jobs `RecordSearchEventJob` et `PurgeSearchEventsJob`, chargés
 * au boot : pas d'import de modèle Lucid (d'où `db`), et pas d'import d'un job
 * (sinon cycle avec `SearchEventService`, qui dispatche le job).
 */
export default class SearchEventStore {
  /**
   * Écrit l'événement, sauf s'il prolonge la dernière recherche du même visiteur
   * (utilisateur connecté, ou session pour un anonyme) dans la fenêtre :
   *
   * - même terme, mêmes filtres : répétition (rechargement, retour arrière),
   *   rien n'est écrit ;
   * - terme qui prolonge ou raccourcit le précédent (recherche en direct : « sty »
   *   puis « stylo ») : la ligne existante est mise à jour, le journal ne garde
   *   que le terme abouti.
   *
   * Un visiteur sans compte ni session n'est pas reconnu : chaque recherche est
   * écrite. Renvoie `false` pour une répétition.
   */
  async persist(event: SearchEventPayload): Promise<boolean> {
    return db.transaction(async (trx) => {
      await this.lockVisitor(trx, event)
      const previous = await this.latestFromSameVisitor(trx, event)
      if (previous && previous.query === event.query) return false
      if (previous && isTypingContinuation(previous.query, event.query)) {
        await this.replace(trx, previous.id, event)
        return true
      }
      await this.insert(trx, event)
      return true
    })
  }

  /**
   * Sérialise les écritures d'un même visiteur (verrou consultatif relâché au
   * commit) : deux workers qui traitent « cra » et « crayon » en même temps
   * liraient sinon la même dernière recherche, et écriraient un doublon ou le
   * terme intermédiaire. Visiteur non identifiable : rien à fusionner, pas de verrou.
   */
  private async lockVisitor(trx: QueryClientContract, event: SearchEventPayload): Promise<void> {
    const visitor = event.userId !== null ? `user:${event.userId}` : event.sessionKey
    if (!visitor) return
    await trx.rawQuery('select pg_advisory_xact_lock(hashtext(?))', [`search_events:${visitor}`])
  }

  private async replace(trx: QueryClientContract, id: number, event: SearchEventPayload) {
    await trx
      .from('search_events')
      .where('id', id)
      .update({
        query: event.query,
        mode: event.mode,
        results_count: event.resultsCount,
        zero_results: event.resultsCount === 0,
      })
  }

  private async insert(trx: QueryClientContract, event: SearchEventPayload) {
    await trx.table('search_events').insert({
      source: event.source,
      query: event.query,
      filters: JSON.stringify(event.filters),
      category_id: event.categoryId,
      mode: event.mode,
      results_count: event.resultsCount,
      zero_results: event.resultsCount === 0,
      user_id: event.userId,
      organization_id: event.organizationId,
      session_key: event.sessionKey ?? null,
      locale: event.locale,
    })
  }

  /**
   * RGPD : détache les événements de plus de 90 jours de leur utilisateur (et de
   * l'empreinte de sa session), puis
   * supprime ceux de plus de 24 mois.
   */
  async purge(now: DateTime = DateTime.now()): Promise<{ pseudonymised: number; deleted: number }> {
    const pseudonymised = await db
      .from('search_events')
      .where((identified) => identified.whereNotNull('user_id').orWhereNotNull('session_key'))
      .where(
        'created_at',
        '<',
        now.minus({ days: SEARCH_EVENT_PSEUDONYMISE_AFTER_DAYS }).toJSDate()
      )
      .update({ user_id: null, session_key: null })
    const deleted = await db
      .from('search_events')
      .where('created_at', '<', now.minus({ days: SEARCH_EVENT_RETENTION_DAYS }).toJSDate())
      .delete()

    return { pseudonymised: Number(pseudonymised), deleted: Number(deleted) }
  }

  /**
   * Dernière recherche du même visiteur dans la fenêtre, sur le même écran, avec
   * les mêmes filtres et la même catégorie — celle qu'un nouvel événement peut
   * répéter ou prolonger. `undefined` si le visiteur n'est pas identifiable.
   */
  private async latestFromSameVisitor(
    trx: QueryClientContract,
    event: SearchEventPayload
  ): Promise<{ id: number; query: string | null } | undefined> {
    const sessionKey = event.sessionKey ?? null
    if (event.userId === null && sessionKey === null) return undefined

    const since = DateTime.now().minus({ seconds: SEARCH_EVENT_DEDUPE_SECONDS }).toJSDate()
    const query = trx
      .from('search_events')
      .where('source', event.source)
      .where('created_at', '>=', since)
      .whereRaw('filters = ?::jsonb', [JSON.stringify(event.filters)])
      .orderBy('id', 'desc')
      .select('id', 'query')
    if (event.userId !== null) query.where('user_id', event.userId)
    else query.where('session_key', sessionKey!).whereNull('user_id')
    if (event.categoryId === null) query.whereNull('category_id')
    else query.where('category_id', event.categoryId)

    return (await query.first()) ?? undefined
  }
}
