import OrganizationUser from '#models/organization_user'
import type User from '#models/user'

/**
 * Adhésions d'un utilisateur, rôle préchargé, lues **une fois par organisation
 * et par instance d'utilisateur** (#336). L'utilisateur authentifié est
 * rechargé à chaque requête HTTP : le cache vit donc le temps d'une requête,
 * et toutes les abilities d'une même requête (`canCreateRfq`, `canSendRfq`,
 * `canManageRfq`, une ability par destinataire…) partagent la même lecture.
 *
 * **Requêtes HTTP seulement.** Le cache vit aussi longtemps que l'instance
 * `User` : un job, une commande ou un canal temps réel qui garderait un
 * utilisateur sous la main lirait une adhésion périmée. Les abilities ne sont
 * vérifiées que via `ctx.bouncer` ; ne pas s'en servir ailleurs. Dans une
 * même requête, une adhésion modifiée après une première vérification n'est
 * pas relue : aucun écran ne revérifie un droit après l'avoir changé (il
 * redirige, donc nouvelle requête).
 *
 * Module à part plutôt que dans `main.ts` : tout export de `main.ts` serait
 * enregistré comme ability. Pas dans `shared/helpers/` : ce n'est pas un
 * calcul pur mais une lecture en base mémorisée, testée via les abilities
 * (`tests/functional/membership_reads.spec.ts`).
 */
const membershipsByUser = new WeakMap<User, Map<number, Promise<OrganizationUser | null>>>()
const livingMembershipsByUser = new WeakMap<User, OrganizationUser[]>()

function membershipsOf(user: User): Map<number, Promise<OrganizationUser | null>> {
  const memberships =
    membershipsByUser.get(user) ?? new Map<number, Promise<OrganizationUser | null>>()
  membershipsByUser.set(user, memberships)
  return memberships
}

function readMembership(user: User, organizationId: number): Promise<OrganizationUser | null> {
  return OrganizationUser.query()
    .where('user_id', user.id)
    .where('organization_id', organizationId)
    .preload('role')
    .first()
}

/**
 * Adhésion de `user` à `organizationId`, rôle préchargé, `null` s'il n'en est
 * pas membre. La promesse est mise en cache : deux vérifications lancées en
 * parallèle ne font qu'une requête.
 */
export function cachedMembership(
  user: User,
  organizationId: number
): Promise<OrganizationUser | null> {
  const memberships = membershipsOf(user)
  const membership = memberships.get(organizationId) ?? readMembership(user, organizationId)
  memberships.set(organizationId, membership)
  return membership
}

/**
 * Amorce le cache avec des adhésions déjà chargées **avec leur rôle** (le
 * middleware Inertia lit toutes celles de l'utilisateur pour le sélecteur
 * d'organisation) : les abilities vérifiées ensuite sur ces organisations ne
 * relisent pas la base. Une adhésion absente de la liste (organisation
 * archivée…) reste lue à la demande.
 */
export function rememberMemberships(user: User, memberships: OrganizationUser[]): void {
  const cache = membershipsOf(user)
  memberships.forEach((membership) =>
    cache.set(membership.organizationId, Promise.resolve(membership))
  )
  livingMembershipsByUser.set(user, memberships)
}

/**
 * Liste complète passée à `rememberMemberships` (adhésions aux organisations
 * vivantes, `OrganizationContextService#membershipsFor`), `undefined` si
 * aucune n'a été retenue pour cette instance d'utilisateur : le middleware
 * Inertia la reprend plutôt que de la relire.
 */
export function rememberedMemberships(user: User): OrganizationUser[] | undefined {
  return livingMembershipsByUser.get(user)
}
