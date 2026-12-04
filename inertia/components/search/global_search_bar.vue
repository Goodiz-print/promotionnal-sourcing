<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { ArrowLeft, Search } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseIconButton from '~/components/base/base_icon_button.vue'
import SearchBox from '~/components/search/search_box.vue'
import { useFocusTrap } from '~/composables/use_focus_trap'

/**
 * Recherche de produits de la barre du haut. Dès `md`, le champ est en place ;
 * sur mobile, une loupe ouvre la recherche en plein écran. Le plein écran est
 * téléporté dans `<body>` : la barre du haut (`backdrop-blur`) emprisonnerait
 * un élément `fixed`. Le `<Teleport>` n'existe qu'une fois le composant monté :
 * rendu côté serveur, il fait échouer l'hydratation de toute la page.
 */
const page = usePage()
const { t } = useI18n()

const overlayOpen = ref(false)
const mounted = ref(false)
onMounted(() => (mounted.value = true))
// Le champ prend le focus lui-même (`autofocus`) ; le piège le garde dans le
// plein écran et le rend à la loupe à la fermeture.
const overlay = ref<HTMLElement | null>(null)
const { onTab } = useFocusTrap(overlay, () => overlayOpen.value, { focusFirst: false })
const path = computed(() => (page.url ?? '').split('?')[0])

// Changement de page (produit choisi dans l'aperçu, lien) : le plein écran se
// referme. Sur le catalogue, seule la query string bouge pendant la frappe.
watch(path, () => (overlayOpen.value = false))

/** Un lien suivi dans le plein écran le referme, même s'il mène à la page courante. */
function onOverlayClick(event: MouseEvent) {
  if ((event.target as Element).closest('a')) overlayOpen.value = false
}
</script>

<template>
  <div class="hidden max-w-xl md:block" data-testid="global-search">
    <SearchBox />
  </div>

  <div class="flex justify-end md:hidden">
    <BaseIconButton
      :label="t('common.search.open')"
      aria-haspopup="dialog"
      :aria-expanded="overlayOpen"
      @click="overlayOpen = true"
    >
      <Search :size="20" aria-hidden="true" />
    </BaseIconButton>
  </div>

  <Teleport v-if="mounted" to="body">
    <div
      v-if="overlayOpen"
      ref="overlay"
      role="dialog"
      aria-modal="true"
      :aria-label="t('common.search.label')"
      data-testid="search-overlay"
      class="fixed inset-0 z-50 flex items-start gap-2 overflow-y-auto bg-card p-3 md:hidden"
      @click="onOverlayClick"
      @keydown.tab="onTab"
    >
      <BaseIconButton :label="t('common.search.close')" @click="overlayOpen = false">
        <ArrowLeft :size="20" aria-hidden="true" />
      </BaseIconButton>
      <SearchBox
        variant="overlay"
        autofocus
        @submitted="overlayOpen = false"
        @dismiss="overlayOpen = false"
      />
    </div>
  </Teleport>
</template>
