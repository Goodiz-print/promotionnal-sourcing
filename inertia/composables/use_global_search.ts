import { computed, ref, watch, type Ref } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { useSearchPreview } from '~/composables/use_search_preview'
import { useTypingPause } from '~/composables/use_typing_pause'
import { CATALOGUE_PAGE, CATALOGUE_PARTIAL_PROPS } from '~/composables/use_catalogue_visit'
import {
  catalogueUrlWithSearch,
  isSearchableTerm,
  normalizeSearchTerm,
  searchTermFromUrl,
} from '#shared/helpers/search_bar'

/** Pause de frappe avant de lancer la recherche en direct. */
export const SEARCH_DEBOUNCE_MS = 300

/**
 * Navigation vers le catalogue pour le terme courant. `refresh` met la grille à
 * jour sans quitter la page ni perdre le focus (visite partielle, historique
 * remplacé pour ne pas empiler chaque lettre) ; `open` y arrive depuis une
 * autre page.
 */
function useCatalogueNavigation(term: Ref<string>) {
  const page = usePage()
  const { locale } = useI18n()
  const onCatalogue = computed(() => page.component === CATALOGUE_PAGE)
  const indexUrl = () => urlFor('products.index', { locale: locale.value })

  function catalogueUrl(): string {
    return catalogueUrlWithSearch(onCatalogue.value ? (page.url ?? '') : indexUrl(), term.value)
  }

  function refresh() {
    router.get(
      catalogueUrl(),
      {},
      { preserveState: true, preserveScroll: true, replace: true, only: CATALOGUE_PARTIAL_PROPS }
    )
  }

  function open() {
    const search = normalizeSearchTerm(term.value)
    router.get(indexUrl(), search ? { search } : {})
  }

  /** Terme porté par l'URL courante (aucun hors du catalogue). */
  const termFromUrl = () => (onCatalogue.value ? searchTermFromUrl(page.url ?? '') : '')

  return { page, onCatalogue, termFromUrl, catalogueUrl, refresh, open }
}

/**
 * Navigation (retour arrière, lien, réinitialisation des filtres) : la barre
 * suit l'URL, sauf pendant la frappe (`isTyping`) où elle a une longueur
 * d'avance. Même terme aux espaces près : on ne touche pas à ce qui est tapé.
 */
function followUrl(term: Ref<string>, termFromUrl: () => string, isTyping: () => boolean) {
  const page = usePage()
  watch(
    () => page.url,
    () => {
      if (isTyping()) return
      if (normalizeSearchTerm(term.value) !== termFromUrl()) term.value = termFromUrl()
    }
  )
}

/**
 * Barre de recherche globale. L'URL du catalogue est la source de vérité du
 * terme : la barre l'y lit, et l'y écrit en conservant filtres et tri.
 *
 * - **sur le catalogue** : la grille se met à jour pendant la frappe ;
 * - **ailleurs** : un aperçu des premiers produits s'affiche sous la barre, et
 *   la validation ouvre le catalogue.
 *
 * `previewOnly` (recherche plein écran sur mobile, qui masque la grille) :
 * l'aperçu sert aussi sur le catalogue ; la grille n'est mise à jour qu'à la
 * validation.
 */
export function useGlobalSearch(previewOnly = false) {
  const { locale } = useI18n()
  const preview = useSearchPreview(() => locale.value)
  const term = ref('')
  const { page, onCatalogue, termFromUrl, catalogueUrl, refresh, open } =
    useCatalogueNavigation(term)
  term.value = termFromUrl()
  const liveGrid = computed(() => onCatalogue.value && !previewOnly)

  const typing = useTypingPause(() => {
    const emptied = normalizeSearchTerm(term.value) === ''
    if (!liveGrid.value) return preview.load(term.value)
    if (isSearchableTerm(term.value) || emptied) refresh()
  }, SEARCH_DEBOUNCE_MS)

  followUrl(term, termFromUrl, typing.pending)
  // Changement de page : l'aperçu de l'ancienne recherche n'a plus lieu d'être.
  watch(() => page.url, preview.clear)

  function onInput(value: string) {
    term.value = value
    typing.schedule()
  }

  /** Validation (Entrée, loupe) : recherche immédiate dans le catalogue. */
  function submit() {
    typing.cancel()
    preview.clear()
    if (onCatalogue.value) refresh()
    else open()
  }

  return { term, liveGrid, preview, onInput, submit, catalogueUrl }
}
