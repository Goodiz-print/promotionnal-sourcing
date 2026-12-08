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
 * Seuls les widgets visibles sont calculés. L'accès au back-office est garanti
 * par le middleware `platformAdmin` du groupe de routes `/admin`.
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
    const widgets = await this.preferences.layoutFor(
      auth.getUserOrFail(),
      'admin',
      await this.availableWidgets(bouncer)
    )
    const show = (key: AdminDashboardWidget) => isWidgetVisible(widgets, key)
    // Alertes qualité produit : réservées aux rôles qui voient les produits.
    const withProductQuality = await bouncer.allows('hasPlatformPermission', 'products.view')
    // Blocs indépendants : calculés en parallèle, seulement s'ils sont affichés.
    const [stats, queue, platform, kpis, searchDisabled] = await Promise.all([
      show('counters') ? this.service.stats({ withProductQuality }) : null,
      // Santé de la queue (#175) et de la plateforme (#179, derniers états du job de surveillance, sans sonder).
      show('queueHealth') ? this.health.queueReport() : null,
      show('platformHealth') ? this.monitor.summary() : null,
      show('kpis') ? this.kpiReport(request) : { kpis: null, filters: null },
      // Recherche inerte (#176) : sans `MEILISEARCH_HOST`, rien n'est indexé et personne n'est prévenu.
      !searchConfig.enabled && bouncer.allows('hasPlatformPermission', 'search.manage'),
    ])

    return inertia.render('admin/dashboard', {
      widgets,
      stats,
      queue,
      platform,
      searchDisabled,
      ...kpis,
    })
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

  /** Période validée depuis la query string, puis indicateurs : étape à effets (validation, requêtes). */
  private async kpiReport(request: HttpContext['request']) {
    const query = await request.validateUsing(adminPeriodValidator, { data: request.qs() })
    if (query.from && query.to && query.to < query.from) {
      throw new errors.E_VALIDATION_ERROR([
        { field: 'to', message: 'La date de fin précède la date de début', rule: 'afterOrEqual' },
      ])
    }
    const filters = this.kpis.resolveFilters(query)
    return { kpis: await this.kpis.report(filters), filters }
  }
}
