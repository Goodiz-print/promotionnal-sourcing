import { onMounted, ref } from 'vue'
import {
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from '@simplewebauthn/browser'
import { isCancelledCeremony } from '#shared/helpers/passkey'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'

/**
 * Récupère les options de la cérémonie WebAuthn. Un `GET` JSON en lecture seule
 * (le défi est stocké en session côté serveur) : seul endpoint JSON du flux, le
 * navigateur en a besoin avant de pouvoir parler à l'authentificateur. Le
 * résultat, lui, repart par une mutation Inertia (`useForm`).
 */
async function fetchOptions<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  })
  if (!response.ok) throw new Error(`passkey options: HTTP ${response.status}`)
  return (await response.json()) as T
}

// Les cérémonies ci-dessous sont des orchestrations à effets (requête HTTP,
// authentificateur du navigateur), sans état propre : elles restent ici, hors
// de `shared/helpers/`, et `usePasskey` les expose.

async function register(optionsUrl: string): Promise<string | null> {
  const optionsJSON = await fetchOptions<PublicKeyCredentialCreationOptionsJSON>(optionsUrl)
  try {
    return JSON.stringify(await startRegistration({ optionsJSON }))
  } catch (error) {
    if (isCancelledCeremony(error)) return null
    throw error
  }
}

async function runAuthentication(
  optionsUrl: string,
  useBrowserAutofill: boolean
): Promise<string | null> {
  const optionsJSON = await fetchOptions<PublicKeyCredentialRequestOptionsJSON>(optionsUrl)
  try {
    return JSON.stringify(await startAuthentication({ optionsJSON, useBrowserAutofill }))
  } catch (error) {
    if (isCancelledCeremony(error)) return null
    throw error
  }
}

/** Connexion déclenchée par un clic : le navigateur ouvre sa fenêtre de choix. */
function authenticate(optionsUrl: string): Promise<string | null> {
  return runAuthentication(optionsUrl, false)
}

/**
 * Connexion par saisie automatique (« conditional UI ») : le navigateur propose
 * les passkeys du site dans le champ `autocomplete="username webauthn"`. La
 * promesse reste en attente jusqu'au choix d'une passkey ; elle se résout à
 * `null` si le navigateur ne le permet pas ou si la cérémonie est abandonnée
 * (clic sur le bouton, départ de la page).
 */
async function autofill(optionsUrl: string): Promise<string | null> {
  if (!(await browserSupportsWebAuthnAutofill())) return null
  return runAuthentication(optionsUrl, true)
}

/** Abandonne la cérémonie en cours (saisie automatique en attente au départ de la page). */
function cancel(): void {
  WebAuthnAbortService.cancelCeremony()
}

/**
 * Cérémonies WebAuthn côté navigateur. `register`, `authenticate` et `autofill`
 * retournent la réponse de l'authentificateur **sérialisée en JSON** (prête à
 * être postée), ou `null` si l'utilisateur annule ; toute autre erreur est propagée.
 */
export function usePasskey() {
  // Évalué au montage : le rendu serveur (SSR) n'a pas de `navigator`.
  const supported = ref(false)
  onMounted(() => {
    supported.value = browserSupportsWebAuthn()
  })

  return { supported, register, authenticate, autofill, cancel }
}
