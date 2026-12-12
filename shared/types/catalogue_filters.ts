import type { AttributeDataType, AttributeFilterMode } from './attribute.js'
import type { CategoryAttributeType, CategoryFacetBarType } from './category.js'
import type { CertificationFacetBarType } from './certification.js'
import type { CatalogueEnumFacetsType, CatalogueNumericFacetsType } from './product.js'
import type { SupplierFacetBarType } from './supplier.js'

/**
 * Filtres du catalogue : traduction unique des filtres de l'URL vers le moteur
 * de recherche et vers PostgreSQL (ADR 0009, `docs/catalogue-filters.md`).
 */

/** Attribut « couleur — famille » (N1) du référentiel. */
export const COLOR_ATTRIBUTE_SLUG = 'color'

/** Attribut « couleur — nuance » (N2) : chaque nuance pointe vers sa famille. */
export const COLOR_SHADE_ATTRIBUTE_SLUG = 'color-shade'

/** Ce que la traduction des filtres lit d'un attribut du référentiel. */
export interface FilterAttribute {
  id: number
  slug: string
  type: AttributeDataType
  filterMode: AttributeFilterMode
}

/** Ce que la traduction des filtres lit d'une valeur d'attribut. */
export interface FilterAttributeValue {
  id: number
  attributeId: number
  /** Famille (N1) d'une nuance de couleur (N2), sinon `null`. */
  parentValueId: number | null
}

/** Ce que la traduction des filtres lit d'une catégorie. */
export interface FilterCategory {
  id: number
  parentId: number | null
}

/**
 * Référentiel lu par la traduction des filtres, indexé par identifiant. Les jeux
 * du cache des données de référence (`ReferenceDataService`) s'y prêtent tels
 * quels : aucune copie par requête.
 */
export interface CatalogueFilterReferential {
  attributes: ReadonlyMap<number, FilterAttribute>
  values: ReadonlyMap<number, FilterAttributeValue>
  categories: ReadonlyMap<number, FilterCategory>
}

/**
 * Valeurs cochées d'un même attribut : combinées en OU (`any`, le produit porte
 * l'une d'elles) ou en ET (`all`, il les porte toutes).
 */
export interface AttributeValueGroup {
  slug: string
  mode: AttributeFilterMode
  valueIds: number[]
}

/**
 * Couleurs cochées : familles et nuances forment **un seul** groupe en OU. Une
 * famille cochée retient aussi les produits qui ne portent qu'une de ses nuances.
 */
export interface ColorFilterGroup {
  familyIds: number[]
  shadeIds: number[]
}

/** Filtres d'attributs regroupés à partir du référentiel (`groupAttributeFilters`). */
export interface CatalogueFilterGroups {
  /** Un groupe par attribut, hors couleur. */
  values: AttributeValueGroup[]
  color: ColorFilterGroup | null
  /** Valeurs absentes du référentiel : chacune reste une contrainte à part, en ET. */
  unknownValueIds: number[]
  /** Slugs des attributs oui / non cochés. */
  flagSlugs: string[]
}

/**
 * Facette dont on compte les valeurs. Une facette en OU est comptée **sans** sa
 * propre sélection : c'est elle qu'on retire du filtre du moteur.
 */
export type CatalogueFacetKey =
  'category' | 'origin' | 'price' | 'moq' | 'supplier' | 'color' | `attribute:${string}`

/** Ce dont la traduction des filtres a besoin en plus des filtres eux-mêmes. */
export interface CatalogueFilterContext {
  referential: CatalogueFilterReferential
  /** Début de la fenêtre « Nouveautés », en timestamp Unix (secondes). */
  newProductsSince: number
}

/** Un appel de comptage au moteur : les champs demandés, la facette retirée du filtre. */
export interface FacetCountCall {
  excluded: CatalogueFacetKey | null
  fields: string[]
}

/** Facette à compter : sa clé, ses champs d'index, et si elle porte une sélection en OU. */
export interface CountedFacet {
  key: CatalogueFacetKey | null
  fields: string[]
  /** Vrai : la facette est en OU et filtrée, elle se compte à part, sans sa sélection. */
  hasOwnSelection: boolean
}

/**
 * Ce que la mise en forme d'une barre de filtres lit d'un attribut résolu : un
 * attribut de catégorie (`CatalogueFacetsService`) ou un attribut commun.
 */
export type FacetAttributeSource = Pick<
  CategoryAttributeType,
  | 'attributeId'
  | 'slug'
  | 'name'
  | 'type'
  | 'unit'
  | 'position'
  | 'isDefaultVisible'
  | 'isMultiple'
  | 'filterMode'
  | 'values'
  | 'ranges'
>

/** Attributs filtrables de la barre du catalogue, avant comptage. */
export interface CatalogueBarAttributes {
  /** Ceux de la catégorie choisie (vide sans catégorie). */
  category: CategoryAttributeType[]
  /** Couleur (familles, nuances) et matière. */
  common: FacetAttributeSource[]
}

/**
 * Slugs des attributs communs à tout le catalogue, dans l'ordre d'affichage :
 * couleur (famille puis nuance) et matière.
 */
export const COMMON_FILTER_ATTRIBUTE_SLUGS: readonly string[] = [
  COLOR_ATTRIBUTE_SLUG,
  COLOR_SHADE_ATTRIBUTE_SLUG,
  'material',
]

/**
 * Compteurs de catégorie : nombre de produits par catégorie, une catégorie
 * parente comptant aussi ceux de ses sous-catégories. Déclaré en `type`
 * (contrainte props Inertia).
 */
export type CategoryFacetCountsType = {
  counts: Record<string, number>
  hasCounts: boolean
}

/**
 * Toutes les facettes du catalogue pour des filtres donnés, compteurs compris
 * (`CatalogueFacetCountService`). Déclaré en `type` (contrainte props Inertia).
 */
export type CatalogueFacetsType = {
  /** Compteurs de l'arbre des catégories. */
  categoryFacet: CategoryFacetCountsType
  /** Filtres propres à la catégorie choisie (vide sans catégorie). */
  facetBar: CategoryFacetBarType
  /** Couleur (familles, nuances) et matière : communs à tout le catalogue. */
  commonFacetBar: CategoryFacetBarType
  certificationFacet: CertificationFacetBarType
  supplierFacet: SupplierFacetBarType
  numericFacets: CatalogueNumericFacetsType
  enumFacets: CatalogueEnumFacetsType
}
