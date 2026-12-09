import { test } from '@japa/runner'
import { Logger } from '@adonisjs/core/logger'
import requestTimingConfig from '#config/request_timing'
import type { RequestLogLevel, RequestTimingLog } from '#shared/types/request_timing'

interface CapturedLog {
  level: RequestLogLevel
  entry: RequestTimingLog
}

/**
 * Durée des requêtes HTTP (#345). Le middleware logue avec `ctx.logger`, un
 * logger enfant créé pour chaque requête : on relève donc les appels sur le
 * prototype de `Logger` (partagé par tous les enfants), en ne gardant que les
 * logs « http request ». Les réglages sont restaurés après chaque test.
 */
test.group('Durée des requêtes HTTP — middleware', (group) => {
  const logs: CapturedLog[] = []
  const original = { ...requestTimingConfig }
  const { info, warn } = Logger.prototype

  function capture(level: RequestLogLevel, method: typeof info): typeof info {
    return function (this: Logger, ...args: unknown[]) {
      if (args[1] === 'http request') logs.push({ level, entry: args[0] as RequestTimingLog })
      return (method as (...values: unknown[]) => void).apply(this, args)
    } as typeof info
  }

  group.each.setup(() => {
    logs.length = 0
    Logger.prototype.info = capture('info', info)
    Logger.prototype.warn = capture('warn', warn)

    return () => {
      Logger.prototype.info = info
      Logger.prototype.warn = warn
      Object.assign(requestTimingConfig, original)
    }
  })

  test('une requête routée sous le seuil est loguée en info avec sa route et sa durée', async ({
    client,
    assert,
  }) => {
    requestTimingConfig.slowRequestMs = 60_000

    const response = await client.get('/health')

    response.assertStatus(200)
    const healthLogs = logs.filter((log) => log.entry.route === 'health.show')
    assert.lengthOf(healthLogs, 1)
    assert.equal(healthLogs[0].level, 'info')
    assert.include(healthLogs[0].entry, { method: 'GET', route: 'health.show', status: 200 })
    assert.isAtLeast(healthLogs[0].entry.durationMs, 0)
    assert.notExists(logs.find((log) => log.level === 'warn'))
  })

  test('au-delà du seuil, la requête est loguée en warn', async ({ client, assert }) => {
    requestTimingConfig.slowRequestMs = 0

    await client.get('/health')

    const healthLogs = logs.filter((log) => log.entry.route === 'health.show')
    assert.lengthOf(healthLogs, 1)
    assert.equal(healthLogs[0].level, 'warn')
  })

  test('le statut final est logué, même pour une erreur levée plus bas', async ({
    client,
    assert,
  }) => {
    requestTimingConfig.slowRequestMs = 0

    const response = await client.get('/route-qui-n-existe-pas')

    response.assertStatus(404)
    const notFound = logs.find((log) => log.entry.status === 404)
    assert.equal(notFound?.level, 'warn')
    assert.include(notFound?.entry, { method: 'GET', route: null, status: 404 })
  })

  test('un fichier statique rapide n’est pas logué', async ({ client, assert }) => {
    requestTimingConfig.slowRequestMs = 60_000

    const response = await client.get('/logo.png')

    response.assertStatus(200)
    assert.lengthOf(logs, 0)
  })

  test('l’en-tête Server-Timing est absent par défaut, posé quand il est activé', async ({
    client,
    assert,
  }) => {
    requestTimingConfig.serverTiming = false
    const without = await client.get('/health')
    requestTimingConfig.serverTiming = true
    const withHeader = await client.get('/health')

    assert.notExists(without.header('server-timing'))
    assert.match(
      withHeader.header('server-timing') ?? '',
      /^app;desc="Application";dur=\d+(\.\d)?$/
    )
  })
})
