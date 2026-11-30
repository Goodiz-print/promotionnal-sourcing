# Back-office : sidebar en rubriques et sous-onglets

> Date : 2026-11-30

La sidebar du back-office n'affiche plus ses 28 sections à plat. Elle les regroupe en **7 rubriques**, chacune avec son icône :

- **Pilotage** : tableau de bord, demande clients
- **Comptes** : organisations, rattachement fournisseurs, utilisateurs, agences
- **Catalogue** : produits, catégories, attributs, certifications, techniques de marquage
- **Modération et contenu** : modération, messagerie, annonces, produits sponsorisés
- **Commerce** : demandes de devis, devis, commandes
- **Technique** : IA et traductions, imports, file d'attente, recherche, emails, mails entrants, stockage, santé
- **Conformité** : consentements, journal d'audit

Une rubrique mène à sa première section permise par le rôle plateforme. Elle reste active sur toutes ses sections et leurs pages enfants. Une rubrique dont le rôle n'a aucune section est masquée.

Dans chaque page admin, des sous-onglets (`BaseTabs`) affichés au-dessus du contenu permettent de passer d'une section à l'autre de la rubrique courante. Ils sont montés par le layout (`AdminSectionTabs`) et masqués quand la rubrique n'a qu'une section permise.

Les routes et les droits ne changent pas. Le regroupement est porté par `group` dans `ADMIN_SECTIONS` (`inertia/composables/use_admin_tabs.ts`) et calculé par `groupAdminTabs` / `resolveActiveTabs` (`shared/helpers/admin_navigation.ts`). Les libellés sont sous `admin.nav.groups.*` dans les 9 langues.

Tests : `tests/unit/admin_navigation.spec.ts`, `tests/inertia/app_nav.spec.ts`, `tests/inertia/admin_section_tabs.spec.ts`.
