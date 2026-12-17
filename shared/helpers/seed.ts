import type { ProductAttributesInput, ProductScalarAttributeInput } from '#shared/types/product'
import type {
  DemoAttributeCatalog,
  DemoProductAttributes,
  DemoScalarValue,
} from '#shared/types/seed'

/** Mot de passe des comptes de démo hors production (dev, tests). */
export const DEV_DEMO_PASSWORD = 'password'

/** Longueur minimale du mot de passe des comptes de démo en production (staging). */
export const MIN_DEMO_PASSWORD_LENGTH = 12

/**
 * Mot de passe des comptes de démo et de test. Hors production : la valeur
 * configurée, sinon `password`. En production (le staging tourne avec
 * `NODE_ENV=production`), seulement une valeur configurée assez longue, sinon
 * `null` : l'appelant refuse alors de créer un admin « password » sur une URL
 * publique.
 */
export function resolveDemoPassword(
  configured: string | undefined,
  inProduction: boolean
): string | null {
  const value = configured?.trim() ?? ''
  if (!inProduction) return value || DEV_DEMO_PASSWORD
  return value.length >= MIN_DEMO_PASSWORD_LENGTH ? value : null
}

/**
 * Saisie scalaire d'une valeur de démo, rangée dans le champ de son type JS.
 * Un type qui ne correspond pas à celui de l'attribut est ignoré à l'écriture
 * (`ProductAttributeService` lit le champ du type de l'attribut).
 */
export function demoScalarInput(
  attributeId: number,
  value: DemoScalarValue
): ProductScalarAttributeInput {
  if (typeof value === 'number') return { attributeId, valueNumber: value }
  if (typeof value === 'boolean') return { attributeId, valueBoolean: value }
  return { attributeId, valueString: value }
}

/**
 * Saisie d'attributs d'une fiche de démo (slugs → identifiants), prête pour
 * `ProductAttributeService.replaceManual`. Un attribut ou une valeur absent du
 * référentiel est ignoré.
 */
export function demoAttributesInput(
  seed: DemoProductAttributes,
  catalog: DemoAttributeCatalog
): ProductAttributesInput {
  const attributeIds = new Map(
    catalog.attributes.map((attribute) => [attribute.slug, attribute.id])
  )
  const valueIds = Object.entries(seed.facets).flatMap(([attributeSlug, valueSlug]) => {
    const attributeId = attributeIds.get(attributeSlug)
    const value = catalog.values.find(
      (candidate) => candidate.attributeId === attributeId && candidate.slug === valueSlug
    )
    return value ? [value.id] : []
  })
  const scalars = Object.entries(seed.scalars ?? {}).flatMap(([attributeSlug, value]) => {
    const attributeId = attributeIds.get(attributeSlug)
    return attributeId === undefined ? [] : [demoScalarInput(attributeId, value)]
  })
  return { valueIds, scalars }
}
