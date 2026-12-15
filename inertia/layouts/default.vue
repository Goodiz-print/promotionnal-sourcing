<script setup lang="ts">
import { ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { toast, Toaster } from 'vue-sonner'
import { useFlashToasts } from '~/composables/use_flash_toasts'
import type { Data } from '@generated/data'
import AppSidebar from '~/components/app/app_sidebar.vue'
import AppTopbar from '~/components/app/app_topbar.vue'
import GlobalSearchBar from '~/components/search/global_search_bar.vue'
import SearchFilterChips from '~/components/search/search_filter_chips.vue'
import SearchImageChip from '~/components/search/search_image_chip.vue'
import { useImageSearchChip } from '~/composables/use_image_search'
import { useSearchChips } from '~/composables/use_search_chips'
import ConfirmDialogHost from '~/components/app/confirm_dialog_host.vue'
import AdminSectionTabs from '~/components/admin/admin_section_tabs.vue'
import { useSidebarCollapsed } from '~/composables/use_sidebar_collapsed'
import { useSidebarPeek } from '~/composables/use_sidebar_peek'
import AppNavigationVeil from '~/components/app/app_navigation_veil.vue'
import BackgroundTaskTicker from '~/components/app/background_task_ticker.vue'

/**
 * Shell applicatif : sidebar fixe (panneau coulissant sur mobile) + topbar +
 * contenu sur fond « sunken ». Les pages posent leurs cartes blanches dessus.
 * Le contenu occupe toute la largeur disponible. Dès md, la sidebar se réduit à un rail d'icônes (choix mémorisé).
 * Réduite, elle se déplie au survol par-dessus le contenu (la grille garde la largeur du rail).
 * En back-office, les sous-onglets de la rubrique courante précèdent le contenu, et un
 * bandeau sous la topbar suit les tâches de fond de l'utilisateur.
 * Pendant un changement de page un peu long, le contenu est voilé sous un spinner
 * (la sidebar et la recherche restent utilisables).
 */
const page = usePage<Data.SharedProps>()

const mobileMenuOpen = ref(false)
const { collapsed, toggle } = useSidebarCollapsed()
const { peeking, enter: startPeek, leave: stopPeek } = useSidebarPeek()
// Pastilles des filtres actifs du catalogue, sous la barre de recherche.
const { chips: searchChips, remove: removeSearchChip } = useSearchChips()
// Pastille « photo » : la recherche courante du catalogue part d'une photo.
const imageChip = useImageSearchChip()

function toggleCollapsed() {
  stopPeek()
  toggle()
}

watch(
  () => page.url,
  () => {
    toast.dismiss()
    mobileMenuOpen.value = false
  }
)

useFlashToasts()
</script>

<template>
  <div
    class="min-h-screen bg-sunken md:grid md:transition-[grid-template-columns] md:duration-200 md:ease-out"
    :class="collapsed ? 'md:grid-cols-[72px_minmax(0,1fr)]' : 'md:grid-cols-[264px_minmax(0,1fr)]'"
  >
    <div
      v-if="mobileMenuOpen"
      class="fixed inset-0 z-40 bg-ink-950/40 md:hidden"
      aria-hidden="true"
      @click="mobileMenuOpen = false"
    />
    <aside
      id="app-sidebar"
      class="fixed inset-y-0 left-0 z-50 w-[272px] border-r border-hairline bg-card shadow-elevation-3 transition-[transform,width,box-shadow] duration-200 ease-out md:sticky md:top-0 md:h-screen md:translate-x-0"
      :class="[
        mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        collapsed && !peeking ? 'md:w-[72px]' : 'md:w-[264px]',
        collapsed && peeking ? 'md:shadow-elevation-3' : 'md:shadow-none',
      ]"
      @mouseenter="collapsed && startPeek()"
      @mouseleave="stopPeek"
    >
      <AppSidebar :collapsed="collapsed" :peek="peeking" @toggle-collapse="toggleCollapsed" />
    </aside>

    <div class="flex min-h-screen min-w-0 flex-col">
      <AppTopbar :menu-open="mobileMenuOpen" @toggle-menu="mobileMenuOpen = !mobileMenuOpen">
        <GlobalSearchBar />
        <template v-if="imageChip.active.value || searchChips.length > 0" #below>
          <div class="flex items-center gap-2">
            <SearchImageChip
              v-if="imageChip.active.value"
              :thumbnail="imageChip.thumbnail.value"
              :token="imageChip.token.value"
              @remove="imageChip.remove"
            />
            <SearchFilterChips
              v-if="searchChips.length > 0"
              class="min-w-0"
              :chips="searchChips"
              @remove="removeSearchChip"
            />
          </div>
        </template>
        <template #ticker>
          <BackgroundTaskTicker />
        </template>
      </AppTopbar>
      <AppNavigationVeil>
        <main class="flex w-full flex-1 flex-col px-4 py-6 md:px-8 md:py-8">
          <AdminSectionTabs />
          <slot />
        </main>
      </AppNavigationVeil>
    </div>
  </div>

  <Toaster position="top-center" rich-colors />
  <ConfirmDialogHost />
</template>
