import type { BrowserContext, CDPSession } from 'playwright'

/**
 * Helpers d'authentification partagés entre les specs navigateur du domaine
 * Auth & Onboarding.
 */

/**
 * Active l'authentificateur virtuel CDP (WebAuthn) sur la session de page
 * fournie. Utilisé pour les tests de passkeys sans matériel physique.
 *
 * Prérequis : lancer la suite avec
 *   PASSKEY_RP_ID=localhost PASSKEY_ORIGIN=http://localhost:<PORT>
 * (dérivé automatiquement quand PORT est passé dans l'environnement).
 *
 * @param existingId - Si fourni, réutilise l'authentificateur déjà créé
 *   (Chromium interdit deux authentificateurs `internal` dans le même
 *   contexte navigateur). Utile après une navigation qui invalide la
 *   session CDP initiale mais conserve l'authentificateur.
 */
export async function enableVirtualAuthenticator(
  cdp: CDPSession,
  existingId?: string
): Promise<string> {
  await cdp.send('WebAuthn.enable', { enableUI: false })
  if (existingId) return existingId

  const result = (await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })) as { authenticatorId: string }
  return result.authenticatorId
}

/**
 * Simule un navigateur sans saisie automatique des passkeys (« conditional UI ») :
 * la page de login ne propose alors la passkey que via son bouton. À appeler
 * avant la navigation, le script s'appliquant aux pages chargées ensuite.
 *
 * Utile pour tester le bouton : l'authentificateur virtuel de Chromium répond
 * sinon tout seul à la saisie automatique dès l'arrivée sur la page.
 */
export async function disablePasskeyAutofill(context: BrowserContext): Promise<void> {
  // Script en texte : la config TypeScript des tests n'inclut pas les types du DOM.
  await context.addInitScript({
    content: 'PublicKeyCredential.isConditionalMediationAvailable = async () => false',
  })
}
