<script setup lang="ts">
import { computed, type Component } from 'vue'
import {
  Building2,
  FileText,
  ClipboardList,
  ImageOff,
  Languages,
  Link2,
  MapPinOff,
  Package,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-vue-next'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { usePlatformPermissions } from '~/composables/use_platform_permissions'
import BaseStat from '~/components/base/base_stat.vue'
import type { AdminDashboardStats } from '#shared/types/admin'
import type { PlatformPermission } from '#shared/types/user'

/** Widget « compteurs » de l'accueil du back-office. */
defineProps<{ stats: AdminDashboardStats }>()

const { t, locale } = useI18n()
const { can } = usePlatformPermissions()

type Counter =
  | 'organizations'
  | 'users'
  | 'products'
  | 'rfqs'
  | 'pendingModeration'
  | 'pendingAgencyReviews'
  | 'pendingSupplierLinks'
  | 'productsMissingImage'
  | 'productsMissingTranslation'
  | 'productsMissingRequiredAttribute'
  | 'productsMissingOrigin'

/**
 * Compteurs du back-office : icône, et liste cible quand une page admin existe
 * (le lien n'est proposé qu'aux rôles qui ont le droit de la consulter).
 */
const COUNTERS: {
  key: Counter
  icon: Component
  route?:
    | 'admin.organizations.index'
    | 'admin.users.index'
    | 'admin.moderation.index'
    | 'admin.agency_reviews.index'
    | 'admin.supplier_links.index'
    | 'admin.products.index'
  /** Filtres ajoutés à la liste cible (query string). */
  query?: string
  permission?: PlatformPermission
  /** Compteur « à traiter » : montré seulement aux rôles qui ont `permission`. */
  gated?: boolean
}[] = [
  {
    key: 'organizations',
    icon: Building2,
    route: 'admin.organizations.index',
    permission: 'organizations.view',
  },
  { key: 'users', icon: Users, route: 'admin.users.index', permission: 'users.view' },
  { key: 'products', icon: Package },
  { key: 'rfqs', icon: FileText },
  {
    key: 'pendingModeration',
    icon: ShieldCheck,
    route: 'admin.moderation.index',
    permission: 'moderation.manage',
    gated: true,
  },
  {
    key: 'pendingAgencyReviews',
    icon: UserCheck,
    route: 'admin.agency_reviews.index',
    permission: 'moderation.manage',
    gated: true,
  },
  {
    key: 'pendingSupplierLinks',
    icon: Link2,
    route: 'admin.supplier_links.index',
    permission: 'organizations.manage',
    gated: true,
  },
  {
    key: 'productsMissingImage',
    icon: ImageOff,
    route: 'admin.products.index',
    query: 'visibility=published&quality=missing_image',
    permission: 'products.view',
    gated: true,
  },
  {
    key: 'productsMissingTranslation',
    icon: Languages,
    route: 'admin.products.index',
    query: 'visibility=published&quality=missing_translation',
    permission: 'products.view',
    gated: true,
  },
  {
    key: 'productsMissingRequiredAttribute',
    icon: ClipboardList,
    route: 'admin.products.index',
    query: 'visibility=published&quality=missing_required_attribute',
    permission: 'products.view',
    gated: true,
  },
  {
    key: 'productsMissingOrigin',
    icon: MapPinOff,
    route: 'admin.products.index',
    query: 'visibility=published&quality=missing_origin',
    permission: 'products.view',
    gated: true,
  },
]

/** Les compteurs « à traiter » (modération, revue des agences, rattachements) ne sont montrés qu'aux rôles qui peuvent la traiter. */
const counters = computed(() =>
  COUNTERS.filter((counter) => !counter.gated || (counter.permission && can(counter.permission)))
)

/** Lien du compteur : liste cible (et ses filtres) si le rôle peut la consulter. */
function counterHref(counter: (typeof COUNTERS)[number]): string | undefined {
  if (!counter.route || !counter.permission || !can(counter.permission)) return undefined
  const url = urlFor(counter.route, { locale: locale.value })
  return counter.query ? `${url}?${counter.query}` : url
}
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <BaseStat
      v-for="counter in counters"
      :key="counter.key"
      :data-testid="`counter-${counter.key}`"
      :label="t(`admin.dashboard.counters.${counter.key}`)"
      :value="stats[counter.key] ?? 0"
      :icon="counter.icon"
      :href="counterHref(counter)"
      :hint="
        counter.key === 'organizations'
          ? t('admin.dashboard.archived', { count: stats.archivedOrganizations })
          : undefined
      "
    />
  </div>
</template>
