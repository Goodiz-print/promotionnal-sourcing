import logger from '@adonisjs/core/services/logger'
import server from '@adonisjs/core/services/server'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { BrowserContext } from 'playwright'

/**
 * Requêtes HTTP en cours sur le serveur de test.
 *
 * Le serveur tourne dans le process Japa et partage la transaction globale du
 * test : une requête encore en vol quand le test se termine (prefetch Inertia,
 * visite déclenchée par le dernier clic) s'exécuterait après le rollback —
 * « Transaction query already complete » — et ferait échouer le test suivant.
 */
let inFlight = 0
let tracking = false

/**
 * Flux SSE des notifications (Transmit, ouvert par le layout sur chaque page
 * connectée) : il reste ouvert tant que la page vit et ne touche pas à la base.
 * Le compter faisait attendre `waitForIdleServer` jusqu'à son plafond (10 s)
 * à chaque test, et la suite dépassait le délai du job CI.
 */
const LONG_LIVED_STREAMS = ['/__transmit/events']

function track(request: IncomingMessage, response: ServerResponse): void {
  const isStream = LONG_LIVED_STREAMS.some((path) => request.url?.startsWith(path))
  if (isStream) return
  inFlight += 1
  response.once('close', () => {
    inFlight -= 1
  })
}

/** Branche le compteur sur le serveur HTTP de test (une seule fois). */
export function trackInFlightRequests(): void {
  const nodeServer = server.getNodeServer()
  if (tracking || !nodeServer) return
  nodeServer.on('request', track)
  tracking = true
}

const POLL_MS = 20
const MAX_WAIT_MS = 10_000

/**
 * Attend que le serveur n'ait plus aucune requête en cours (10 s au plus).
 * Au-delà, on le signale : une requête bloquée finirait après le rollback et
 * l'erreur apparaîtrait, trompeuse, dans le test suivant.
 */
export async function waitForIdleServer(elapsed = 0): Promise<void> {
  if (inFlight <= 0) return
  if (elapsed >= MAX_WAIT_MS) {
    logger.warn({ inFlight }, 'e2e : requêtes encore en cours après 10 s en fin de test')
    return
  }
  await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  return waitForIdleServer(elapsed + POLL_MS)
}

/**
 * Fin de test, avant le rollback de la transaction :
 * 1. laisser le serveur terminer les requêtes en cours, pages ouvertes — une
 *    page fermée trop tôt interrompt la connexion, l'événement `close` part
 *    alors que le handler s'exécute encore et le compteur ne le voit plus ;
 * 2. fermer les pages (plus aucune nouvelle requête) ;
 * 3. attendre celles parties entre-temps.
 * Le contexte reste ouvert : le plugin y arrête la trace Playwright puis le ferme.
 */
export async function settleBrowser(context: BrowserContext | undefined): Promise<void> {
  await waitForIdleServer()
  await Promise.all((context?.pages() ?? []).map((page) => page.close()))
  await waitForIdleServer()
}
