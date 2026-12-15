# Système de queue — @adonisjs/queue

## Vue d'ensemble

Le système de queue permet d'exécuter des tâches lourdes en arrière-plan (envoi d'emails, traitement IA, compression de fichiers, etc.) sans bloquer la réponse HTTP.

- **Package** : `@adonisjs/queue` (officiel AdonisJS, expérimental)
- **Driver** : `database` — utilise PostgreSQL via Lucid (pas de Redis requis)
- **Tables** : `queue_jobs`, `queue_schedules`

## Configuration

Fichier : `config/queue.ts`

```typescript
import env from '#start/env'
import { defineConfig, drivers } from '@adonisjs/queue'

export default defineConfig({
  default: env.get('QUEUE_DRIVER', 'database'),

  adapters: {
    database: drivers.database({ connectionName: 'pg' }),
    sync: drivers.sync(), // pour les tests
  },

  worker: {
    concurrency: env.get('QUEUE_CONCURRENCY'), // 5 par défaut
    idleDelay: '2s',
    timeout: '15m', // filet de sécurité des jobs sans timeout propre
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})
```

Variable d'environnement : `QUEUE_DRIVER=database` (valeurs possibles : `redis`, `database`, `sync`)

## Files (#333)

Trois files, déclarées dans `shared/types/queue.ts` (`QUEUES`). Chaque job déclare la sienne dans `static options` ; `tests/unit/job_queues.spec.ts` vérifie le classement de **tous** les fichiers de `app/jobs/` (un job ajouté sans y figurer fait échouer le test).

| File       | Rôle                                                           | Jobs                                                                                                                                                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `critical` | Ce qu'un utilisateur attend : jamais derrière un import        | `SendMailJob`, `ProcessInboundMailJob`, `SendAnnouncementJob`, `SendNotificationRemindersJob`, `CheckPlatformHealthJob` (la surveillance ne dépend pas de la file `default` qu'elle juge)                                                                                                                              |
| `default`  | Indexation unitaire, crons, purges, événements                 | `IndexProductJob`, `DeleteStorageObjectJob`, `RecoverStorageUploadsJob`, `RefreshSearchSettingsJob`, `RecoverInboundMailsJob`, `SyncSubscriptionsJob`, `NotifyProductQualityJob`, `ExpireRfqsJob`, `RemindRfqSuppliersJob`, `Purge*Job`, `RecordActivityEventJob`, `RecordSearchEventJob`, `RefreshPopularSearchesJob` |
| `bulk`     | Traitements de masse, worker dédié, scalable pendant un import | `GenerateImageVariantsJob`, `EmbedProductImagesJob`, `TranslateEntityJob`, `TranslationBackfillJob`, `RunImportJob`, `SearchRunJob`, `IndexSupplierProductsJob`, `IndexOrganizationProductsJob`                                                                                                                        |

- **Ordre de priorité** : un worker qui sert plusieurs files les lit dans l'ordre donné (`critical,default,bulk`) : il vide `critical` avant de prendre un job de `default`.
- **Priorité dans une file** : les envois de masse partent en `priority(8)` (`QUEUE_PRIORITIES.background`), derrière les mails transactionnels (priorité 5, `QUEUE_PRIORITIES.normal`) de la même file `critical` : annonces, rappels de notifications, mails d'abonnement, rejeu groupé de la dead-letter (écran admin et `mail:retry --all-failed`). Un rejeu unitaire garde la priorité normale.
- **Nouveau job** : choisir sa file (`queue: QUEUES.bulk`…), l'ajouter au tableau de `tests/unit/job_queues.spec.ts`, et déclarer un `timeout` s'il appelle un service externe.

### Timeouts

Chaque job qui appelle un service externe déclare un `timeout` (ex. 1 min pour `IndexProductJob`, 5 min pour `TranslateEntityJob`, 10 min pour `SendMailJob`). `RunImportJob`, `TranslationBackfillJob` et `SearchRunJob` le désactivent explicitement (`timeout: 0`, durée non bornée, relancés à la main). Les autres prennent `worker.timeout` (15 min).

Un job en timeout **échoue sans être rejoué** (`defaultJobOptions.failOnTimeout: true` dans `config/queue.ts`) et son `failed()` s'exécute : un mail passe en dead-letter (rejouable par `mail:retry` ou l'écran admin), un mail entrant est repris par `RecoverInboundMailsJob`. Raison : `@boringnode/queue` n'interrompt pas le handler, qui continue de tourner et garde sa place d'exécution jusqu'à son retour ; un nouvel essai s'exécuterait en parallèle (mail envoyé deux fois, appel LLM facturé deux fois). Si le handler finit par aboutir, il écrit son résultat (un mail parti repasse `sent`). Un appel externe doit garder son propre délai (client HTTP, SDK), ou écouter `this.signal`.

## Créer un job

```bash
node ace make:job nom_du_job
```

Exemple (`app/jobs/send_email.ts`) :

```typescript
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'

interface Payload {
  userId: number
  templateKey: string
}

export default class SendEmail extends Job<Payload> {
  static options: JobOptions = {
    queue: QUEUES.critical, // choisir sa file : voir « Files »
    timeout: '1m', // obligatoire si le job appelle un service externe
    maxRetries: 3,
  }

  async execute() {
    const { userId, templateKey } = this.payload
    // logique d'envoi d'email
  }

  async failed(error: Error) {
    // appelé après épuisement des retries
  }
}
```

## Dispatcher un job

Depuis un service ou un controller :

```typescript
import SendEmail from '#jobs/send_email'

await SendEmail.dispatch({ userId: user.id, templateKey: 'welcome' })
```

Options disponibles :

```typescript
await SendEmail.dispatch(payload)
  .toQueue(QUEUES.bulk) // autre file que celle du job (rare)
  .priority(1) // priorité haute
  .delay('5m') // délai avant exécution
```

### Jobs dispatchés à la demande

| Job                            | Dispatché depuis                                                                    | Rôle                                                                                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SendMailJob`                  | Controllers / services envoyant un mail transactionnel                              | Envoie un mail via `mail.send()` côté worker (5 retries, backoff exponentiel 30 s → 15 min, échecs conservés 30 j), idempotent par `idempotencyKey` (`mail_deliveries`, dead-letter, `mail:retry`) — cf. `docs/mail.md` |
| `IndexProductJob`              | Événement `ProductChanged` (écriture produit, traduction, modération)               | Aligne l'index de recherche sur la base pour un produit : réécrit son document s'il est visible, le retire sinon. No-op sans `MEILISEARCH_HOST` — cf. `docs/search.md`                                                  |
| `IndexOrganizationProductsJob` | Événement `OrganizationCatalogueChanged` (archivage, modération d'une organisation) | Même chose pour tout le catalogue d'une organisation                                                                                                                                                                    |
| `TranslateEntityJob`           | `TranslationQueueService` (produits, catégories, à la sauvegarde)                   | Traduit l'entité de sa langue source vers les autres langues de contenu (`is_auto = true`), sans écraser une traduction manuelle                                                                                        |

## Planifier un job (cron)

Fichier : `start/scheduler.ts`

```typescript
import SendWeeklyReport from '#jobs/send_weekly_report'

SendWeeklyReport.schedule({ type: 'weekly' }).cron('0 9 * * MON').run()
```

Le fichier n'est préchargé qu'en environnement `web` (`adonisrc.ts`) : les jobs
planifiés ne tournent donc pas pendant les tests.

Jobs planifiés actuels :

| Job                          | Fréquence                   | Rôle                                                                                                                                                                                                                                            |
| ---------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ExpireRfqsJob`              | `10 0 * * *` (Europe/Paris) | Bascule en `expired` les demandes de devis publiées dont l'échéance est dépassée (échues le lendemain à 00:00, heure de Paris), puis fait expirer leurs devis ouverts et ceux dont la validité est passée — cf. `docs/rfq.md`, `docs/quotes.md` |
| `RemindRfqSuppliersJob`      | `0 9 * * *` (Europe/Paris)  | Relance une fois les fournisseurs qui n'ont pas ouvert une demande reçue depuis `RFQ_REMINDER_AFTER_DAYS` jours — cf. `docs/rfq.md`                                                                                                             |
| `PurgeExpiredInvitationsJob` | `15 3 * * *` (Europe/Paris) | Bascule les invitations d'organisation échues en `expired`, puis supprime celles en état terminal après 90 jours (cf. `docs/organisations.md`)                                                                                                  |

## Mise à niveau de @adonisjs/queue

Les tables créées par la version 0.6 (`queue_jobs`, `queue_schedules`) doivent être mises à niveau une fois, après la migration et **avant** le démarrage du worker :

```bash
node ace queue:migrate
```

- La commande est idempotente : elle ne fait rien sur des tables déjà à jour (base neuve incluse).
- Elle convertit les dates de `queue_schedules` en epoch millisecondes (PostgreSQL n'exige pas `--timezone`).
- Testée sur une base 0.6 avec un job et un schedule : données préservées, dates converties à l'identique.
- Ordre de déploiement : `migration:run --force` → `queue:migrate` → redémarrage web et worker.

## Démarrer le worker

Le worker doit tourner en tant que **processus séparé** :

```bash
# ⚠️ Sans --queue, queue:work ne lit que `default` : toujours nommer les files.
node ace queue:work --queue=critical,default,bulk
# ou avec options
node ace queue:work --queue=bulk --concurrency=3
```

`pnpm dev:all` (`scripts/dev.sh`) lance un seul worker sur les trois files.

Sur Clever Cloud, chaque worker est une application Docker à part, lancée avec :

```bash
node ace queue:serve
```

`queue:serve` (`commands/queue_serve.ts`) accepte les mêmes options que `queue:work`, lit à défaut ses files dans `QUEUE_NAMES` et sa concurrence dans `QUEUE_CONCURRENCY` (la commande du conteneur ne se change que dans le `Dockerfile`), et ajoute une sonde HTTP `GET /health` sur `HOST:PORT`, exigée par la plateforme (`docs/deploiement.md`). Elle répond 200 tant que le processus tourne, sans regarder la base ni le backlog.

### Un worker par profil (#333)

| Application        | `QUEUE_NAMES`      | `QUEUE_CONCURRENCY` | Taille (staging / prod)                           |
| ------------------ | ------------------ | ------------------- | ------------------------------------------------- |
| `ps-…-worker`      | `critical,default` | 10                  | XS / XS, une instance                             |
| `ps-…-worker-bulk` | `bulk`             | 3                   | XS / S, autoscaling 1 → 1 (staging), 1 → 2 (prod) |

Valeurs de départ dans `scripts/deploy/environments/*.env`, posées par `clever_provision.sh`. Le worker `bulk` porte le CPU (`sharp`, Ghostscript) et la montée en charge des imports ; le worker `critical,default` reste léger. Plusieurs instances d'un même worker sont sans risque : le driver réserve les jobs en `FOR UPDATE SKIP LOCKED` et reprend ceux d'un conteneur mort.

⚠️ Tant que les appels LLM n'ont pas de limiteur partagé, chaque instance `bulk` lance jusqu'à `QUEUE_CONCURRENCY` traductions en parallèle : garder un plafond d'instances bas (429 du fournisseur sinon).

Sans `QUEUE_NAMES`, un worker sert les trois files : un environnement pas encore re-provisionné continue donc de tout traiter avec un seul worker.

> ⚠️ **Le worker est une dépendance de production, pas un confort.** Depuis que
> les mails transactionnels passent par `SendMailJob`, un worker arrêté = aucun
> mail envoyé (invitations comprises) : les jobs s'accumulent en `pending` dans
> `queue_jobs` et repartent au redémarrage du worker. À superviser au même titre
> que le process HTTP.

Vérifications utiles :

```sql
-- Jobs en attente (worker arrêté ou saturé ?)
SELECT queue, status, count(*) FROM queue_jobs GROUP BY queue, status;

-- Dead-letter des mails : SELECT * FROM mail_deliveries WHERE status = 'failed'
-- (rejeu : node ace mail:retry --all-failed). Côté queue, mails en échec (30 jours). Le nom du job et sa
-- charge vivent dans la colonne `data` (JSON sérialisé), pas en colonnes.
SELECT id, error, data::jsonb -> 'payload' AS payload
FROM queue_jobs
WHERE status = 'failed' AND data::jsonb ->> 'name' = 'SendMailJob'
ORDER BY finished_at DESC;
```

## Supervision

Deux sondes (#61) :

- **`GET /health`** (process web) : 200 `{ "status": "ok" }` si la base répond, 503 sinon.
  Ne regarde pas la queue : un backlog ne doit pas faire redémarrer le web.
- **`node ace queue:health`** (worker) : affiche un rapport JSON (totaux et détail
  `queues`, une entrée par file) et sort en 1 si, sur une des files de son worker
  (`QUEUE_NAMES`, toutes par défaut) :
  - un job `pending` ou `delayed` a dépassé son échéance de plus que le seuil de
    sa file (worker absent ou saturé) ; un job `pending` n'ayant pas
    d'`execute_at`, son échéance est sa date de mise en file, lue dans le score
    (`score % 1e13`) ;
  - un job `active` est acquis depuis plus que le seuil de sa file (worker figé).

  Les échecs des 24 dernières heures sont affichés mais ne dégradent pas la sonde.
  Le healthcheck des services `worker` et `worker-bulk` du compose l'exécute
  toutes les 60 s ; chacun ne juge que ses files. Une alerte externe peut faire
  de même depuis un cron (sans `QUEUE_NAMES` : toutes les files).

Seuils par file (#333), `shared/types/health.ts` (`QUEUE_HEALTH_THRESHOLDS`) :

| File       | Retard d'un job en attente | Job actif figé |
| ---------- | -------------------------- | -------------- |
| `critical` | 5 min                      | 30 min         |
| `default`  | 15 min                     | 30 min         |
| `bulk`     | 6 h (import en cours)      | 30 min         |

« Figé » garde 30 min sur toutes les files, imports sans timeout compris : le driver
renouvelle `acquired_at` tant que le worker vit (`renewJobs`), seul un worker mort le
laisse vieillir. La liste de l'écran admin (badges « En retard » / « Bloqué », filtre
« bloqués ») et la carte « Santé de la queue », détaillée par file, utilisent les mêmes seuils.

La surveillance plateforme (`CheckPlatformHealthJob`, composant `queue`) nomme les
files en cause : retard sur `critical` ou `default` = `down` (personne ne consomme),
retard sur `bulk` seul ou jobs figés = `degraded`.

## Suivi des tâches de fond par leur auteur

La table `queue_jobs` ne dit pas qui a fait une demande, et la queue supprime les jobs terminés. Le registre `background_tasks` comble ce manque : une ligne par demande longue lancée depuis le back-office, rattachée à son auteur. Il alimente le **bandeau des tâches en cours**, visible de l'équipe du back-office sous la topbar.

- **Service** : `BackgroundTaskService` (`app/services/background_task_service.ts`). Il écrit en `db`, sans modèle Lucid, ce qui permet de l'injecter dans un job.
  - `start` : à appeler **dans la transaction** qui crée la demande. Le job reçoit ensuite le `taskId` dans son payload.
  - `markRunning`, `progress`, `succeed`, `fail` : avancement et clôture.
  - `setTotal` et `incrementProcessed` : tâches à éléments, comme le rattrapage des traductions, où chaque `TranslateEntityJob` compte un élément.
  - Une tâche close n'est plus modifiée : le rejeu d'un job est sans effet.
- **Flux suivis** : rattrapage des traductions, imports, réindexation ou évaluation de la recherche, envoi d'annonces. Les tables métier (`import_jobs`, `search_runs`, `announcements`) restent la référence de leur écran ; le registre n'en est qu'une projection.
- **Diffusion** : chaque écriture publie `task.updated` sur le canal Transmit `tasks/users/:userId`, autorisé pour son seul propriétaire. Depuis le worker, l'événement n'arrive que si le transport est `postgres`. Sinon le bandeau se relit seul toutes les 10 s tant qu'une tâche est active (`router.reload({ only: ['backgroundTasks'] })`).
- **Affichage** : prop partagée `backgroundTasks`, vide hors équipe du back-office (ability `viewBackgroundTasks`). Le bandeau montre :
  - les tâches actives ;
  - les réussites, pendant 10 s ;
  - les échecs, jusqu'à leur fermeture (`POST /admin/background-tasks/:id/dismiss`).
- **Règle** : toute nouvelle action admin qui lance un traitement long crée sa tâche avec `start` et fait avancer le registre depuis son job.

## Variables d'environnement

| Variable            | Valeur par défaut | Description                                                                                  |
| ------------------- | ----------------- | -------------------------------------------------------------------------------------------- |
| `QUEUE_DRIVER`      | `database`        | Driver à utiliser (`database`, `redis`, `sync`)                                              |
| `QUEUE_NAMES`       | les trois files   | Files du worker par priorité (`critical,default`, `bulk`) ; nom inconnu = refus au démarrage |
| `QUEUE_CONCURRENCY` | `5`               | Jobs exécutés en parallèle par le worker (entier ≥ 1)                                        |
| `DB_HOST`           | `localhost`       | Hôte PostgreSQL                                                                              |
| `DB_PORT`           | `5440`            | Port PostgreSQL                                                                              |
| `DB_USER`           | —                 | Utilisateur PostgreSQL                                                                       |
| `DB_PASSWORD`       | —                 | Mot de passe PostgreSQL                                                                      |
| `DB_DATABASE`       | —                 | Nom de la base                                                                               |

## Notes

- Le driver `sync` exécute les jobs immédiatement sans worker — c'est ce que
  positionnent `.env.test` et la CI (`QUEUE_DRIVER=sync`), ce qui rend les effets
  d'un job (mail envoyé…) directement assertables dans les tests.
  ⚠️ Il **rejoue les retries de façon synchrone, avec les vrais délais** : ne pas
  faire échouer un job à backoff long dans un test fonctionnel (tester le job
  directement, cf. `tests/unit/send_mail_job.spec.ts`).
- Le package est marqué **expérimental** : épingler la version dans `package.json`.
- Les jobs sont stockés dans la table `queue_jobs` ; inspecter cette table pour débugger.
