import { test } from '@japa/runner'
import { readdir } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import queueConfig from '#config/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUE_NAMES, type QueueName } from '#shared/types/queue'

/**
 * Chaque job déclare sa file (#333). Ce tableau est la référence : un job ajouté
 * dans `app/jobs/` sans y figurer fait échouer le test, pour forcer le choix.
 */
const EXPECTED: Record<string, QueueName> = {
  // Ce qu'un utilisateur attend : jamais derrière un import.
  send_mail_job: 'critical',
  process_inbound_mail_job: 'critical',
  send_announcement_job: 'critical',
  send_notification_reminders_job: 'critical',
  // La surveillance tourne sur la file la plus surveillée, pas sur celle qu'elle juge.
  check_platform_health_job: 'critical',
  // Indexation unitaire, crons, purges, événements.
  index_product_job: 'default',
  delete_storage_object_job: 'default',
  recover_storage_uploads_job: 'default',
  refresh_search_settings_job: 'default',
  recover_inbound_mails_job: 'default',
  sync_subscriptions_job: 'default',
  notify_product_quality_job: 'default',
  expire_rfqs_job: 'default',
  remind_rfq_suppliers_job: 'default',
  purge_activity_events_job: 'default',
  purge_ai_calls_job: 'default',
  purge_expired_invitations_job: 'default',
  purge_image_search_sessions_job: 'default',
  purge_search_events_job: 'default',
  purge_stripe_webhook_events_job: 'default',
  record_activity_event_job: 'default',
  record_search_event_job: 'default',
  refresh_popular_searches_job: 'default',
  // Traitements de masse : worker dédié, scalable pendant les imports.
  generate_image_variants_job: 'bulk',
  embed_product_images_job: 'bulk',
  translate_entity_job: 'bulk',
  translation_backfill_job: 'bulk',
  run_import_job: 'bulk',
  search_run_job: 'bulk',
  index_supplier_products_job: 'bulk',
  index_organization_products_job: 'bulk',
}

/** Jobs sans limite de durée, par choix documenté dans leur `static options`. */
const UNBOUNDED = new Set(['run_import_job', 'translation_backfill_job', 'search_run_job'])

interface JobClass {
  options: JobOptions
}

async function loadJobs(): Promise<Map<string, JobClass>> {
  const entries = await readdir(app.makePath('app/jobs'))
  const files = entries.filter((file) => file.endsWith('.ts'))
  const jobs = await Promise.all(
    files.map(async (file) => {
      const module = (await import(app.makeURL(`app/jobs/${file}`).href)) as { default: JobClass }
      return [file.replace(/\.ts$/, ''), module.default] as const
    })
  )
  return new Map(jobs)
}

test.group('Files des jobs (#333)', () => {
  test('chaque job de app/jobs est classé dans critical, default ou bulk', async ({ assert }) => {
    const jobs = await loadJobs()

    assert.sameMembers([...jobs.keys()], Object.keys(EXPECTED))
    const actual = Object.fromEntries([...jobs].map(([name, job]) => [name, job.options.queue]))
    assert.deepEqual(actual, EXPECTED)
  })

  test('toutes les files déclarées existent', async ({ assert }) => {
    const jobs = await loadJobs()
    const queues = new Set([...jobs.values()].map((job) => job.options.queue))

    assert.isTrue([...queues].every((queue) => QUEUE_NAMES.includes(queue as QueueName)))
  })

  test('les imports et rattrapages désactivent explicitement le timeout', async ({ assert }) => {
    const jobs = await loadJobs()

    const unbounded = [...jobs].filter(([, job]) => job.options.timeout === 0).map(([n]) => n)
    assert.sameMembers(unbounded, [...UNBOUNDED])
  })

  test('un job en timeout échoue sans être rejoué en parallèle du handler', ({ assert }) => {
    // @boringnode/queue n'interrompt pas le handler : un nouvel essai tournerait
    // à côté de lui (mail envoyé deux fois, appel LLM facturé deux fois).
    assert.isTrue(queueConfig.defaultJobOptions?.failOnTimeout)
  })

  test('les jobs à appel externe déclarent un timeout', async ({ assert }) => {
    const jobs = await loadJobs()
    const external = [
      'send_mail_job',
      'process_inbound_mail_job',
      'index_product_job',
      'delete_storage_object_job',
      'generate_image_variants_job',
      'embed_product_images_job',
      'translate_entity_job',
      'index_supplier_products_job',
      'index_organization_products_job',
      'refresh_search_settings_job',
      'check_platform_health_job',
    ]

    const missing = external.filter((name) => !jobs.get(name)?.options.timeout)
    assert.deepEqual(missing, [])
  })
})
