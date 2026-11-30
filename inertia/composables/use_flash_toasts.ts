import { onMounted, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { toast } from 'vue-sonner'

interface FlashMessages {
  error?: string | null
  success?: string | null
}

/** Affiche les messages flash du serveur (`error`, `success`) en toasts. */
function showFlashToasts(flash: FlashMessages | undefined): void {
  if (flash?.error) toast.error(flash.error)
  if (flash?.success) toast.success(flash.success)
}

/**
 * Toasts des messages flash, pour les layouts qui portent un `<Toaster>`.
 *
 * Premier rendu : `onMounted`, pas `watch({ immediate: true })`. Ce dernier
 * tirerait pendant le `setup()` du layout, avant que son `<Toaster>` enfant ne
 * soit abonné au store de vue-sonner : le toast serait perdu (message d'une
 * redirection serveur, compte suspendu, invitation acceptée…).
 * Navigations Inertia suivantes : le layout reste monté, on suit `flash`.
 */
export function useFlashToasts(): void {
  const page = usePage<{ flash?: FlashMessages }>()
  onMounted(() => showFlashToasts(page.props.flash))
  watch(() => page.props.flash, showFlashToasts, { deep: true })
}
