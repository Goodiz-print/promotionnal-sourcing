import { test } from '@japa/runner'
import { extractLinks, relativePath } from '#tests/browser/utils/mail_links'

test.group('Liens de mails (e2e)', () => {
  test('extractLinks renvoie chaque href, entités décodées', ({ assert }) => {
    const html =
      '<a href="https://app.test/fr/email/verify/1?signature=a&amp;v=2">x</a><a href="/fr">y</a>'
    assert.deepEqual(extractLinks(html), [
      'https://app.test/fr/email/verify/1?signature=a&v=2',
      '/fr',
    ])
  })

  test('extractLinks renvoie une liste vide sans lien', ({ assert }) => {
    assert.deepEqual(extractLinks('<p>Bonjour</p>'), [])
  })

  test('relativePath garde le chemin et la query string', ({ assert }) => {
    assert.equal(
      relativePath('https://app.test/fr/password/reset/3?signature=x'),
      '/fr/password/reset/3?signature=x'
    )
    assert.equal(relativePath('/fr/dashboard'), '/fr/dashboard')
  })
})
