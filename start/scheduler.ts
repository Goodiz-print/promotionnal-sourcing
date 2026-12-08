/*
|--------------------------------------------------------------------------
| Scheduler
|--------------------------------------------------------------------------
|
| This file is used to define scheduled jobs. You can schedule jobs to run
| at specific intervals using cron expressions or duration strings.
|
| Example:
|
|   import SendWeeklyReport from '#jobs/send_weekly_report'
|
|   SendWeeklyReport.schedule({ userId: 1 })
|     .cron('0 9 * * MON')
|     .run()
|
*/

import PurgeExpiredInvitationsJob from '#jobs/purge_expired_invitations_job'
import RecoverStorageUploadsJob from '#jobs/recover_storage_uploads_job'
import ExpireRfqsJob from '#jobs/expire_rfqs_job'
import RemindRfqSuppliersJob from '#jobs/remind_rfq_suppliers_job'
import SendNotificationRemindersJob from '#jobs/send_notification_reminders_job'
import PurgeSearchEventsJob from '#jobs/purge_search_events_job'
import PurgeImageSearchSessionsJob from '#jobs/purge_image_search_sessions_job'
import PurgeAiCallsJob from '#jobs/purge_ai_calls_job'
import PurgeActivityEventsJob from '#jobs/purge_activity_events_job'
import CheckPlatformHealthJob from '#jobs/check_platform_health_job'
import RecoverInboundMailsJob from '#jobs/recover_inbound_mails_job'
import PurgeStripeWebhookEventsJob from '#jobs/purge_stripe_webhook_events_job'
import SyncSubscriptionsJob from '#jobs/sync_subscriptions_job'
import RefreshPopularSearchesJob from '#jobs/refresh_popular_searches_job'
import NotifyProductQualityJob from '#jobs/notify_product_quality_job'

/**
 * Purge quotidienne des invitations d'organisation (bascule `pending` échues en
 * `expired`, puis suppression après rétention) — cf.
 * `OrganizationInvitationsService#purgeExpired`. Planifiée de nuit, heure de
 * Paris : aucune contrainte de fraîcheur (l'échéance est déjà vérifiée à
 * l'acceptation), seul le ménage en base est visé.
 */
await PurgeExpiredInvitationsJob.schedule({})
  .id('purge-expired-invitations')
  .cron('15 3 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Reprise horaire du stockage : envois interrompus (`pending_upload` > 24 h) et
 * purges perdues (`pending_delete` > 24 h). Le seuil de 24 h, pas la fréquence,
 * protège les envois en cours.
 */
await RecoverStorageUploadsJob.schedule({})
  .id('recover-storage-uploads')
  .cron('30 * * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Expiration quotidienne des demandes de devis dont l'échéance est dépassée.
 * Une échéance est une date : la demande est échue le lendemain à 00:00 (heure de
 * Paris), le job passe donc juste après minuit pour que le statut soit juste dès
 * le matin — cf. `RfqService#expireDue`.
 */
await ExpireRfqsJob.schedule({}).id('expire-rfqs').cron('10 0 * * *').timezone('Europe/Paris').run()

/**
 * Relance quotidienne des fournisseurs qui n'ont pas ouvert une demande reçue.
 * En matinée, heure de Paris : le mail arrive pendant les heures ouvrées.
 */
await RemindRfqSuppliersJob.schedule({})
  .id('remind-rfq-suppliers')
  .cron('0 9 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Pseudonymisation (90 jours) et purge (24 mois) du journal des recherches, de
 * nuit — cf. `SearchEventStore#purge`.
 */
await PurgeSearchEventsJob.schedule({})
  .id('purge-search-events')
  .cron('50 3 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Purge nocturne des sessions de recherche par image échues (vecteur de la photo
 * et filtres déduits, valables une heure) — cf. `ImageSearchSessionStore#purge`.
 */
await PurgeImageSearchSessionsJob.schedule({})
  .id('purge-image-search-sessions')
  .cron('55 3 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Rétention quotidienne des consultations (#172) : pseudonymisation de
 * l'utilisateur après 90 jours, suppression après 24 mois. De nuit, heure de
 * Paris : aucune contrainte de fraîcheur.
 */
await PurgeActivityEventsJob.schedule({})
  .id('purge-activity-events')
  .cron('45 3 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Purge quotidienne du journal des appels IA au-delà de 90 jours (#177) — cf.
 * `AiCallService#purge`.
 */
await PurgeAiCallsJob.schedule({})
  .id('purge-ai-calls')
  .cron('20 4 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Purge quotidienne des notifications Stripe d'abonnement traitées au-delà de
 * 30 jours — cf. `StripeWebhookEventService#purge`. Stripe ne renvoie plus une
 * notification après 3 jours : la ligne ne sert plus à l'idempotence.
 */
await PurgeStripeWebhookEventsJob.schedule({})
  .id('purge-stripe-webhook-events')
  .cron('35 4 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Surveillance de la plateforme toutes les 5 minutes (#179) : sonde les composants,
 * met à jour leur état et alerte à la dégradation. Le défaut d'`alertAfterFailures`
 * (2 passes) fait donc partir une alerte une dizaine de minutes après le début d'une
 * panne.
 */
await CheckPlatformHealthJob.schedule({}).id('check-platform-health').cron('*/5 * * * *').run()

/**
 * Reprise des mails entrants non aboutis, toutes les 15 minutes (#223) : worker
 * tué en plein traitement, tentatives du job épuisées pendant une panne du
 * prestataire — cf. `InboundMailService#recoverStale`. Sans elle ces mails
 * seraient perdus : le prestataire ne relance pas un webhook qui a répondu 200.
 */
await RecoverInboundMailsJob.schedule({}).id('recover-inbound-mails').cron('*/15 * * * *').run()

/**
 * Rappel par mail des notifications importantes non lues, toutes les 5 minutes
 * (#243) : un type de `NOTIFICATION_EMAIL_FALLBACK` resté non lu au-delà de son
 * délai déclenche un seul mail vers son destinataire. Une passe toutes les
 * 5 minutes fait partir le rappel au plus 5 minutes après l'échéance.
 */
await SendNotificationRemindersJob.schedule({})
  .id('send-notification-reminders')
  .cron('*/5 * * * *')
  .run()

/**
 * Abonnements manuels, toutes les heures (#214) : expiration des abonnements
 * échus (retour en gratuit), activation des abonnements programmés. Les dates
 * sont des jours (heure de Paris) ; la règle « abonné » ignore déjà un
 * abonnement échu, le passage horaire aligne statut et formule courante.
 */
await SyncSubscriptionsJob.schedule({}).id('sync-subscriptions').cron('5 * * * *').run()

/**
 * Recalcul quotidien des recherches populaires (barre de recherche vide) à partir
 * du journal des recherches. De nuit, après la purge du journal : cf.
 * `SearchSuggestionService#refreshPopular`.
 */
await RefreshPopularSearchesJob.schedule({})
  .id('refresh-popular-searches')
  .cron('20 4 * * *')
  .timezone('Europe/Paris')
  .run()

/**
 * Alerte hebdomadaire des produits publiés sans image ou sans nom/description
 * en fr et en (cf. `ProductQualityAlertService#notifyAll`) : le lundi matin,
 * heure de Paris, aux owners/admins des fournisseurs concernés et aux
 * administrateurs plateforme. Une alerte encore non lue n'est pas redoublée.
 */
await NotifyProductQualityJob.schedule({})
  .id('notify-product-quality')
  .cron('10 8 * * 1')
  .timezone('Europe/Paris')
  .run()
