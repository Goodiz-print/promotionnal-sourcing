import { onBeforeUnmount, ref } from 'vue'
import { urlFor } from '~/client'
import { isSearchableTerm, normalizeSearchTerm } from '#shared/helpers/search_bar'
import type { SearchPreviewProductType, SearchPreviewType } from '#shared/types/search'

/** État de l'aperçu : rien demandé, en cours, résultats reçus, ou échec. */
export type SearchPreviewStatus = 'idle' | 'loading' | 'ready' | 'unavailable'

const EMPTY: SearchPreviewType = { products: [], total: 0, unavailable: false }
const UNAVAILABLE: SearchPreviewType = { ...EMPTY, unavailable: true }

/**
 * Lecture JSON de l'aperçu (GET, sans CSRF ni mutation). Étape à effet du
 * composable, pas un utilitaire : elle reste ici. Une réponse en erreur vaut
 * « recherche indisponible » ; une requête annulée lève, l'appelant l'ignore.
 */
async function fetchPreview(url: string, signal: AbortSignal): Promise<SearchPreviewType> {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal })
  return response.ok ? await response.json() : UNAVAILABLE
}

/**
 * Aperçu des premiers résultats sous la barre de recherche (hors catalogue).
 * Chaque nouvelle demande annule la précédente, pour qu'une réponse lente ne
 * remplace jamais celle du terme le plus récent.
 */
export function useSearchPreview(locale: () => string) {
  const status = ref<SearchPreviewStatus>('idle')
  const products = ref<SearchPreviewProductType[]>([])
  const total = ref(0)
  let controller: AbortController | undefined

  function apply(preview: SearchPreviewType, next: SearchPreviewStatus) {
    products.value = preview.products
    total.value = preview.total
    status.value = next
  }

  function clear() {
    controller?.abort()
    apply(EMPTY, 'idle')
  }

  async function load(term: string) {
    if (!isSearchableTerm(term)) return clear()

    controller?.abort()
    const current = new AbortController()
    controller = current
    status.value = 'loading'

    const query = encodeURIComponent(normalizeSearchTerm(term))
    const url = `${urlFor('search.preview', { locale: locale() })}?q=${query}`
    const preview = await fetchPreview(url, current.signal).catch(() => UNAVAILABLE)
    // Annulée par une frappe plus récente : c'est la réponse de celle-ci qui fera foi.
    if (!current.signal.aborted) apply(preview, preview.unavailable ? 'unavailable' : 'ready')
  }

  onBeforeUnmount(() => controller?.abort())

  return { status, products, total, load, clear }
}
