<script setup lang="ts">
import { nextTick, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { toast, Toaster } from 'vue-sonner'
import { useFlashToasts } from '~/composables/use_flash_toasts'
import MarketingFooter from '~/components/marketing/marketing_footer.vue'
import MarketingHeader from '~/components/marketing/marketing_header.vue'
import ConfirmDialogHost from '~/components/app/confirm_dialog_host.vue'
import AppNavigationVeil from '~/components/app/app_navigation_veil.vue'
import { useScrollFx } from '~/composables/use_scroll_fx'

const page = usePage<Data.SharedProps>()
const { scan } = useScrollFx()

/* Le layout reste monté d'une page de la landing à l'autre : les nouveaux blocs
   [data-reveal] doivent être observés après chaque navigation. */
watch(
  () => page.url,
  async () => {
    toast.dismiss()
    await nextTick()
    scan()
  }
)

useFlashToasts()
</script>

<template>
  <div class="marketing overflow-x-clip">
    <MarketingHeader />
    <AppNavigationVeil>
      <main>
        <slot />
      </main>
    </AppNavigationVeil>
    <MarketingFooter />
  </div>
  <Toaster position="top-center" rich-colors />
  <ConfirmDialogHost />
</template>
