import type { IncomingMessage, ServerResponse } from 'node:http'

/** Ce que la règle d'exclusion sait d'une réponse au moment d'écrire ses en-têtes. */
export interface CompressionCandidate {
  /** URL de la requête, chaîne de requête comprise. */
  url: string
  /** Valeur brute de `Content-Type` (chaîne, tableau ou absente). */
  contentType: unknown
  /** Code HTTP de la réponse. */
  statusCode: number
  /** Valeur brute de `Content-Range`, posée sur une réponse partielle. */
  contentRange: unknown
}

/**
 * Signature Node du middleware `compression` : le paquet est typé pour
 * Express, mais ne lit que les objets `http` de Node qu'AdonisJS expose.
 */
export type NodeCompressionHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void
) => void
