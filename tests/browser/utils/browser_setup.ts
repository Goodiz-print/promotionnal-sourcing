import mail from '@adonisjs/mail/services/main'
import type { Group } from '@japa/runner/core'
import { settleBrowser, trackInFlightRequests } from '#tests/browser/utils/in_flight'
import { useDatabase, type UseDatabaseOptions } from '#tests/utils/setup'
import { useFakeStorage, type FakeStorageDriver } from '#tests/utils/storage'
import { useFakeGhostscript } from '#tests/utils/pdf'
import { installFakeVat } from '#tests/utils/fake_vat_verifier'
import { installFakeAdPaymentGateway } from '#tests/utils/fake_ad_payment_gateway'
import { installFakeSubscriptionBillingGateway } from '#tests/utils/fake_subscription_billing_gateway'
import type FakeAdPaymentGateway from '#tests/utils/fake_ad_payment_gateway'
import type FakeSubscriptionBillingGateway from '#tests/utils/fake_subscription_billing_gateway'

type FakeMailer = ReturnType<typeof mail.fake>

export interface BrowserAppOptions extends UseDatabaseOptions {
  /** Passerelle Stripe des campagnes sponsorisées (recharge du portefeuille). */
  adPayments?: boolean
  /** Passerelle Stripe des abonnements fournisseur (checkout, portail). */
  billing?: boolean
}

export interface BrowserApp {
  /** Mailer factice du test courant : y lire les liens signés envoyés. */
  readonly mails: FakeMailer['mails']
  readonly storage: FakeStorageDriver
  readonly adPayments: FakeAdPaymentGateway
  readonly billing: FakeSubscriptionBillingGateway
}

interface TestFakes {
  mailer?: FakeMailer
  adPayments?: FakeAdPaymentGateway
  billing?: FakeSubscriptionBillingGateway
}

/** Installe les faux d'un test ; renvoie le cleanup qui les retire tous. */
function installFakes(fakes: TestFakes, options: BrowserAppOptions): () => void {
  fakes.mailer = mail.fake()
  const vat = installFakeVat('valid')
  const ads = options.adPayments ? installFakeAdPaymentGateway() : undefined
  const subscriptions = options.billing ? installFakeSubscriptionBillingGateway() : undefined
  fakes.adPayments = ads?.gateway
  fakes.billing = subscriptions?.gateway
  return () => {
    mail.restore()
    vat.restore()
    ads?.restore()
    subscriptions?.restore()
  }
}

/**
 * Socle commun des specs navigateur : base (transaction par test), stockage,
 * Ghostscript et TVA factices, mails interceptés — et, sur demande, les
 * passerelles Stripe factices.
 *
 * Le serveur HTTP tourne dans le process Japa : la transaction globale, les
 * `container.swap` et `mail.fake()` s'appliquent donc aussi aux requêtes du
 * navigateur.
 */
export function useBrowserApp(group: Group, options: BrowserAppOptions = {}): BrowserApp {
  const { adPayments, billing, ...database } = options
  useDatabase(group, database)
  const storage = useFakeStorage(group)
  useFakeGhostscript(group)

  const fakes: TestFakes = {}
  group.each.setup(() => installFakes(fakes, { adPayments, billing }))

  // Enregistré après `useDatabase` : les cleanups s'exécutent en ordre inverse,
  // celui-ci passe donc avant le rollback de la transaction du test.
  group.each.setup((test) => {
    trackInFlightRequests()
    return () => settleBrowser(test.context?.browserContext)
  })

  return {
    get mails() {
      return fakes.mailer!.mails
    },
    get storage() {
      return storage.driver
    },
    get adPayments() {
      return fakes.adPayments!
    },
    get billing() {
      return fakes.billing!
    },
  }
}
