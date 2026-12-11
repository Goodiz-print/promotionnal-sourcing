import { readFileSync } from 'node:fs'
import type { SpecSnapshot } from '#shared/types/catalogue_spec'

/**
 * Instantanés JSON des classeurs du référentiel, produits par
 * `scripts/catalogue/export_spec.py`. L'application et les tests ne lisent que
 * ces fichiers, jamais les `.xlsx`.
 */
export const SPEC_SNAPSHOT_NAMES = [
  'common_filters',
  'category_filters',
  'common_fields',
  'category_fields',
  'color_families',
  'color_shades',
  'materials',
  'marking_techniques',
  'certifications',
] as const
export type SpecSnapshotName = (typeof SPEC_SNAPSHOT_NAMES)[number]

/** Lit un instantané (fichier voisin de ce module, copié tel quel dans le build). */
export function loadSpecSnapshot(name: SpecSnapshotName): SpecSnapshot {
  const file = new URL(`./${name}.json`, import.meta.url)
  return JSON.parse(readFileSync(file, 'utf8')) as SpecSnapshot
}
