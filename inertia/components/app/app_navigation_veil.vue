<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import {
  useNavigationLoading,
  useNavigationLoadingListener,
} from '~/composables/use_navigation_loading'

/**
 * Enveloppe le contenu d'un layout : pendant un changement de page un peu long
 * (`useNavigationLoading`), le contenu est voilé et non cliquable, et un spinner
 * reste centré dans la fenêtre (position collante) même si la page défile. Ce qui
 * est hors de l'enveloppe (sidebar, recherche) reste utilisable. Un seul layout est
 * monté à la fois : c'est lui qui branche les écouteurs du routeur.
 * Le spinner ne reste collant que si aucun ancêtre ne crée de conteneur de
 * défilement : les layouts coupent leur débordement avec `overflow-clip`, pas
 * `overflow-hidden`.
 */
const { t } = useI18n()
useNavigationLoadingListener()
const { loading } = useNavigationLoading()
</script>

<template>
  <div class="relative flex flex-1 flex-col">
    <div
      class="flex flex-1 flex-col transition-opacity duration-200"
      :class="loading ? 'pointer-events-none opacity-50' : ''"
      :aria-busy="loading || undefined"
    >
      <slot />
    </div>
    <!-- Région toujours montée : un lecteur d'écran n'annonce de façon fiable que le
         changement de texte d'une région live déjà présente dans le DOM. -->
    <p role="status" class="sr-only" data-testid="navigation-status">
      {{ loading ? t('common.nav.loading') : '' }}
    </p>
    <div
      v-if="loading"
      class="pointer-events-none absolute inset-0 z-20 flex items-start justify-center"
      data-testid="navigation-loader"
      aria-hidden="true"
    >
      <div
        class="sticky top-[40vh] mt-24 flex items-center justify-center rounded-full border border-hairline bg-card p-3 shadow-elevation-3"
      >
        <Loader2 :size="24" class="animate-spin text-indigo-500" />
      </div>
    </div>
  </div>
</template>
