<script setup lang="ts">
import { ref } from 'vue'
import { Camera, ImageUp, Loader2, Upload } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import BaseButton from '~/components/base/base_button.vue'
import BaseLinkButton from '~/components/base/base_link_button.vue'
import { IMAGE_UPLOAD_EXTENSIONS } from '#shared/types/image_upload'
import type { ImageSearchAccess } from '#shared/types/image_search'

/**
 * Panneau de recherche par image, sous la barre de recherche : zone de dépôt,
 * choix d'un fichier, prise de photo (mobile), mentions de format et de
 * confidentialité. Visiteur anonyme (`login`) : invitation à se connecter, sans
 * aucun champ fichier. Le dépôt lui-même est capté par le formulaire de la barre
 * (qui contient ce panneau) : `dragging` n'en est que l'état visuel.
 */
defineProps<{
  panelId: string
  access: Exclude<ImageSearchAccess, 'off'>
  sending?: boolean
  dragging?: boolean
  error?: string
  // Recherche plein écran (mobile) : dans le flux, sans cadre flottant.
  inline?: boolean
}>()

const emit = defineEmits<{ files: [files: File[]] }>()

const { t, locale } = useI18n()

const fileInput = ref<HTMLInputElement | null>(null)
const cameraInput = ref<HTMLInputElement | null>(null)
const accept = IMAGE_UPLOAD_EXTENSIONS.map((extension) => `.${extension}`).join(',')

function onChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  // Autorise le choix de la même photo juste après un refus.
  input.value = ''
  emit('files', files)
}
</script>

<template>
  <div
    :id="panelId"
    role="group"
    data-testid="search-image-panel"
    :aria-label="t('products.imageSearch.button')"
    class="flex flex-col gap-3 bg-card p-4 text-left"
    :class="
      inline
        ? 'mt-3'
        : 'absolute inset-x-0 top-full z-40 mt-2 rounded-xl border border-hairline shadow-elevation-3'
    "
  >
    <template v-if="access === 'login'">
      <p class="text-body-sm text-text-secondary">{{ t('products.imageSearch.loginPrompt') }}</p>
      <BaseLinkButton
        :href="urlFor('session.create', { locale })"
        size="sm"
        class="self-start"
        data-testid="search-image-login"
      >
        {{ t('common.nav.login') }}
      </BaseLinkButton>
    </template>

    <div
      v-else-if="sending"
      role="status"
      class="flex items-center justify-center gap-2 py-6 text-body-sm text-text-secondary"
    >
      <Loader2 :size="18" class="animate-spin" aria-hidden="true" />
      {{ t('products.imageSearch.analysing') }}
    </div>

    <template v-else>
      <div
        data-testid="search-image-dropzone"
        class="flex flex-col items-center gap-3 rounded-lg border border-dashed p-5 text-center"
        :class="dragging ? 'border-indigo-500 bg-brand-subtle' : 'border-input'"
      >
        <ImageUp :size="24" class="text-text-muted" aria-hidden="true" />
        <p class="text-body-sm text-text-secondary">{{ t('products.imageSearch.drop') }}</p>
        <div class="flex flex-wrap justify-center gap-2">
          <BaseButton variant="secondary" size="sm" @click="fileInput?.click()">
            <template #icon><Upload :size="16" aria-hidden="true" /></template>
            {{ t('products.imageSearch.choose') }}
          </BaseButton>
          <BaseButton variant="secondary" size="sm" class="md:hidden" @click="cameraInput?.click()">
            <template #icon><Camera :size="16" aria-hidden="true" /></template>
            {{ t('products.imageSearch.capture') }}
          </BaseButton>
        </div>
        <input
          ref="fileInput"
          type="file"
          class="hidden"
          data-testid="search-image-input"
          :accept="accept"
          :aria-label="t('products.imageSearch.choose')"
          @change="onChange"
        />
        <input
          ref="cameraInput"
          type="file"
          class="hidden"
          data-testid="search-image-capture"
          accept="image/*"
          capture="environment"
          :aria-label="t('products.imageSearch.capture')"
          @change="onChange"
        />
      </div>
      <p v-if="error" role="alert" class="text-body-sm text-danger">{{ error }}</p>
      <p class="text-caption text-text-muted">
        {{ t('products.imageSearch.hint') }} {{ t('products.imageSearch.privacy') }}
      </p>
    </template>
  </div>
</template>
