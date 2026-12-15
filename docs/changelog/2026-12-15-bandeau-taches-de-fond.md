# Bandeau des tâches de fond du back-office

> Date : 2026-12-15

Les membres de l'équipe du back-office voient sous la topbar un bandeau qui liste **leurs propres demandes** traitées en arrière-plan :

- rattrapage des traductions ;
- import en masse ;
- réindexation ou évaluation de la recherche ;
- envoi d'annonce.

**Affichage**

- Une tâche s'affiche à la fois : icône d'état, libellé, progression (« 412 / 1 834 » et barre) et lien vers l'écran concerné.
- La tâche suivante arrive en fondu toutes les 4 s. La rotation s'arrête au survol ou au focus, et quand le système demande moins d'animations. Un compteur « 2 / 3 » et des boutons précédent/suivant permettent de naviguer.
- Une tâche réussie reste affichée « Terminé » pendant 10 s.
- Une tâche en échec reste affichée jusqu'à ce que son auteur la ferme.
- Dans les deux cas, un toast apparaît si l'auteur est en ligne.

**Rattrapage des traductions** : la progression compte les traductions réellement faites, pas seulement la mise en file. La tâche se termine quand le dernier `TranslateEntityJob` a fini.

**Mise en place technique**

- Table `background_tasks` : auteur, type, statut, `params`, `total`, `processed`, `failed_count`, `enqueue_done`, `error`, dates.
- Service `BackgroundTaskService`, transformer `BackgroundTaskTransformer`.
- Ability `viewBackgroundTasks` : tout rôle plateforme autre que `none`.
- Prop partagée `backgroundTasks`.
- Mises à jour en direct sur le canal Transmit `tasks/users/:userId`, avec relecture toutes les 10 s en repli.
- Route `POST /:locale/admin/background-tasks/:id/dismiss` (`admin.background_tasks.dismiss`) : ferme un échec. Une tâche d'un autre membre donne une 404.

Le rattrapage des traductions met désormais son job en file après le commit de la demande, et non plus pendant la transaction.

**Tests**

- Helpers et transformer (unitaires).
- Service contre PostgreSQL.
- Route et prop (fonctionnels).
- Bandeau et composable (Vitest).
- Parcours navigateur `tests/browser/admin/background_tasks.spec.ts`.

Détails : `docs/queue.md`, section « Suivi des tâches de fond par leur auteur ».
