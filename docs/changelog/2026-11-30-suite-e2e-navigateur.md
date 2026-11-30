# Suite de tests navigateur (e2e)

> Date : 2026-11-30

Parcours utilisateurs complets joués dans un vrai Chromium (Playwright, via
`@japa/browser-client`), suite `browser` : `pnpm test:browser`. Mode d'emploi,
socle et conventions : `docs/tests.md`, section « Tests navigateur (e2e) ».

- **Socle** (`tests/browser/utils/`) : `useBrowserApp` (base en transaction par
  test, stockage, Ghostscript, TVA, mails et passerelles Stripe factices),
  liens signés lus dans les mails envoyés, attente de l'hydratation de Vue
  après chaque `visit()`, fin de test qui laisse finir les requêtes serveur
  avant le rollback. `browserContext.loginAs(user)` évite le formulaire de
  connexion quand il n'est pas l'objet du test.
- **Auth & onboarding** (`tests/browser/auth/`) : inscription et vérification
  d'e-mail, onboarding acheteur et fournisseur, inscription agence,
  connexion / déconnexion, compte suspendu, garde-fous de routes, mot de passe
  oublié, invitations, passkey (authentificateur virtuel Chromium).
- **Cycle devis** (`tests/browser/quotes/`) : catalogue, panier de devis et
  checkout, RFQ manuelle, réponse fournisseur par PDF et par devis structuré,
  acceptation et commande jusqu'à la livraison, messagerie, notifications,
  droits par rôle.
- **Espace fournisseur** (`tests/browser/supplier/`) : profil, documents et
  adresse de devis, produits, contacts, consultations, campagnes et
  portefeuille, abonnement, droits d'accès.
- **CI** : nouveau job `test-browser` (Chromium mis en cache, traces
  Playwright publiées en artefact en cas d'échec).
- **Vite** : ni HMR ni surveillance des fichiers en test.
- **Corrections révélées par les parcours** : les toasts flash du premier
  rendu étaient perdus (appel avant l'abonnement du `<Toaster>`, dans les
  trois layouts, désormais partagé par le composable `useFlashToasts`) ; le
  refus de connexion d'un compte suspendu (mot de passe ou passkey) n'était pas
  affiché, c'est désormais un message flash d'erreur ; le layout marketing
  affiche aussi les messages de succès.
- **Messages d'erreur traduits** : « Invalid user credentials » (mauvais mot de
  passe), « Access denied » (refus d'autorisation, 403) et « Unauthorized
  access » s'affichaient en anglais quelle que soit la langue. Les clés
  `errors.E_INVALID_CREDENTIALS`, `errors.E_AUTHORIZATION_FAILURE` et
  `errors.E_UNAUTHORIZED_ACCESS`, lues par `@adonisjs/auth` et
  `@adonisjs/bouncer`, sont ajoutées dans les 9 langues.
- `data-testid` ajoutés là où le texte est ambigu (boutons « Nouveau produit »
  et « Lancer une campagne », consultations).
