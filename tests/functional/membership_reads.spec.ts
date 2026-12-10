import { test } from '@japa/runner'
import { Bouncer } from '@adonisjs/bouncer'
import * as abilities from '#abilities/main'
import { rememberedMemberships, rememberMemberships } from '#abilities/membership_cache'
import { OrganizationFactory } from '#database/factories/organization_factory'
import Organization from '#models/organization'
import User from '#models/user'
import OrganizationContextService from '#services/organization_context_service'
import app from '@adonisjs/core/services/app'
import { sentRfq } from '#tests/utils/inbound_mail'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { membershipQueries, recordQueries } from '#tests/utils/queries'
import { useDatabase } from '#tests/utils/setup'

/** Demande envoyée et propriétaire de l'agence acheteuse. */
async function scenario() {
  const sent = await sentRfq()
  const buyer = await Organization.findOrFail(sent.rfq.buyerOrganizationId)
  const owner = await createMember(buyer, 'owner')
  return { ...sent, buyer, owner }
}

function bouncerFor(user: User) {
  return new Bouncer(user, abilities)
}

/** Lectures d'adhésion émises pendant `run`. */
async function membershipReadsDuring(run: () => Promise<unknown>): Promise<number> {
  const recorder = recordQueries()
  try {
    await run()
  } finally {
    recorder.stop()
  }
  return membershipQueries(recorder.queries).length
}

test.group('Abilities — une lecture d’adhésion par organisation et par requête (#336)', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('un deuxième appel d’ability n’interroge pas la base', async ({ assert }) => {
    const { buyer, owner } = await scenario()
    const bouncer = bouncerFor(owner)

    const first = await membershipReadsDuring(() => bouncer.allows('canCreateRfq', buyer))
    const second = await membershipReadsDuring(() => bouncer.allows('canCreateRfq', buyer))

    assert.equal(first, 1)
    assert.equal(second, 0)
  })

  test('des abilities différentes sur la même organisation partagent la lecture', async ({
    assert,
  }) => {
    const { buyer, owner } = await scenario()
    const bouncer = bouncerFor(owner)

    const reads = await membershipReadsDuring(async () => {
      assert.isTrue(await bouncer.allows('canCreateRfq', buyer))
      assert.isTrue(await bouncer.allows('canManageRfq', buyer))
      assert.isTrue(await bouncer.allows('canSendRfq', buyer))
    })

    assert.equal(reads, 1)
  })

  test('deux vérifications en parallèle ne font qu’une lecture', async ({ assert }) => {
    const { buyer, owner } = await scenario()
    const bouncer = bouncerFor(owner)

    const reads = await membershipReadsDuring(() =>
      Promise.all([bouncer.allows('canCreateRfq', buyer), bouncer.allows('canManageRfq', buyer)])
    )

    assert.equal(reads, 1)
  })

  test('une lecture par organisation', async ({ assert }) => {
    const { buyer, owner } = await scenario()
    const other = await OrganizationFactory.create()
    await joinOrganization(owner, other, 'member', { asCurrent: false })
    const bouncer = bouncerFor(owner)

    const reads = await membershipReadsDuring(async () => {
      await bouncer.allows('canCreateRfq', buyer)
      await bouncer.allows('canManageOrganization', other)
      await bouncer.allows('canInviteMembers', other)
    })

    assert.equal(reads, 2)
  })

  test('un non-membre est refusé, et le refus est mémorisé', async ({ assert }) => {
    const { owner } = await scenario()
    const foreign = await OrganizationFactory.create()
    const bouncer = bouncerFor(owner)

    const first = await membershipReadsDuring(async () => {
      assert.isFalse(await bouncer.allows('canManageOrganization', foreign))
    })
    const second = await membershipReadsDuring(async () => {
      assert.isFalse(await bouncer.allows('canInviteMembers', foreign))
    })

    assert.equal(first, 1)
    assert.equal(second, 0)
  })

  test('le cache est propre à l’instance d’utilisateur (une requête)', async ({ assert }) => {
    const { buyer, owner } = await scenario()
    await bouncerFor(owner).allows('canCreateRfq', buyer)

    // La requête suivante recharge l'utilisateur authentifié : nouvelle instance.
    const reloaded = await User.findOrFail(owner.id)
    const reads = await membershipReadsDuring(() =>
      bouncerFor(reloaded).allows('canCreateRfq', buyer)
    )

    assert.equal(reads, 1)
  })
})

test.group('Abilities — adhésions retenues (#336)', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('rememberMemberships amorce le cache des abilities', async ({ assert }) => {
    const { buyer, owner } = await scenario()
    const context = await app.container.make(OrganizationContextService)
    const memberships = await context.membershipsFor(owner)

    rememberMemberships(owner, memberships)
    const reads = await membershipReadsDuring(() => bouncerFor(owner).allows('canCreateRfq', buyer))

    assert.equal(reads, 0)
    assert.strictEqual(rememberedMemberships(owner), memberships)
  })

  test('une organisation absente de la liste retenue reste lue à la demande', async ({
    assert,
  }) => {
    const { owner } = await scenario()
    const archived = await OrganizationFactory.apply('archived').create()
    await joinOrganization(owner, archived, 'owner', { asCurrent: false })
    const context = await app.container.make(OrganizationContextService)

    rememberMemberships(owner, await context.membershipsFor(owner))
    const reads = await membershipReadsDuring(() =>
      bouncerFor(owner).allows('canManageOrganization', archived)
    )

    assert.equal(reads, 1)
  })

  test('rien de retenu pour un utilisateur neuf', async ({ assert }) => {
    const { owner } = await scenario()

    assert.isUndefined(rememberedMemberships(owner))
  })
})

test.group('Pages — une seule lecture d’adhésion par requête (#336)', (group) => {
  useDatabase(group, { seed: 'roles' })

  const pages: Array<{ name: string; url: (rfqId: number) => string }> = [
    { name: 'catalogue', url: () => '/fr/products' },
    { name: 'tableau de bord', url: () => '/fr/dashboard' },
    { name: 'liste des demandes', url: () => '/fr/rfqs' },
    { name: 'détail d’une demande', url: (id) => `/fr/rfqs/${id}` },
  ]

  test('{name}')
    .with(pages)
    .run(async ({ client, assert }, page) => {
      const { rfq, owner } = await scenario()

      const recorder = recordQueries()
      const response = await client
        .get(page.url(rfq.id))
        .withInertia()
        .loginAs(owner)
        .finally(() => recorder.stop())

      response.assertStatus(200)
      assert.lengthOf(membershipQueries(recorder.queries), 1)
    })
})
