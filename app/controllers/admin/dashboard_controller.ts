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
import { availableAdminWidgets, isWidgetVisible } from '#shared/helpers/dashboard_widgets'
import type { AdminDashboardPermissions } from '#shared/types/dashboard'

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
    const permissions = await this.permissions(bouncer)
    const widgets = await this.preferences.layoutFor(
      auth.getUserOrFail(),
      'admin',
      availableAdminWidgets(permissions)
    )
    const kpis = isWidgetVisible(widgets, 'kpis')
      ? await this.kpiReport(request)
      : { kpis: null, filters: null }

    return inertia.render('admin/dashboard', {
      widgets,
      stats: isWidgetVisible(widgets, 'counters') ? await this.service.stats() : null,
      // Santé de la queue (#175) et de la plateforme (#179, derniers états du job de surveillance, sans sonder).
      queue: isWidgetVisible(widgets, 'queueHealth') ? await this.health.queueReport() : null,
      platform: isWidgetVisible(widgets, 'platformHealth') ? await this.monitor.summary() : null,
      // Recherche inerte (#176) : sans `MEILISEARCH_HOST`, rien n'est indexé et personne n'est prévenu.
      searchDisabled:
        !searchConfig.enabled && (await bouncer.allows('hasPlatformPermission', 'search.manage')),
      ...kpis,
    })
  }

  /** Droits qui ouvrent les widgets : étape d'orchestration (appels Bouncer), pas un calcul. */
  private async permissions(bouncer: HttpContext['bouncer']): Promise<AdminDashboardPermissions> {
    const [ops, queue, monitoring] = await Promise.all([
      bouncer.allows('hasPlatformPermission', 'ops.manage'),
      bouncer.allows('hasPlatformPermission', 'queue.manage'),
      bouncer.allows('hasPlatformPermission', 'monitoring.view'),
    ])
    return { ops, queue, monitoring }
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
