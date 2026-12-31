import { test } from '@japa/runner'
import {
  DEV_DEMO_PASSWORD,
  demoAttributesInput,
  demoScalarInput,
  resolveDemoPassword,
} from '#shared/helpers/seed'
import {
  STAGING_SUPPLIER_ACCOUNTS,
  firstNameFromEmail,
  parseAdminEmails,
  stagingAgencyAccounts,
} from '#shared/helpers/staging_accounts'

test.group('Seed — mot de passe des comptes de démo', () => {
  test('hors production : la valeur configurée, sinon « password »', ({ assert }) => {
    assert.equal(resolveDemoPassword('  secret  ', false), 'secret')
    assert.equal(resolveDemoPassword(undefined, false), DEV_DEMO_PASSWORD)
    assert.equal(resolveDemoPassword('   ', false), DEV_DEMO_PASSWORD)
  })

  test('en production : seulement une valeur configurée de 12 caractères ou plus', ({ assert }) => {
    assert.equal(resolveDemoPassword('staging-Secret-42', true), 'staging-Secret-42')
    assert.isNull(resolveDemoPassword(undefined, true))
    assert.isNull(resolveDemoPassword('', true))
    assert.isNull(resolveDemoPassword('short-pass1', true))
  })
})

test.group('Seed — comptes de test du staging', () => {
  test('admins : liste normalisée, dédoublonnée, sans valeur invalide', ({ assert }) => {
    const emails = parseAdminEmails(
      ' Alice@Example.com, bob@example.com,,pas-un-email, alice@example.com '
    )

    assert.deepEqual(emails, ['alice@example.com', 'bob@example.com'])
    assert.deepEqual(parseAdminEmails(undefined), [])
    assert.deepEqual(parseAdminEmails(''), [])
  })

  test("prénom d'un admin déduit de son e-mail", ({ assert }) => {
    assert.equal(firstNameFromEmail('jean.dupont@example.com'), 'Jean')
    assert.equal(firstNameFromEmail('marie@example.com'), 'Marie')
  })

  test('un compte fournisseur fictif par catalogue importé', ({ assert }) => {
    assert.deepEqual(
      STAGING_SUPPLIER_ACCOUNTS.map((account) => account.supplierSlug),
      ['pf-concept', 'passot-innovation', 'inspirion', 'makito', 'midocean']
    )
    assert.deepInclude(STAGING_SUPPLIER_ACCOUNTS[3], {
      email: 'fournisseur-makito@promotionnal-sourcing.test',
      orgSlug: 'makito-org',
      orgName: 'Makito',
    })
  })

  test('agences fictives numérotées, chacune dans son organisation', ({ assert }) => {
    const agencies = stagingAgencyAccounts(2)

    assert.lengthOf(stagingAgencyAccounts(), 5)
    assert.deepEqual(agencies, [
      {
        email: 'agence-1@promotionnal-sourcing.test',
        firstName: 'Agence 1',
        orgSlug: 'agence-test-1',
        orgName: 'Agence test 1',
      },
      {
        email: 'agence-2@promotionnal-sourcing.test',
        firstName: 'Agence 2',
        orgSlug: 'agence-test-2',
        orgName: 'Agence test 2',
      },
    ])
  })
})

test.group('Seed — caractéristiques typées des fiches de démo', () => {
  const catalog = {
    attributes: [
      { id: 1, slug: 'color' },
      { id: 2, slug: 'bottle-capacity' },
      { id: 3, slug: 'insulated' },
      { id: 4, slug: 'bottle-cap' },
    ],
    values: [
      { id: 10, slug: 'grey', attributeId: 1 },
      { id: 40, slug: 'screw', attributeId: 4 },
      // Même slug sous un autre attribut : jamais confondu.
      { id: 41, slug: 'grey', attributeId: 4 },
    ],
  }

  test('une valeur scalaire va dans le champ de son type', ({ assert }) => {
    assert.deepEqual(demoScalarInput(2, 500), { attributeId: 2, valueNumber: 500 })
    assert.deepEqual(demoScalarInput(3, false), { attributeId: 3, valueBoolean: false })
    assert.deepEqual(demoScalarInput(5, 'Inox'), { attributeId: 5, valueString: 'Inox' })
  })

  test('listes et scalaires résolus par slug', ({ assert }) => {
    const input = demoAttributesInput(
      {
        facets: { 'color': 'grey', 'bottle-cap': 'screw' },
        scalars: { 'bottle-capacity': 500, 'insulated': true },
      },
      catalog
    )

    assert.deepEqual(input, {
      valueIds: [10, 40],
      scalars: [
        { attributeId: 2, valueNumber: 500 },
        { attributeId: 3, valueBoolean: true },
      ],
    })
  })

  test('attribut ou valeur inconnus du référentiel : ignorés', ({ assert }) => {
    const input = demoAttributesInput(
      { facets: { color: 'purple', unknown: 'grey' }, scalars: { 'cap-weight': 280 } },
      catalog
    )

    assert.deepEqual(input, { valueIds: [], scalars: [] })
  })
})
