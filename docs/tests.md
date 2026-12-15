# Tests — Configuration et conventions

## Stack

| Couche                      | Framework                | Environnement                                               |
| --------------------------- | ------------------------ | ----------------------------------------------------------- |
| Backend (unit + functional) | Japa                     | PostgreSQL (`pgvector/pgvector:pg18`), en local comme en CI |
| Frontend (composants Vue)   | Vitest + @vue/test-utils | happy-dom                                                   |

---

## Backend — Japa

### Commandes

```bash
pnpm test:db                         # démarre la base de test (une fois)
pnpm test                            # toutes les suites
node ace test --suites=unit          # tests unitaires uniquement
node ace test --suites=functional    # tests fonctionnels uniquement
pnpm test:browser                    # parcours e2e dans Chromium (voir plus bas)
```

### Suites

Configurées dans `adonisrc.ts` :

- **unit** → `tests/unit/**/*.spec.ts` (timeout 2s)
- **functional** → `tests/functional/**/*.spec.ts` (timeout 30s)
- **browser** → `tests/browser/**/*.spec.ts` (timeout 300s)

### Bootstrap (`tests/bootstrap.ts`)

Plugins Japa enregistrés :

- `assert()` — assertions classiques
- `apiClient()` — client HTTP pour les tests fonctionnels (`client.get(...)`)
- `pluginAdonisJS(app)` — intégration AdonisJS (IoC, providers)
- `dbAssertions(app)` — assertions base de données Lucid
- `inertiaApiClient(app)` — `.withInertia()`, `assertInertiaPropsContains(...)`, `response.inertiaProps`
- `sessionApiClient(app)` — session/`loginAs` sur les requêtes
- `shieldApiClient()` — `.withCsrfToken()`
- `authApiClient(app)` — `.loginAs(user)` sur les requêtes
- `browserClient(...)`, `sessionBrowserClient(app)`, `authBrowserClient(app)` — suite
  `browser` uniquement : `visit()`, `browserContext.loginAs(user)` (voir « Tests navigateur »)
- `awaitedLoginBrowserClient()` (`tests/browser/utils/login.ts`) — **après** les deux
  précédents : fait attendre à `browserContext.loginAs` la pose du cookie de session
  (`@adonisjs/auth` ne l'attend pas, le `visit()` suivant partait parfois sans session)

### Base de données en test

**PostgreSQL est le seul moteur supporté**, tests compris (version cible : voir [`postgres.md`](postgres.md)) : le schéma dépend de pgvector,
`tsvector`, des colonnes générées, de `text[]` et de contraintes `CHECK` posées en SQL brut.
`config/database.ts` n'expose plus qu'une connexion `pg` — il n'y a plus de variable
`DB_CONNECTION`, ni de repli SQLite (il ne faisait plus tourner les migrations, et testait
de toute façon un moteur différent de la production).

`.env.test` porte la configuration de la base de test (`127.0.0.1:5441`, base `test`), donc
**aucune variable à passer à la main** :

```bash
pnpm test:db   # docker compose --profile test up -d postgres_test
pnpm test
```

Le service `postgres_test` du `docker-compose.yml` écoute sur **5441** (les ports 5430-5439 sont pris
par d'autres projets) et stocke ses données en `tmpfs` — rien ne survit à l'arrêt du
conteneur, c'est voulu.

Ordre de chargement AdonisJS : `.env.test.local` → `.env.test` → `.env`. Les valeurs de
`.env.test` écrasent donc celles de `.env`, mais une **vraie variable d'environnement** prime
sur les deux — c'est ainsi que la CI impose son propre hôte et son propre port sans toucher
au fichier.

#### Garde-fou : impossible de viser la base de dev

La suite tronque toutes les tables au fil des groupes. `tests/bootstrap.ts` refuse donc de
démarrer si `DB_DATABASE` ne se termine pas par `test` :

```
Base de données "promotionnal-sourcing_dev" refusée : la suite tronque toutes les tables
et n'accepte qu'une base dont le nom se termine par "test".
```

#### Initialisation par groupe — `useDatabase`

`tests/utils/setup.ts` expose `useDatabase(group, options)`, qui branche le cycle de vie
base de données d'un groupe : **une fois par groupe**, `truncate()` (qui lance au passage
`migration:run`, idempotent) puis les seeders ; **avant chaque test**, une transaction globale
annulée à sa fin (rollback). Le `db:truncate` de fin de groupe est le cleanup du hook : le
groupe suivant repart d'une base vide. C'est le seul point d'entrée — on ne recopie plus les
hooks dans chaque spec.

Conséquence : un test peut muter les données semées sans polluer le suivant, et le catalogue
n'est plus re-semé à chaque test. Les `db.transaction()` du code testé deviennent des
savepoints. **Les séquences d'identifiants ne sont pas remises à zéro** par le rollback : ne
jamais écrire un `id` en dur dans un test.

```ts
useDatabase(group) // rôles + permissions (semés une fois), transaction par test
useDatabase(group, { seed: 'full' }) // MainSeeder (catalogue + dev user)
useDatabase(group, { seed: 'full', perTest: false }) // sans transaction par test (lecture seule)
useDatabase(group, { extraSeeders: [CategorySeeder] })
useDatabase(group, { seed: 'none' }) // vidage seul
```

| option         | valeurs                                                                 | défaut    |
| -------------- | ----------------------------------------------------------------------- | --------- |
| `seed`         | `'none'`, `'roles'`, `'full'`                                           | `'roles'` |
| `extraSeeders` | seeders joués après les précédents                                      | `[]`      |
| `perTest`      | `true` = transaction annulée par test, `false` = aucune (lecture seule) | `true`    |

`'full'` passe par `MainSeeder` (= `ReferenceSeeder` + démo) et non `db:seed` : ce
dernier exécuterait chaque seeder isolément, donc `dev_user` avant les rôles.

Un groupe `perTest: false` n'est protégé par rien : il ne doit **jamais** écrire en base.

### Factories et helpers

Les entités socle se créent par **factory Lucid** (`database/factories/`), jamais par
`Model.create` inline : c'est ce qui a produit six variantes divergentes de « créer un
membre » — certaines oubliant `joined_at`, d'autres hachant le mot de passe une fois de
trop.

```ts
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { OrganizationInvitationFactory } from '#database/factories/organization_invitation_factory'

await UserFactory.create() // email et nom aléatoires
await UserFactory.merge({ email: 'owner@example.com' }).create()
await UserFactory.apply('unverified').create() // email non vérifié (verrouillé par `emailVerified`)
await OrganizationFactory.apply('supplier').create() // états : supplier, both, archived
await OrganizationInvitationFactory.apply('expired')
  .merge({ organizationId: org.id, email: 'invited@example.com' })
  .create()

// Demandes de devis : les clés étrangères restent à fournir par l'appelant
const rfq = await RfqFactory.apply('published').merge({ buyerOrganizationId: org.id }).create()
await RfqItemFactory.merge({ rfqId: rfq.id, name: 'Tote bag', quantity: 100 }).create()
await RfqSupplierFactory.apply('sent') // états : (défaut `pending`), sent
  .merge({ rfqId: rfq.id, supplierOrganizationId: supplier.id })
  .create()
```

> Les utilisateurs sont **vérifiés par défaut** (`emailVerifiedAt` renseigné) : sans ça,
> le middleware `emailVerified` redirigerait chaque spec vers l'écran de vérification.
>
> Toute spec qui appelle `POST /signup` (ou change l'email d'un compte) met un mail en
> queue ; sous `QUEUE_DRIVER=sync` il part immédiatement. Il faut donc `mail.fake()` dans
> le groupe, sinon le test attend le timeout d'un vrai SMTP (~30 s) puis échoue.

> **Passkeys** : `FakeAuthenticator` (`tests/utils/fake_authenticator.ts`) joue le rôle du
> navigateur et de l'authentificateur (clé ES256, attestation `none`) : `register({ challenge })`
> et `authenticate({ challenge, counter })` produisent des réponses acceptées par la vraie
> vérification de `@simplewebauthn/server`. Le défi se pose en session avec
> `.withSession({ 'passkey.authentication': { value, expiresAt } })`, sans aller-retour par
> la route `options`. `PasskeyFactory` crée la ligne en base ; lui passer `credentialId` et
> `publicKey` de l'authentificateur pour une vraie connexion.

> Le mot de passe (`TEST_PASSWORD`, `'password123'`) est passé **en clair** : `User`
> compose `withAuthFinder`, dont le hook `beforeSave` le hache. Un `hash.make()` en amont
> produirait un hash de hash — invisible avec `loginAs`, mais un `POST /login` échouerait.

`tests/utils/organizations.ts` couvre les gestes qui touchent plusieurs tables :

| helper                                                     | rôle                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------- |
| `joinOrganization(user, org, role?, { asCurrent })`        | adhésion (`joined_at` toujours renseigné)                       |
| `createMember(org, role?, overrides?, options?)`           | utilisateur **+** adhésion                                      |
| `createOrganizationWithOwner(overrides?, ownerOverrides?)` | organisation **+** son owner                                    |
| `createMemberOf(orgSlug, role?)`                           | membre d'une organisation déjà semée                            |
| `seededDevUser(orgSlug)`                                   | propriétaire de démo (seed `full`) basculé sur son organisation |

N'écrire une factory que pour une entité **créée directement par les specs**. Le catalogue
(produits, catégories, fournisseurs) passe par `MainSeeder` : il a besoin d'un jeu cohérent,
pas d'instances isolées.

### Exemple test fonctionnel

```ts
import { test } from '@japa/runner'

test.group('Users', (group) => {
  useDatabase(group)

  test('liste les utilisateurs', async ({ client }) => {
    const response = await client.get('/users')
    response.assertStatus(200)
  })

  test('crée un utilisateur', async ({ client }) => {
    const response = await client.post('/users').json({
      email: 'test@example.com',
      password: 'secret1234',
    })
    response.assertStatus(201)
  })
})
```

### Exemple test unitaire

```ts
import { test } from '@japa/runner'
import { MyService } from '#services/my_service'

test.group('MyService', () => {
  test('calcule correctement', ({ assert }) => {
    const result = MyService.compute(2, 3)
    assert.equal(result, 5)
  })
})
```

---

## Tests navigateur (e2e) — Japa browser-client

Parcours complets dans un vrai Chromium (Playwright), suite `browser`
(`tests/browser/**/*.spec.ts`). Le serveur HTTP de test est démarré **dans le
process Japa** : la transaction globale par test, les factories, `container.swap`
et `mail.fake()` s'appliquent donc aussi aux requêtes du navigateur. Pas de
build : Vite sert les pages en middleware (SSR compris), HMR et watcher
désactivés en test (`vite.config.ts`).

### Commandes

```bash
pnpm test:db                                   # base de test (une fois)
pnpm exec playwright install chromium          # navigateur (une fois)
pnpm test:browser                              # toute la suite
node ace test browser --files=tests/browser/auth/login_logout.spec.ts
node ace test browser --headed --slow=250      # fenêtre visible, actions ralenties
node ace test browser --devtools
# photo + texte avec le vrai modèle d'image et un vrai Meilisearch (ignoré sinon)
MEILISEARCH_HOST=http://localhost:7700 MEILISEARCH_API_KEY=… IMAGE_EMBEDDING_ENABLED=true IMAGE_EMBEDDING_MODEL_TEST=1 \
  node ace test browser --files=tests/browser/search/image_search_local_model.spec.ts
```

`--files` filtre par **fichier** (plusieurs : séparés par des virgules) ; un
glob `tests/browser/quotes/**` ne sélectionne rien.

Chromium déjà installé ailleurs (version différente de Playwright) :
`BROWSER_EXECUTABLE_PATH=/chemin/vers/chrome`.

En échec, une **trace Playwright** est écrite dans `tmp/browser/traces`
(`pnpm exec playwright show-trace <zip>` : DOM, réseau, captures à chaque
action). La CI (job `test-browser`) la publie en artefact.

### Organisation

| Dossier                    | Contenu                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `tests/browser/dashboard/` | widgets personnalisables des tableaux de bord (back-office et organisation)                                        |
| `tests/browser/auth/`      | inscription, vérification d'e-mail, onboarding, agence, connexion, garde-fous, mot de passe, invitations, passkeys |
| `tests/browser/quotes/`    | catalogue, panier de devis, RFQ, réponse fournisseur (PDF, devis structuré), commandes, messagerie, notifications  |
| `tests/browser/supplier/`  | profil et documents, produits, contacts, consultations, campagnes, abonnement, droits d'accès                      |
| `tests/browser/utils/`     | socle commun (ci-dessous) et helpers de scénario par domaine (`auth.ts`, `quotes.ts`, `supplier.ts`)               |

### Socle (`tests/browser/utils/`)

- **`useBrowserApp(group, options)`** (`browser_setup.ts`) : `useDatabase` (mêmes
  options : `seed`, `perTest`…) + stockage, Ghostscript et TVA factices +
  `mail.fake()`. `{ adPayments: true }` / `{ billing: true }` installent les
  passerelles Stripe factices. Renvoie `app.mails`, `app.storage`,
  `app.adPayments`, `app.billing`.
- **`lastMailLink(app, MailClass, '/email/verify/')`** (`mail_links.ts`) : lien
  signé du dernier mail envoyé, prêt pour `visit()` (vérification, reset,
  invitation, adresse de devis).
- **`button(page, 'Libellé')`**, **`assertToast(page, texte)`**,
  **`fillByLabel(page, { Libellé: valeur })`** (`pages.ts`).
- **`confirmButton(page, 'Supprimer')`** (`pages.ts`) : bouton de la boîte de
  confirmation (`role="alertdialog"`). Ne pas écrire
  `getByRole('button', { name }).last()` : tant que la boîte n'est pas ouverte,
  ce sélecteur retombe sur le bouton de la ligne qui l'ouvre, le clic ne
  confirme rien et le toast attendu n'arrive jamais (échec aléatoire).
- **Hydratation** (`hydration.ts`) : `visit()` attend que Vue ait monté
  l'application. Sans ça, un clic sur la page SSR pas encore hydratée soumet le
  `<form>` nativement. Après un rechargement complet (`page.reload()`,
  `page.goto`), appeler `waitForHydration(page)`.
- **Fin de test** (`in_flight.ts`) : les pages sont fermées et les requêtes
  serveur en cours terminées **avant** le rollback de la transaction (sinon :
  « Transaction query already complete » dans le test suivant).

```ts
import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { TEST_PASSWORD } from '#database/factories/user_factory'

test.group('Connexion', (group) => {
  useBrowserApp(group)

  test('connecte un utilisateur', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login')
    await page.getByLabel('E-mail').fill(owner.email)
    await page.getByLabel('Mot de passe').fill(TEST_PASSWORD)
    await button(page, 'Se connecter').click()
    await page.assertPath('/fr/dashboard')
  })

  test('accès direct authentifié', async ({ visit, browserContext }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner) // pas de passage par le formulaire
    const page = await visit('/fr/dashboard')
    await page.assertPath('/fr/dashboard')
  })
})
```

### Conventions

- **Sélecteurs** : rôles et libellés accessibles d'abord (textes français, URL
  `/fr/...`), `data-testid` (`domaine-element` : `quote-cart-add`,
  `new-product-btn`…) seulement quand le texte est ambigu ou variable.
- **Préparer l'état par les factories** : un test sur l'acceptation d'un devis
  part d'une RFQ déjà envoyée, il ne rejoue pas le panier. Les parcours longs
  ne se jouent en entier qu'une fois.
- **Attendre un état, pas un délai** : jamais de `waitForTimeout`. `click()`
  rend la main avant la réponse Inertia : avant de lire la base ou les mails,
  attendre un effet visible (chemin, libellé qui change, toast).
- **Changer de persona** dans un test : `browserContext.clearCookies()` puis
  `loginAs(autre)`. Fermer d'abord les pages de l'ancien persona encore ouvertes
  (`page.close()`) : une notification temps réel peut les recharger avec les
  cookies du nouveau, et cette requête parasite consomme son message flash.
- **Passkeys** : authentificateur virtuel Chromium via CDP
  (`enableVirtualAuthenticator`, `tests/browser/utils/auth.ts`). L'origine
  WebAuthn (`PASSKEY_ORIGIN`, par défaut celle d'`APP_URL`) doit être celle du
  serveur de test.
- Le moteur de recherche est inerte en test : une recherche texte passe par
  `installFakeEngine()`.

### Pièges connus

- **Une seule connexion PostgreSQL** pour tout le test (transaction globale) :
  les requêtes parallèles du navigateur sont sérialisées. Une requête SQL en
  échec annule la transaction : les suivantes du même test échouent aussi.
- Les routes Transmit (SSE) ne sont pas chargées en test : le flux temps réel
  des notifications n'est pas couvert, la pastille se vérifie après visite.

---

## Frontend — Vitest

### Commandes

```bash
pnpm run test:inertia          # run one-shot
pnpm run test:inertia -- --watch   # mode watch
```

### Configuration (`vitest.config.ts`)

- **Environnement** : `happy-dom`
- **Include** : `tests/inertia/**/*.spec.ts`
- **Alias** : `~/` → `inertia/`, `@generated` → `.adonisjs/client/`
- **`unstubGlobals: true`** : un `vi.stubGlobal(...)` (ex. `confirm`) est restauré entre deux tests

### Exemple test composant

```ts
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MyComponent from '~/components/MyComponent.vue'

describe('MyComponent', () => {
  it('affiche le titre', () => {
    const wrapper = mount(MyComponent, {
      props: { title: 'Bonjour' },
    })
    expect(wrapper.find('h1').text()).toBe('Bonjour')
  })

  it('émet un événement au clic', async () => {
    const wrapper = mount(MyComponent)
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('submit')).toBeTruthy()
  })
})
```

### Tester avec Inertia / props de page

Pour tester une page Inertia, passer les props directement via `mount` — pas besoin de simuler Inertia :

```ts
import { mount } from '@vue/test-utils'
import HomePage from '~/pages/home.vue'

it('affiche les données', () => {
  const wrapper = mount(HomePage, {
    props: { items: [{ id: 1, name: 'Test' }] },
  })
  expect(wrapper.findAll('li')).toHaveLength(1)
})
```

### Mocks Inertia partagés

Une page qui appelle `usePage()`, `useForm()` ou `<Head>` a besoin d'un mock de `@inertiajs/vue3`.
`tests/inertia/support/inertia_mocks.ts` en fournit les briques communes : `inertiaPage(translations)`,
`makeUseForm(spies?)`, `HeadStub`, `LinkStub`. Un `vi.mock` est hoisté au-dessus des imports : on
l'écrit avec une factory **asynchrone** qui importe le module à la demande. `translations`, propre au
spec, n'est lu qu'à l'appel de `usePage`.

```ts
vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(translations),
    router: { post: vi.fn() }, // propre au spec
    useForm: m.makeUseForm({ post }), // `post` : l'espion que le spec veut asserter
    Head: m.HeadStub,
  }
})
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})
```

`router`, `urlFor` (`vi.mock('~/client', …)`) et les mocks de composables (`use_passkey`) restent dans
le spec : ils varient trop pour être mutualisés sans changer ce que le test vérifie.
