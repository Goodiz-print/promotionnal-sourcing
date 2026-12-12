import { computed } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import { CATALOGUE_PAGE, CATALOGUE_PARTIAL_PROPS } from '~/composables/use_catalogue_visit'
import { catalogueUrlWithoutChip } from '#shared/helpers/search_chips'
import type { SearchChipKind, SearchFilterChipType } from '#shared/types/search_interpretation'

/** Clé du libellé de chaque type de pastille (repli quand le référentiel n'en donne pas). */
const CHIP_KEYS: Record<SearchChipKind, string> = {
  category: 'common.search.chips.category',
  priceFrom: 'common.search.chips.priceFrom',
  priceMax: 'common.search.chips.priceMax',
  moqMax: 'common.search.chips.moqMax',
  leadTimeMax: 'common.search.chips.leadTimeMax',
  originZone: 'common.search.chips.origin',
  attributeValue: 'common.search.chips.attributeValue',
  attributeFlag: 'common.search.chips.attributeFlag',
  certification: 'common.search.chips.certification',
  supplier: 'common.search.chips.supplier',
  eco: 'common.search.chips.eco',
}

/** Texte d'une pastille de filtre : libellé du référentiel, sinon libellé traduit du type. */
export function useSearchChipLabel() {
  const { t } = useI18n()

  return (chip: SearchFilterChipType): string => {
    if (chip.label) return chip.label
    if (chip.kind === 'originZone') return t(`${CHIP_KEYS.originZone}.${chip.value}`)
    return t(CHIP_KEYS[chip.kind], { amount: chip.amount ?? '' })
  }
}

/**
 * Pastilles des filtres actifs du catalogue, lues dans les props de la page
 * (`searchChips`, calculées par le serveur à partir de l'URL), et retrait d'une
 * pastille : visite partielle vers l'URL sans ce filtre. Hors catalogue : aucune.
 */
export function useSearchChips() {
  const page = usePage()

  const chips = computed<SearchFilterChipType[]>(() => {
    if (page.component !== CATALOGUE_PAGE) return []
    return (page.props.searchChips as SearchFilterChipType[] | undefined) ?? []
  })

  function remove(chip: SearchFilterChipType) {
    router.get(
      catalogueUrlWithoutChip(page.url ?? '', chip),
      {},
      { preserveState: true, preserveScroll: true, only: CATALOGUE_PARTIAL_PROPS }
    )
  }

  return { chips, remove }
}
