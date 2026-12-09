# Queue : files `critical` / `default` / `bulk` et un worker par profil

> Date : 2026-12-09

Issue #333. Les 31 jobs étaient tous sur la file `default`, traitée dans l'ordre d'arrivée : un import catalogue (des dizaines de milliers de miniatures, traductions et indexations) pouvait retarder de plusieurs heures un mail de réinitialisation de mot de passe.

## Files

- Trois files, déclarées dans `shared/types/queue.ts` (`QUEUES`). Chaque job déclare la sienne :
  - `critical` : `SendMailJob`, `ProcessInboundMailJob`, `SendAnnouncementJob`, `SendNotificationRemindersJob`, `CheckPlatformHealthJob` (la surveillance ne dépend pas de la file qu'elle juge) ;
  - `default` : indexation unitaire (`IndexProductJob`), crons, purges, événements d'activité et de recherche ;
  - `bulk` : `GenerateImageVariantsJob`, `EmbedProductImagesJob`, `TranslateEntityJob`, `TranslationBackfillJob`, `RunImportJob`, `SearchRunJob`, `IndexSupplierProductsJob`, `IndexOrganizationProductsJob`.
- Un worker qui sert plusieurs files vide `critical` avant `default`, puis `bulk`.
- Les envois de masse partent en priorité basse (`QUEUE_PRIORITIES.background`) : annonces, rappels de notifications, mails d'abonnement, rejeu groupé de la dead-letter (écran admin, `mail:retry --all-failed`). Ils ne passent pas devant un mail transactionnel de la file `critical` ; un rejeu unitaire garde la priorité normale.
- `tests/unit/job_queues.spec.ts` vérifie le classement de chaque fichier de `app/jobs/` : un nouveau job doit y être ajouté.

## Workers

- `queue:serve` lit ses files dans `QUEUE_NAMES` (par priorité, ex. `critical,default` ou `bulk` ; absente : les trois) et sa concurrence dans `QUEUE_CONCURRENCY` (défaut 5). Les deux variables sont validées dans `start/env.ts` : un nom de file inconnu ou une concurrence invalide empêche le démarrage. `--queue` et `--concurrency` restent prioritaires.
- Clever Cloud : nouvelle application `<préfixe>-worker-bulk` (même image). `clever_provision.sh` la crée et pose `QUEUE_NAMES=critical,default` / concurrence 10 sur `<préfixe>-worker`, `QUEUE_NAMES=bulk` / concurrence 3 sur le worker bulk, avec autoscaling (1 instance en staging, 1 à 2 en production, taille S). `deploy.yml` déploie le worker bulk quand la variable GitHub `CLEVER_APP_WORKER_BULK` est renseignée. Procédure de bascule : `docs/deploiement-clever-setup.md`.
- `docker-compose.yml` : services `worker` et `worker-bulk`, lancés par `queue:serve`. `pnpm dev:all` lance `queue:work --queue=critical,default,bulk` (sans `--queue`, `queue:work` ne lit que `default`).

## Timeouts

- Chaque job qui appelle un service externe a un `timeout` (1 min pour l'indexation unitaire et Cellar, 5 min pour la traduction, les miniatures et les embeddings, 10 min pour les mails…). `RunImportJob`, `TranslationBackfillJob` et `SearchRunJob` le désactivent explicitement (`0`). Défaut du worker : 15 min.
- Un job en timeout échoue **sans être rejoué** (`defaultJobOptions.failOnTimeout: true`) et son `failed()` s'exécute (dead-letter d'un mail, alerte). `@boringnode/queue` n'interrompt pas le handler : un nouvel essai tournerait en parallèle (mail envoyé deux fois, appel LLM facturé deux fois).

## Supervision par file

- `HealthService.queueReport` juge chaque file avec ses seuils (`QUEUE_HEALTH_THRESHOLDS`) : retard toléré de 5 min sur `critical`, 15 min sur `default`, 6 h sur `bulk` ; job actif figé au-delà de 30 min sur toutes les files (le driver renouvelle `acquired_at` tant que le worker vit, même pendant un long import). Le rapport garde ses totaux et ajoute `queues` (détail par file).
- `node ace queue:health` ne juge que les files de son worker (`QUEUE_NAMES`) : le worker bulk n'est pas déclaré malade pour un retard des mails, et inversement.
- Écran admin de la file d'attente : la carte « Santé de la queue » détaille chaque file (état, retards, bloqués, retard toléré), et la liste juge « En retard » / « Bloqué » (et le filtre « bloqués ») avec les seuils de la file du job. Test navigateur : `tests/browser/admin/queue_health.spec.ts`.
- Surveillance plateforme (`CheckPlatformHealthJob`, composant `queue`) : retard sur `critical` ou `default` = `down`, retard sur `bulk` seul ou jobs figés = `degraded` ; le détail nomme les files (ex. `critical: 3 overdue`).

## Hors périmètre (suite de #333)

- Limiteur de débit LLM partagé entre workers et remise en file sur 429 : en attendant, le plafond d'instances du worker bulk reste bas.
- Dédoublonnage des `IndexProductJob` pendant un import, après mesure en staging.
- Test de charge en staging (import de plusieurs milliers de produits pendant l'envoi d'un mail transactionnel).
