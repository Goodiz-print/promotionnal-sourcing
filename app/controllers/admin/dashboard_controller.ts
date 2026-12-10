import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import { errors } from '@vinejs/vine'
import searchConfig from '#config/search'
import AdminDashboardService from '#services/admin_dashboard_service'
import AdminKpiService from '#services/admin_kpi_service'
import DashboardPreferenceService from '#services/dashboard_preference_service'
import HealthMonitorService from '#services/health_monitor_service'
import HealthService from '#services/health_service'
import { adminPeriodValidator } from '#validators/admin_period'
import { isWidgetVisible } from '#shared/helpers/dashboard_widgets'
import { ADMIN_DASHBOARD_WIDGETS, type AdminDashboardWidget } from '#shared/types/dashboard'

/**
 * Tableau de bord du back-office, en widgets que chaque membre de l'équipe
 * ordonne et affiche à son goût (`DashboardPreferenceService`) :
 * - compteurs plateforme (tous les rôles du back-office) ;
 * - santé de la plateforme (`ops.manage`) et de la queue (`queue.manage`) ;
 * - indicateurs KPI sur une période (`monitoring.view`), masqués par défaut.
 * Seuls les widgets visibles sont calculés, et leurs données sont des props
 * différées (`inertia.defer`, #348) : la page s'affiche avant leur calcul, et un
 * bloc en erreur n'invalide pas les autres (`rescue`). L'accès au back-office est
 * garanti par le middleware `platformAdmin` du groupe de routes `/admin`.
 */
@inject()
export default class DashboardController {
  constructor(
    private service: AdminDashboardService,
    private kpis: AdminKpiService,
    private health: HealthService,
    private monitor: HealthMonitorService,
    private preferences: DashboardPreferenceService
  ) {}

  async index({ auth, bouncer, inertia, request }: HttpContext) {
    const widgets = await this.layout(auth, bouncer)
    const show = (key: AdminDashboardWidget) => isWidgetVisible(widgets, key)
    // Alertes qualité produit : réservées aux rôles qui voient les produits.
    const withProductQuality = await bouncer.allows('hasPlatformPermission', 'products.view')
    // Période validée tout de suite (une erreur doit s'afficher avec la page), le reste est différé.
    const filters = show('kpis') ? await this.kpiFilters(request) : null
    // Blocs lourds en props différées (#348), un groupe par bloc, chargés en parallèle après
    // le premier affichage. Les droits sont déjà résolus dans `widgets`.
    return inertia.render('admin/dashboard', {
      widgets,
      filters,
      searchDisabled: await this.searchDisabled(bouncer),
      stats: inertia.defer(
        () => (show('counters') ? this.service.stats({ withProductQuality }) : null),
        { group: 'counters', rescue: true }
      ),
      // Santé de la queue (#175) et de la plateforme (#179, derniers états du job de surveillance, sans sonder).
      queue: inertia.defer(() => (show('queueHealth') ? this.health.queueReport() : null), {
        group: 'health',
        rescue: true,
      }),
      platform: inertia.defer(() => (show('platformHealth') ? this.monitor.summary() : null), {
        group: 'health',
        rescue: true,
      }),
      kpis: inertia.defer(() => (filters ? this.kpis.report(filters) : null), {
        group: 'kpis',
        rescue: true,
      }),
    })
  }

  /** Disposition de l'utilisateur, limitée aux widgets que son rôle ouvre. */
  private async layout(auth: HttpContext['auth'], bouncer: HttpContext['bouncer']) {
    return this.preferences.layoutFor(
      auth.getUserOrFail(),
      'admin',
      await this.availableWidgets(bouncer)
    )
  }

  /** Recherche inerte (#176) : sans `MEILISEARCH_HOST`, rien n'est indexé et personne n'est prévenu. */
  private async searchDisabled(bouncer: HttpContext['bouncer']) {
    return !searchConfig.enabled && (await bouncer.allows('hasPlatformPermission', 'search.manage'))
  }

  /**
   * Widgets que le rôle ouvre. La règle est l'ability `canViewAdminDashboardWidget` ;
   * cette méthode ne fait que l'interroger pour chaque widget (étape à effets).
   */
  private async availableWidgets(bouncer: HttpContext['bouncer']) {
    const allowed = await Promise.all(
      ADMIN_DASHBOARD_WIDGETS.map((widget) => bouncer.allows('canViewAdminDashboardWidget', widget))
    )
    return ADMIN_DASHBOARD_WIDGETS.filter((_, index) => allowed[index])
  }

  /** Période validée depuis la query string : étape à effets (validation). */
  private async kpiFilters(request: HttpContext['request']) {
    const query = await request.validateUsing(adminPeriodValidator, { data: request.qs() })
    if (query.from && query.to && query.to < query.from) {
      throw new errors.E_VALIDATION_ERROR([
        { field: 'to', message: 'La date de fin précède la date de début', rule: 'afterOrEqual' },
      ])
    }
    return this.kpis.resolveFilters(query)
  }
}
