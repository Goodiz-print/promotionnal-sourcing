import type {
  RequestLogLevel,
  RequestLogLevelInput,
  TimedRoute,
} from '#shared/types/request_timing'

const NANOSECONDS_PER_MS = 1_000_000n

/**
 * Niveau de log d'une requête mesurée (#345) :
 * - au-delà du seuil (`>=`) : `warn`, qu'elle ait atteint une route ou non ;
 * - sinon `info` pour une requête routée ;
 * - sinon rien : fichiers statiques et assets Vite rapides ne noient pas les logs.
 */
export function requestLogLevel(input: RequestLogLevelInput): RequestLogLevel | null {
  if (input.durationMs >= input.slowRequestMs) return 'warn'
  return input.routed ? 'info' : null
}

/**
 * Libellé qui regroupe les requêtes d'une même route : son nom (`products.show`),
 * à défaut son motif (`/__transmit/events`), jamais l'URL réelle (identifiants,
 * querystring).
 */
export function routeLabel(route: TimedRoute | undefined): string | null {
  if (!route) return null
  return route.name || route.pattern
}

/** Durée en millisecondes, arrondie au dixième, entre deux relevés `process.hrtime.bigint()`. */
export function elapsedMs(startNs: bigint, endNs: bigint): number {
  const tenthsOfMs = (endNs - startNs) / (NANOSECONDS_PER_MS / 10n)
  return Number(tenthsOfMs) / 10
}

/** Valeur de l'en-tête `Server-Timing` (lisible dans l'onglet Réseau des DevTools). */
export function serverTimingHeader(durationMs: number): string {
  return `app;desc="Application";dur=${durationMs}`
}
