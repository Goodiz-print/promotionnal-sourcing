# Passkeys proposées dans le champ email du login

> Date : 2026-12-07

Sur la page de connexion, le navigateur (Chrome, Safari, gestionnaires de mots de
passe) propose désormais les passkeys du site directement dans le champ **E-mail**,
comme un identifiant enregistré (« conditional UI » de WebAuthn). Auparavant, une
passkey enregistrée n'était utilisable que via le bouton « Se connecter avec une
passkey » : en cliquant dans le champ email, rien n'était proposé.

- Le champ email porte `autocomplete="username webauthn"`.
- `PasskeyLogin` lance la cérémonie en saisie automatique au montage
  (`usePasskey().autofill`, `startAuthentication({ useBrowserAutofill: true })`).
  Elle reste en attente jusqu'au choix d'une passkey, puis poste le résultat sur
  `passkey.login` comme le bouton. Les routes et le serveur ne changent pas.
- Le bouton reste disponible (navigateurs sans saisie automatique) : un clic
  abandonne la saisie automatique en attente, qui est relancée si la fenêtre est
  fermée, si la cérémonie échoue ou si la connexion est refusée (nouveau défi).
- La cérémonie en attente est abandonnée au départ de la page
  (`usePasskey().cancel`).
- Navigateur sans saisie automatique : comportement inchangé, aucun message d'erreur.
- `isCancelledCeremony` déplacé dans `shared/helpers/passkey.ts` (testé).

Tests : `tests/unit/helpers/passkey.spec.ts`, `tests/inertia/passkeys.spec.ts`
(saisie automatique, relances, abandon), `tests/browser/auth/passkeys.spec.ts`
(connexion par saisie automatique sans clic, connexion par le bouton avec la
saisie automatique désactivée via `disablePasskeyAutofill`).
