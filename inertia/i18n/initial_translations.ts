import type { usePage } from '@inertiajs/vue3'
import { router } from '@inertiajs/vue3'
import {
  STALE_DICTIONARY_RELOAD_KEY,
  TRANSLATIONS_PROP,
  type InitialTranslationsResult,
  type Translations,
} from '#shared/types/i18n'
import {
  hasTranslations,
  shouldReloadForStaleDictionary,
  withTranslations,
  type PageWithProps,
} from '#shared/helpers/i18n_dictionary'

/**
 * Amorçage navigateur du dictionnaire (#330).
 *
 * Le HTML rendu par le SSR ne contient plus le dictionnaire : la page initiale ne
 * porte que `translationsUrl`. On le charge (URL versionnée, déjà préchargée par
 * le `<link rel="preload">` du layout, cache immuable) puis on le réinjecte dans la
 * page **avant** l'hydratation : le rendu client est alors identique au SSR, et
 * Inertia, qui voit le prop `once` présent, ne le redemande plus aux navigations.
 *
 * Ce module fait des effets (lecture du DOM, réseau) : il n'a pas sa place dans
 * `shared/helpers`, qui fournit les calculs purs (`withTranslations`).
 */

/** Sous-ensemble de `fetch` utilisé, remplaçable en test. */
export type DictionaryFetcher = (
  url: string
) => Promise<Pick<Response, 'ok' | 'json' | 'redirected'>>

/** Dictionnaire reçu ; `redirected` : la version demandée était périmée. */
interface FetchedDictionary {
  messages: Translations
  redirected: boolean
}

/** Nombre d'essais avant d'hydrater sans dictionnaire (réseau coupé). */
const ATTEMPTS = 2

/** Page Inertia telle que la reçoit `createInertiaApp`. */
export type InitialPage = ReturnType<typeof usePage>

/** Page initiale sérialisée par Inertia dans `<script data-page="app">`. */
export function readInitialPage(root: ParentNode = document, id = 'app'): InitialPage | undefined {
  const script = root.querySelector(`script[data-page="${id}"][type="application/json"]`)
  return script?.textContent ? (JSON.parse(script.textContent) as InitialPage) : undefined
}

/**
 * Lecture du dictionnaire : un GET d'une ressource statique versionnée (pas une
 * mutation), d'où `fetch` et non une visite Inertia.
 */
async function fetchDictionary(
  url: string,
  fetcher: DictionaryFetcher
): Promise<FetchedDictionary> {
  const response = await fetcher(url)
  if (!response.ok) {
    throw new Error(`Dictionary request failed: ${url}`)
  }
  return { messages: (await response.json()) as Translations, redirected: response.redirected }
}

/** Essais séquentiels : le second n'a lieu que si le premier a échoué. */
async function fetchWithRetry(
  url: string,
  fetcher: DictionaryFetcher,
  attempt = 1
): Promise<FetchedDictionary | undefined> {
  try {
    return await fetchDictionary(url, fetcher)
  } catch {
    return attempt < ATTEMPTS ? fetchWithRetry(url, fetcher, attempt + 1) : undefined
  }
}

/**
 * Page initiale complétée par son dictionnaire, avec l'issue du chargement
 * (`ready`, `stale`, `missing` : cf. `InitialTranslationsStatus`). La page est
 * inchangée si elle le porte déjà (rendu sans SSR) ou si le chargement échoue.
 */
export async function withInitialTranslations<P extends PageWithProps>(
  page: P,
  fetcher: DictionaryFetcher = (url) => fetch(url)
): Promise<InitialTranslationsResult<P>> {
  const url = page.props.translationsUrl
  if (hasTranslations(page) || typeof url !== 'string') {
    return { page, status: 'ready' }
  }

  const fetched = await fetchWithRetry(url, fetcher)
  if (!fetched) {
    return { page, status: 'missing' }
  }
  const status = fetched.redirected ? 'stale' : 'ready'
  return { page: withTranslations(page, fetched.messages), status }
}

/** Accès au stockage de session : peut lever (navigation privée, stockage bloqué). */
function readStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

/**
 * Dictionnaire périmé : le HTML (rendu avec l'ancienne version) ne correspond pas
 * au dictionnaire reçu. On recharge le document, une seule fois par URL, pour
 * retrouver un HTML et un dictionnaire de la même version. Renvoie `true` si le
 * rechargement est lancé (ne pas monter l'application).
 */
export function reloadForStaleDictionary(
  requestedUrl: string,
  storage: Storage = sessionStorage,
  reload: () => void = () => window.location.reload()
): boolean {
  if (
    !shouldReloadForStaleDictionary(readStorage(storage, STALE_DICTIONARY_RELOAD_KEY), requestedUrl)
  ) {
    return false
  }
  try {
    storage.setItem(STALE_DICTIONARY_RELOAD_KEY, requestedUrl)
  } catch {
    // Sans stockage, pas de garde contre une boucle : on garde le dictionnaire reçu.
    return false
  }
  reload()
  return true
}

/**
 * Dictionnaire manquant après montage (chargement en échec) : rechargement partiel
 * du seul prop `translations` (un prop `once` demandé explicitement est toujours
 * renvoyé), pour remplacer les clés affichées par les textes.
 */
export function recoverMissingTranslations(
  reload: (options: { only: string[] }) => void = (options) => router.reload(options)
): void {
  reload({ only: [TRANSLATIONS_PROP] })
}
