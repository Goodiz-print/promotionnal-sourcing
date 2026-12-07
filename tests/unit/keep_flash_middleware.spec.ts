import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import KeepFlashMiddleware from '#middleware/keep_flash_middleware'

/** Session minimale : ce que le middleware lit et appelle, avec ses compteurs. */
function fakeContext(url: string, values: Record<string, unknown> = {}, flash = {}) {
  const calls = { commit: 0, reflash: 0 }
  const session = {
    flashKey: '__flash__',
    flashMessages: { all: () => flash },
    put: (key: string, value: unknown) => void (values[key] = value),
    all: () => values,
    responseFlashMessages: { isEmpty: true },
    reflash: () => void calls.reflash++,
    commit: async () => void calls.commit++,
  }
  const ctx = { request: { url: () => url }, session } as unknown as HttpContext
  return { ctx, session, calls, values }
}

test.group('KeepFlashMiddleware', () => {
  test('requête de fond sans changement : la session n’est pas réécrite', async ({ assert }) => {
    const { ctx, session, calls } = fakeContext('/__transmit/subscribe', { auth: 3 })

    await new KeepFlashMiddleware().handle(ctx, async () => {})
    await session.commit()

    assert.deepEqual(calls, { commit: 0, reflash: 0 })
  })

  test('requête de fond : le message flash lu est remis dans la session, non réécrite', async ({
    assert,
  }) => {
    const flash = { success: 'Campagne lancée' }
    const { ctx, session, calls, values } = fakeContext('/__transmit/subscribe', { auth: 3 }, flash)

    await new KeepFlashMiddleware().handle(ctx, async () => {})
    await session.commit()

    assert.deepEqual(values, { auth: 3, __flash__: flash })
    assert.deepEqual(calls, { commit: 0, reflash: 0 })
  })

  test('requête de fond : le message flash est remis avant la suite du traitement', async ({
    assert,
  }) => {
    // Magasin en mémoire : une redirection lue pendant que la requête de fond
    // est en cours (flux `/__transmit/events`) doit encore y trouver le message.
    const flash = { success: 'Profil mis à jour' }
    const { ctx, values } = fakeContext('/__transmit/events', { auth: 3 }, flash)
    let duringRequest: unknown

    await new KeepFlashMiddleware().handle(ctx, async () => {
      duringRequest = structuredClone(values)
    })

    assert.deepEqual(duringRequest, { auth: 3, __flash__: flash })
  })

  test('requête de fond qui change la session : enregistrée avec le message remis', async ({
    assert,
  }) => {
    const flash = { success: 'Campagne lancée' }
    const { ctx, session, calls, values } = fakeContext('/__transmit/subscribe', { auth: 3 }, flash)

    await new KeepFlashMiddleware().handle(ctx, async () => {
      values.csrf = 'secret'
    })
    await session.commit()

    assert.deepEqual(values, { auth: 3, __flash__: flash, csrf: 'secret' })
    assert.deepEqual(calls, { commit: 1, reflash: 0 })
  })

  test('message flash posé par une action concurrente : ni réécriture, ni effacement', async ({
    assert,
  }) => {
    // Magasin en mémoire : le `POST` d'une action pose son message dans l'objet
    // de session partagé pendant que l'abonnement au temps réel est en cours.
    const { ctx, session, calls, values } = fakeContext('/__transmit/subscribe', { auth: 3 })

    await new KeepFlashMiddleware().handle(ctx, async () => {
      values.__flash__ = { success: 'Document ajouté.' }
    })
    await session.commit()

    assert.deepEqual(values, { auth: 3, __flash__: { success: 'Document ajouté.' } })
    assert.deepEqual(calls, { commit: 0, reflash: 0 })
  })

  test('requête de fond qui pose un message flash : enregistrée', async ({ assert }) => {
    const { ctx, session, calls } = fakeContext('/__transmit/subscribe')

    await new KeepFlashMiddleware().handle(ctx, async () => {
      session.responseFlashMessages.isEmpty = false
    })
    await session.commit()

    assert.deepEqual(calls, { commit: 1, reflash: 1 })
  })

  test('page ordinaire : la session suit son cours, messages flash consommés', async ({
    assert,
  }) => {
    const { ctx, session, calls } = fakeContext('/fr/products', { auth: 3 })

    await new KeepFlashMiddleware().handle(ctx, async () => {})
    await session.commit()

    assert.deepEqual(calls, { commit: 1, reflash: 0 })
  })
})
