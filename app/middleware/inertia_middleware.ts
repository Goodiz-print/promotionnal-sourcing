import { isSearchInterpretationAvailable } from '#services/search/query_interpreter/search_interpretation_availability'
import { inject } from '@adonisjs/core'
import { rememberedMemberships, rememberMemberships } from '#abilities/membership_cache'
import type OrganizationUser from '#models/organization_user'
import type User from '#models/user'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import i18nManager from '@adonisjs/i18n/services/main'
import UserTransformer from '#transformers/user_transformer'
import OrganizationSummaryTransformer from '#transformers/organization_summary_transformer'
import OrganizationContextService from '#services/organization_context_service'
import NavigationService from '#services/navigation_service'
import NotificationService from '#services/notification_service'
import QuoteCartService from '#services/quote_cart_service'
import TranslationDictionaryService from '#services/translation_dictionary_service'
import NotificationTransformer from '#transformers/notification_transformer'
import BackgroundTaskService from '#services/background_task_service'
import BackgroundTaskTransformer from '#transformers/background_task_transformer'
import type { BackgroundTaskView } from '#shared/types/background_task'
import BaseInertiaMiddleware from '@adonisjs/inertia/inertia_middleware'
import { isImageSearchAvailable } from '#services/vision/image_search_availability'
import { imageSearchAccess } from '#shared/helpers/image_search'
import type { RoleSlug } from '#shared/types/role'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import { NOTIFICATION_DROPDOWN_SIZE } from '#shared/types/notification'
import type { OrganizationProps } from '#shared/types/organization'

@inject()
export default class InertiaMiddleware extends BaseInertiaMiddleware {
  constructor(
    private organizations: OrganizationContextService,
    private navigation: NavigationService,
    private notifications: NotificationService,
    private quoteCart: QuoteCartService,
    private dictionaries: TranslationDictionaryService,
    private backgroundTasks: BackgroundTaskService
  ) {
    super()
  }

  async share(ctx: HttpContext) {
    /**
     * The share method is called everytime an Inertia page is rendered. In
     * certain cases, a page may get rendered before the session middleware
     * or the auth middleware are executed. For example: During a 404 request.
     *
     * In that case, we must always assume that HttpContext is not fully hydrated
     * with all the properties
     */
    const { session, auth, i18n, bouncer } = ctx as Partial<HttpContext>

    /**
     * Fetching the first error from the flash messages
     */
    const error = session?.flashMessages.get('error') as string
    const success = session?.flashMessages.get('success') as string

    /**
     * Locale active exposée au frontend.
     * Le middleware "detect_user_locale" peut ne pas avoir tourné sur
     * certaines requêtes (ex: 404), d'où le repli sur la locale par défaut.
     */
    const locale = (i18n?.locale ?? DEFAULT_LOCALE) as Locale

    /**
     * Requêtes indépendantes lancées en parallèle (#336) : organisations,
     * menu et panier d'un côté, compteur de la cloche de l'autre.
     */
    const user = auth?.user
    const [{ organizations, navigation, quoteCartCount }, unreadNotificationsCount] =
      await Promise.all([
        this.organizationProps(user, bouncer),
        user ? this.notifications.unreadCount(user) : undefined,
      ])

    /**
     * Data shared with all Inertia pages. Make sure you are using
     * transformers for rich data-types like Models.
     */
    return {
      errors: ctx.inertia.always(this.getValidationErrors(ctx)),
      flash: ctx.inertia.always({ error, success }),
      user: ctx.inertia.always(auth?.user ? UserTransformer.transform(auth.user) : undefined),
      locale: ctx.inertia.always(locale),
      supportedLocales: ctx.inertia.always(i18nManager.supportedLocales()),
      // Dictionnaire de la locale (#330) : prop `once`, jamais renvoyé sur un
      // rechargement partiel ni sur une navigation où le client détient déjà la
      // même clé (même locale, même version) ; renvoyé seul au changement de langue.
      // Au premier chargement, le SSR le retire du HTML et le navigateur le lit à
      // `translationsUrl` (URL versionnée, cache immuable).
      translations: ctx.inertia.once(() => this.dictionaries.for(locale).messages, {
        key: this.dictionaries.onceKeyFor(locale),
      }),
      translationsUrl: ctx.inertia.always(this.dictionaries.urlFor(locale)),
      organizations: ctx.inertia.always(organizations),
      navigation: ctx.inertia.always(navigation),
      // `undefined` et non `null` : le sérialiseur de props refuse une valeur
      // nulle (`Cannot serialize an item with null value`), y compris sur les
      // pages publiques rendues sans utilisateur connecté. Même convention que
      // le prop `user` ci-dessus.
      currentOrganizationId: ctx.inertia.always(auth?.user?.currentOrganizationId ?? undefined),
      // Cloche (#57) : le compteur accompagne chaque page ; la liste, plus coûteuse,
      // n'est calculée que quand le menu s'ouvre (partial reload). `undefined`
      // hors connexion, pour la même raison que `user`.
      unreadNotificationsCount: ctx.inertia.always(unreadNotificationsCount),
      quoteCartCount: ctx.inertia.always(quoteCartCount),
      // La barre de recherche ne demande l'interprétation d'une phrase (`interpret=1`)
      // que si la fonction est active : pas de redirection inutile sinon.
      searchInterpretation: ctx.inertia.always(isSearchInterpretationAvailable()),
      // Bouton « recherche par image » de la barre : absent si la fonction est
      // indisponible, invitation à se connecter pour un visiteur, actif pour un
      // compte à l'e-mail vérifié (la route l'exige).
      imageSearchAccess: ctx.inertia.always(
        imageSearchAccess({
          available: isImageSearchAvailable(),
          authenticated: Boolean(auth?.user),
          verified: Boolean(auth?.user?.emailVerifiedAt),
        })
      ),
      backgroundTasks: () => this.backgroundTasksFor(user, bouncer, locale),
      recentNotifications: ctx.inertia.optional(async () => {
        if (!auth?.user) return []
        const recent = await this.notifications.listFor(auth.user, {
          limit: NOTIFICATION_DROPDOWN_SIZE,
        })
        return recent.map((notification) =>
          new NotificationTransformer(notification, locale).toObject()
        )
      }),
    }
  }

  /**
   * Props liées aux organisations : sélecteur (organisations vivantes), menu
   * applicatif et pastille du panier. Rien pour un visiteur anonyme.
   *
   * Méthode privée plutôt que helper : étape d'orchestration à effets (lecture
   * des adhésions, ability, compteur du panier). Le calcul du menu vit dans
   * `NavigationService`.
   */
  private async organizationProps(
    user: User | undefined,
    bouncer: HttpContext['bouncer'] | undefined
  ): Promise<OrganizationProps> {
    const hasBackOffice = user?.hasBackOffice ?? false
    if (!user)
      return { organizations: [], navigation: this.navigation.itemsFor(null, hasBackOffice) }

    const memberships = await this.membershipsOf(user)
    // Une organisation courante archivée ou quittée n'apparaît pas dans
    // `memberships` → menu public, pas de panier.
    const current = memberships.find(
      (membership) => membership.organizationId === user.currentOrganizationId
    )
    return {
      organizations: memberships.map((membership) =>
        new OrganizationSummaryTransformer(membership).toObject()
      ),
      navigation: this.navigation.itemsFor(
        current
          ? {
              organizationType: current.organization.organizationType,
              roleSlug: current.role.slug as RoleSlug,
            }
          : null,
        hasBackOffice
      ),
      quoteCartCount: await this.quoteCartCountFor(user, current, bouncer),
    }
  }

  /**
   * Tâches de fond de l'utilisateur pour le bandeau : vide hors équipe du
   * back-office (`viewBackgroundTasks`). Prop calculée à chaque page et relue
   * seule (`only: ['backgroundTasks']`) tant qu'une tâche tourne. Étape d'orchestration à effets (ability,
   * lecture), d'où la méthode privée.
   */
  private async backgroundTasksFor(
    user: User | undefined,
    bouncer: HttpContext['bouncer'] | undefined,
    locale: Locale
  ): Promise<BackgroundTaskView[]> {
    if (!user || !bouncer) return []
    if (await bouncer.denies('viewBackgroundTasks')) return []
    const tasks = await this.backgroundTasks.visibleFor(user.id)
    return tasks.map((task) => new BackgroundTaskTransformer(task, locale).toObject())
  }

  /**
   * Adhésions vivantes de l'utilisateur, organisation et rôle préchargés. Le
   * middleware `onboarded` les a déjà lues sur les pages de l'application : on
   * les reprend. Sinon (pages publiques), une lecture, retenue pour que les
   * abilities vérifiées ensuite (`canCreateRfq`) ne relisent pas la base.
   */
  private async membershipsOf(user: User): Promise<OrganizationUser[]> {
    const remembered = rememberedMemberships(user)
    if (remembered) return remembered

    const memberships = await this.organizations.membershipsFor(user)
    rememberMemberships(user, memberships)
    return memberships
  }

  /**
   * Panier de devis : pastille du bandeau, seulement pour qui peut demander un
   * devis dans son organisation courante (`canCreateRfq`, servi par le cache
   * d'adhésions). `undefined` sinon — le bandeau masque alors l'icône, les
   * cartes leur bouton d'ajout.
   */
  private async quoteCartCountFor(
    user: User,
    current: OrganizationUser | undefined,
    bouncer: HttpContext['bouncer'] | undefined
  ): Promise<number | undefined> {
    if (!current || !bouncer) return undefined
    if (await bouncer.denies('canCreateRfq', current.organization)) return undefined
    return this.quoteCart.count(user, current.organization)
  }

  async handle(ctx: HttpContext, next: NextFn) {
    await this.init(ctx)

    const output = await next()
    this.dispose(ctx)

    return output
  }
}

declare module '@adonisjs/inertia/types' {
  type MiddlewareSharedProps = InferSharedProps<InertiaMiddleware>
  export interface SharedProps extends MiddlewareSharedProps {}
}
