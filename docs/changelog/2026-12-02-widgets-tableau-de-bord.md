# Widgets personnalisables sur les tableaux de bord

> Date : 2026-12-02

Les deux tableaux de bord sont désormais faits de widgets que chaque utilisateur
connecté affiche, masque et réordonne : celui de l'organisation
(`dashboard.show`) et l'accueil du back-office (`admin.dashboard`).

**Widgets**

| Tableau de bord | Widget                                        | Par défaut | Proposé si                            |
| --------------- | --------------------------------------------- | ---------- | ------------------------------------- |
| Back-office     | `counters` (compteurs de la plateforme)       | visible    | droit `backoffice.access`             |
| Back-office     | `platformHealth` (santé de la plateforme)     | visible    | droit `ops.manage`                    |
| Back-office     | `queueHealth` (santé de la queue)             | visible    | droit `queue.manage`                  |
| Back-office     | `kpis` (indicateurs KPI et filtre de période) | **masqué** | droit `monitoring.view`               |
| Organisation    | `buyerSummary` (mes demandes de devis)        | visible    | organisation acheteuse ou les deux    |
| Organisation    | `supplierSummary` (activité fournisseur)      | visible    | organisation fournisseuse ou les deux |

L'alerte « recherche inerte » (Meilisearch) n'est pas un widget : elle reste
affichée en tête quand elle s'applique.

**Comportement**

- Bouton « Personnaliser » dans l'en-tête : un panneau liste les widgets
  proposés, avec une case d'affichage et des boutons monter / descendre.
  « Enregistrer » envoie la disposition, « Annuler » referme sans rien changer.
- Seuls les widgets visibles sont calculés côté serveur. Les KPI étant masqués
  par défaut, l'accueil du back-office ne lance plus leurs requêtes (ni la
  validation de la période) tant que l'utilisateur ne les a pas activés.
- La disposition affichée part de celle enregistrée. Les widgets inconnus ou
  devenus inaccessibles (droit retiré, autre type d'organisation) en sont
  retirés, et les widgets jamais réglés s'ajoutent à la fin avec leur
  visibilité par défaut.
- À l'enregistrement, les réglages des widgets absents du panneau (droit
  retiré, autre type d'organisation pour un membre de plusieurs organisations)
  sont conservés à la suite : ils reviennent tels quels quand le widget
  redevient accessible.
- Quand tous les widgets sont masqués, un état vide invite à en réafficher.
- Les widgets visibles du back-office sont calculés en parallèle.
- Le droit d'accès à chaque widget du back-office est l'ability Bouncer
  `canViewAdminDashboardWidget` (règle : `platformRoleSeesAdminWidget`).

**Routes**

- `PUT /:locale/dashboard/widgets` (`dashboard.widgets.update`), gardée par
  `auth` et `onboarded`.
- `PUT /:locale/admin/widgets` (`admin.dashboard.widgets.update`), gardée par
  `platformAdmin`.
- Corps : `{ widgets: [{ key, visible }] }`, dans l'ordre d'affichage. Les clés
  sont limitées au catalogue du tableau de bord visé, sans doublon. La réponse
  est une redirection vers la page.

**Données**

- Nouvelle table `user_dashboard_preferences` : `user_id`, `dashboard`
  (`admin` | `organization`), `widgets` (jsonb), avec une contrainte unique sur
  `(user_id, dashboard)`.
- Modèle `UserDashboardPreference`, factory associée.
- Service `DashboardPreferenceService` (`layoutFor`, `save`) et helpers purs
  dans `shared/helpers/dashboard_widgets.ts`. L'enregistrement est un
  `INSERT … ON CONFLICT (user_id, dashboard) DO UPDATE` : deux envois
  simultanés ne provoquent pas d'erreur.
- Props Inertia : `widgets` est ajouté aux deux pages. Sur le back-office,
  `stats` devient nullable (`null` quand les compteurs sont masqués).

**Tests**

- Parcours navigateur `tests/browser/dashboard/widgets.spec.ts` : KPI masqués
  par défaut, activation et remontée en tête, « Annuler » sans enregistrement,
  réordonnancement et masquage sur le tableau de bord d'organisation, état vide,
  disposition conservée après rechargement complet.
- Règle ajoutée à `CLAUDE.md` : toute feature visible dans l'UI est couverte
  par un test navigateur.
