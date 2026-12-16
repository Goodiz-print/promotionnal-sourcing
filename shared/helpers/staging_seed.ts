import { SUPPLIER_FEED_KEYS, type SupplierFeedKey } from '#shared/types/supplier_feed'
import type {
  StagingSeedCatalogue,
  StagingSeedInput,
  StagingSeedOptions,
  StagingSeedParseResult,
  StagingSeedStep,
} from '#shared/types/staging_seed'
import { parseSupplierKeyList } from '#shared/helpers/supplier_feed'

const SUPPLIER_CHOICES = ['all', ...SUPPLIER_FEED_KEYS].join(', ')

/** `full`, `limit:<n>` (entier positif) ou `none` ; `null` sinon. */
export function parseStagingSeedCatalogue(value: string): StagingSeedCatalogue | null {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'full' || normalized === 'none') return { mode: normalized }
  const match = /^limit:([1-9]\d*)$/.exec(normalized)
  return match ? { mode: 'limit', limit: Number(match[1]) } : null
}

/** `all` ou une clé de fournisseur connue (casse et espaces ignorés) ; `null` sinon. */
export function parseStagingSeedSupplier(value: string): StagingSeedOptions['supplier'] | null {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'all') return 'all'
  const isKey = (SUPPLIER_FEED_KEYS as readonly string[]).includes(normalized)
  return isKey ? (normalized as SupplierFeedKey) : null
}

/** Erreurs de la liste d'exclusion : clés inconnues, ou exclusion sans `all`. */
function exceptErrors(supplier: string | null, unknown: string[], hasKeys: boolean): string[] {
  const errors =
    unknown.length > 0 ? [`--except : fournisseur(s) inconnu(s) : ${unknown.join(', ')}`] : []
  const needsAll = hasKeys && supplier !== null && supplier !== 'all'
  return needsAll ? [...errors, '--except ne s’utilise qu’avec --supplier=all'] : errors
}

/**
 * Valide les options de `staging:seed` avant toute étape : une faute de frappe
 * ne doit pas être découverte après une heure de seed.
 */
export function parseStagingSeedOptions(input: StagingSeedInput): StagingSeedParseResult {
  const catalogue = parseStagingSeedCatalogue(input.catalogue)
  const supplier = parseStagingSeedSupplier(input.supplier)
  const except = parseSupplierKeyList(input.except)
  const errors = [
    ...(catalogue ? [] : [`--catalogue : full, limit:<n> ou none (reçu « ${input.catalogue} »)`]),
    ...(supplier ? [] : [`--supplier : ${SUPPLIER_CHOICES} (reçu « ${input.supplier} »)`]),
    ...exceptErrors(supplier, except.unknown, except.keys.length > 0),
  ]
  if (errors.length > 0 || !catalogue || !supplier) return { options: null, errors }
  return {
    options: { catalogue, supplier, except: except.keys, skipDemo: input.skipDemo },
    errors: [],
  }
}

/** Arguments de `supplier:import` ; `null` sans import (`--catalogue=none`). */
function importStep(options: StagingSeedOptions): StagingSeedStep | null {
  if (options.catalogue.mode === 'none') return null
  const size = options.catalogue.mode === 'full' ? '--full' : `--limit=${options.catalogue.limit}`
  const except = options.except.length > 0 ? [`--except=${options.except.join(',')}`] : []
  return { command: 'supplier:import', args: [options.supplier, ...except, size, '--force'] }
}

/**
 * Étapes du seed du staging, dans l'ordre : démo (sauf `skipDemo`), import des
 * catalogues (sauf `none`), comptes de test (rattache les fiches importées),
 * visibilité publique, puis réindexation (le rattachement ne passe pas par la queue).
 */
export function buildStagingSeedSteps(options: StagingSeedOptions): StagingSeedStep[] {
  const demo: StagingSeedStep = {
    command: 'db:seed',
    args: ['--files=database/seeders/main_seeder'],
  }
  const steps: (StagingSeedStep | null)[] = [
    options.skipDemo ? null : demo,
    importStep(options),
    { command: 'db:seed', args: ['--files=database/seeders/staging_account_seeder'] },
    { command: 'product:refresh-visibility', args: [] },
    { command: 'search:reindex', args: [] },
    { command: 'search:reindex-admin', args: [] },
  ]
  return steps.filter((step): step is StagingSeedStep => step !== null)
}

/** Ligne de commande d'une étape, pour les journaux : `node ace <commande> <args>`. */
export function formatStagingSeedStep(step: StagingSeedStep): string {
  return ['node ace', step.command, ...step.args].join(' ')
}

/**
 * Garde-fou : hors production (dev local, tests), toujours permis ; en
 * production, seulement si l'URL de l'application désigne le staging.
 */
export function isStagingSeedAllowed(inProduction: boolean, appUrl: string | undefined): boolean {
  return !inProduction || (appUrl ?? '').toLowerCase().includes('staging')
}
