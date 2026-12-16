import type { SupplierFeedKey } from '#shared/types/supplier_feed'

/** Taille de l'import des catalogues fournisseurs du seed du staging. */
export type StagingSeedCatalogue =
  { mode: 'full' } | { mode: 'limit'; limit: number } | { mode: 'none' }

/** Options brutes de `node ace staging:seed`, telles que saisies. */
export interface StagingSeedInput {
  catalogue: string
  supplier: string
  except: string
  skipDemo: boolean
}

/** Options validées du seed du staging. */
export interface StagingSeedOptions {
  catalogue: StagingSeedCatalogue
  /** `all` ou la clé d'un seul fournisseur. */
  supplier: 'all' | SupplierFeedKey
  /** Avec `all` : fournisseurs à ne pas importer. */
  except: SupplierFeedKey[]
  skipDemo: boolean
}

/** Résultat de la validation : les options, ou la liste des erreurs. */
export type StagingSeedParseResult =
  { options: StagingSeedOptions; errors: [] } | { options: null; errors: string[] }

/** Une étape du seed : une commande ace et ses arguments. */
export interface StagingSeedStep {
  command: string
  args: string[]
}
