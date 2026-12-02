import type { Page } from 'playwright'
import { matchesToast, recordedToasts } from '#tests/browser/utils/toasts'

/**
 * Actions communes aux specs navigateur. Les sélecteurs passent d'abord par
 * les rôles et libellés accessibles (texte français, locale `/fr`), puis par
 * `data-testid` quand le texte est ambigu ou variable.
 */

/** Bouton par son libellé exact (évite « Se connecter » ≠ « Se connecter avec une passkey »). */
export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

/** Toast vue-sonner affiché par le layout à partir des messages flash. */
export function toast(page: Page, text: string | RegExp) {
  return page.locator('[data-sonner-toast]').filter({ hasText: text })
}

const TOAST_TIMEOUT_MS = 10_000
const TOAST_POLL_MS = 100

/**
 * Attend qu'un toast flash contenant `text` ait été affiché — même s'il a déjà
 * disparu (cf. `toasts.ts`).
 */
export async function assertToast(page: Page, text: string | RegExp, elapsed = 0): Promise<void> {
  const toasts = await recordedToasts(page)
  if (matchesToast(toasts, text)) return
  if (elapsed >= TOAST_TIMEOUT_MS) {
    const seen = toasts.join(' | ') || 'aucun'
    // URL courante : distingue un envoi jamais parti d'une redirection inattendue.
    throw new Error(`Toast « ${text} » jamais affiché (toasts vus : ${seen}, page : ${page.url()})`)
  }
  await new Promise((resolve) => setTimeout(resolve, TOAST_POLL_MS))
  return assertToast(page, text, elapsed + TOAST_POLL_MS)
}

/** Remplit plusieurs champs, chacun repéré par son libellé, dans l'ordre. */
export async function fillByLabel(page: Page, fields: Record<string, string>): Promise<void> {
  // Saisies chaînées : chaque `fill` doit avoir mis à jour le v-model avant la suivante.
  await Object.entries(fields).reduce<Promise<void>>(
    (previous, [label, value]) =>
      previous.then(() => page.getByLabel(label, { exact: true }).fill(value)),
    Promise.resolve()
  )
}

/**
 * Bouton d'une boîte de confirmation (`BaseConfirmDialog`, `role="alertdialog"`).
 * Cherché dans la boîte et pas dans toute la page : tant qu'elle n'est pas
 * ouverte, `getByRole('button', …).last()` retombe sur le bouton de la ligne
 * qui l'ouvre (même libellé), le clic ne confirme rien et le toast attendu
 * n'arrive jamais.
 */
export function confirmButton(page: Page, name: string) {
  return page.getByRole('alertdialog').getByRole('button', { name, exact: true })
}
