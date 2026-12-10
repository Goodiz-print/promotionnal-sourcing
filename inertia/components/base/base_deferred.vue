<script setup lang="ts">
import { Deferred } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import BaseSkeleton from '~/components/base/base_skeleton.vue'

/**
 * Bloc alimenté par une prop différée (`inertia.defer`, #348) : tant que les props
 * `data` n'ont pas été chargées par Inertia, un squelette du design system tient la
 * place (hauteur réglée par `skeletonClass`) ; ensuite le slot par défaut s'affiche. Si le calcul a échoué
 * (`rescue: true` côté serveur), une alerte remplace le bloc au lieu d'un squelette sans fin.
 */
withDefaults(defineProps<{ data: string | string[]; skeletonClass?: string }>(), {
  skeletonClass: 'h-40',
})

const { t } = useI18n()
</script>

<template>
  <Deferred :data="data">
    <template #fallback>
      <div role="status" aria-busy="true" data-testid="deferred-loading">
        <span class="sr-only">{{ t('common.deferred.loading') }}</span>
        <BaseSkeleton class="w-full" :class="skeletonClass" />
      </div>
    </template>
    <template #rescue>
      <BaseAlert tone="danger" data-testid="deferred-error">{{
        t('common.deferred.error')
      }}</BaseAlert>
    </template>
    <slot />
  </Deferred>
</template>
