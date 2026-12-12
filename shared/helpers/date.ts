import { PLATFORM_TIMEZONE, type IsoDaySource } from '../types/date.js'

/**
 * Date courte dans la langue donnée (`toLocaleDateString`, format court par
 * défaut de la locale) : `formatShortDate('2026-11-24T10:00:00Z', 'fr')` →
 * `24/11/2026`. `value` est une date ISO telle que l'envoient les transformers.
 * Le jour est celui de `PLATFORM_TIMEZONE`, quel que soit le fuseau d'exécution.
 */
export function formatShortDate(value: string, locale: string): string {
  return new Date(value).toLocaleDateString(locale, { timeZone: PLATFORM_TIMEZONE })
}

/**
 * Date et heure dans la langue donnée, à l'heure de `PLATFORM_TIMEZONE` :
 * `formatDateTime('2026-11-25T01:51:00Z', 'fr')` → `25 nov. 2026, 02:51`.
 * Le fuseau explicite rend le texte identique en SSR et dans le navigateur (#289).
 */
export function formatDateTime(value: string, locale: string): string {
  return new Date(value).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: PLATFORM_TIMEZONE,
  })
}

/**
 * Jour calendaire `AAAA-MM-JJ` de `now` dans `PLATFORM_TIMEZONE` : la date du
 * jour à comparer aux échéances `AAAA-MM-JJ` (validité d'un prix), identique
 * en SSR et dans le navigateur.
 */
export function platformDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PLATFORM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Jour `AAAA-MM-JJ` d'une date de colonne `date` (luxon), `null` si absente. */
export function isoDay(date: IsoDaySource | null | undefined): string | null {
  return date?.toISODate() ?? null
}
