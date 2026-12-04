import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import { useDatabase } from '#tests/utils/setup'

/**
 * Les requêtes de fond du temps réel (`/__transmit/*`) partent du layout de
 * chaque page connectée. Arrivées entre une action et sa redirection, elles ne
 * doivent pas emporter le message flash destiné à la page suivante.
 */
test.group('Messages flash — requêtes de fond du temps réel', (group) => {
  useDatabase(group)

  test('un abonnement au temps réel laisse le message flash à la page suivante', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/__transmit/subscribe')
      .json({ uid: 'browser-1', channel: 'inexistant' })
      .loginAs(user)
      .withCsrfToken()
      .withFlashMessages({ success: 'Campagne lancée' })

    // La session n'est pas réécrite : aucun cookie de session dans la réponse,
    // le message reste où il était pour la page suivante.
    assert.isUndefined(response.cookie('ps_session'))
  })

  test('une page ordinaire consomme toujours le message flash', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .get('/fr/login')
      .loginAs(user)
      .withFlashMessages({ success: 'Campagne lancée' })

    assert.exists(response.cookie('ps_session'))
    assert.notProperty(response.flashMessages(), 'success')
  })
})
