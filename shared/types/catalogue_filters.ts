import type { AttributeDataType, AttributeFilterMode } from './attribute.js'
import type {
  CategoryAttributeType,
  CategoryFacetBarType,
  CategoryFacetType,
  CategoryType,
} from './category.js'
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

/** Attribut « matière » : une seule liste fermée pour tout le catalogue. */
export const MATERIAL_ATTRIBUTE_SLUG = 'material'

/** Filtres communs à tout le catalogue, quelle que soit la catégorie. */
export const COMMON_FILTER_KEYS = [
  'category',
  'origin',
  'color',
  'material',
  'price',
  'moq',
  'eco',
  'supplier',
  'certifications',
  'newOnly',
  'stock',
] as const

export type CommonFilterKey = (typeof COMMON_FILTER_KEYS)[number]

/**
 * Où un filtre commun se range dans la barre : affiché d'emblée (`default`),
 * sous « plus de filtres » (`more`), ou pas du tout (`hidden`).
 */
export const COMMON_FILTER_VISIBILITIES = ['default', 'more', 'hidden'] as const

export type CommonFilterVisibility = (typeof COMMON_FILTER_VISIBILITIES)[number]

/** Un filtre commun du registre : sa place, et les attributs du référentiel qu'il lit. */
export interface CommonFilterDefinition {
  key: CommonFilterKey
  visibility: CommonFilterVisibility
  /** Slugs des attributs portés par ce filtre (vide : le filtre ne lit pas d'attribut). */
  attributeSlugs: readonly string[]
}

/**
 * Registre des filtres communs : **l'ordre du tableau est l'ordre d'affichage**
 * (classeur « Filtres communs »), `visibility` range chaque filtre. C'est aussi
 * la seule déclaration des slugs d'attributs communs (couleur, nuance, matière).
 * La barre acheteur (`inertia/components/catalogue_filters.vue`) se construit
 * dessus, puis ajoute les filtres de la catégorie.
 */
export const COMMON_FILTER_REGISTRY: readonly CommonFilterDefinition[] = [
  { key: 'category', visibility: 'default', attributeSlugs: [] },
  { key: 'origin', visibility: 'default', attributeSlugs: [] },
  {
    key: 'color',
    visibility: 'default',
    attributeSlugs: [COLOR_ATTRIBUTE_SLUG, COLOR_SHADE_ATTRIBUTE_SLUG],
  },
  { key: 'material', visibility: 'default', attributeSlugs: [MATERIAL_ATTRIBUTE_SLUG] },
  { key: 'price', visibility: 'default', attributeSlugs: [] },
  { key: 'moq', visibility: 'default', attributeSlugs: [] },
  { key: 'eco', visibility: 'default', attributeSlugs: [] },
  { key: 'supplier', visibility: 'default', attributeSlugs: [] },
  { key: 'certifications', visibility: 'more', attributeSlugs: [] },
  { key: 'newOnly', visibility: 'more', attributeSlugs: [] },
  // Stock : masqué tant que la donnée n'est pas fiable (#325).
  { key: 'stock', visibility: 'hidden', attributeSlugs: [] },
]

/**
 * Slugs des attributs communs à tout le catalogue, dans l'ordre d'affichage :
 * couleur (famille puis nuance) et matière. Lus dans le registre.
 */
export const COMMON_FILTER_ATTRIBUTE_SLUGS: readonly string[] = COMMON_FILTER_REGISTRY.flatMap(
  (filter) => filter.attributeSlugs
)

/** Attributs de la barre répartis entre filtres communs et bloc de la catégorie. */
export interface CatalogueBarLayout {
  /** Attributs communs présents (couleur, nuance, matière), par slug. */
  common: Record<string, CategoryFacetType>
  /** Filtres de la catégorie « affichés par défaut », dans l'ordre reçu. */
  categoryDefault: CategoryFacetType[]
  /** Filtres de la catégorie rangés sous « plus de filtres ». */
  categoryMore: CategoryFacetType[]
}

/**
 * Ce que les filtres communs de la barre lisent pour s'afficher : les facettes
 * reçues par la page, et les attributs communs déjà dédoublonnés.
 */
export interface CatalogueBarFacets {
  categories: CategoryType[]
  categoryFacet?: CategoryFacetCountsType
  /** Attributs communs présents (couleur, nuance, matière), par slug. */
  attributes: Record<string, CategoryFacetType>
  /** Faux : compteurs des attributs communs indisponibles (moteur éteint). */
  hasAttributeCounts: boolean
  certificationFacet: CertificationFacetBarType
  supplierFacet?: SupplierFacetBarType
  numericFacets: CatalogueNumericFacetsType
  enumFacets?: CatalogueEnumFacetsType
}

/** Une sous-catégorie de l'arbre de la barre. */
export interface CategoryTreeLeaf {
  id: number
  label: string
  /** Nombre de produits ; `null` sans compteurs. */
  count: number | null
}

/** Une catégorie de premier niveau de l'arbre de la barre, avec ses sous-catégories. */
export interface CategoryTreeBranch extends CategoryTreeLeaf {
  children: CategoryTreeLeaf[]
}

/** Ce que l'arbre de la barre lit pour se construire. */
export interface CategoryTreeInput {
  categories: readonly CategoryType[]
  counts?: CategoryFacetCountsType
  selectedId: number | null
}

/** Ce qu'il faut savoir d'une option de facette pour décider de l'afficher. */
export interface FacetOptionState {
  count: number | null
  selected: boolean
  hasCounts: boolean
}

/**
 * Contrôle d'un filtre de catégorie, selon le type de son attribut : case
 * « Oui » (`flag`), champs min et max (`bounds`), cases à cocher (`options`).
 */
export type FacetControl = 'flag' | 'bounds' | 'options'

/** Intervalle libre saisi dans deux champs min et max (`null` = borne ouverte). */
export interface NumericBounds {
  min: number | null
  max: number | null
}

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
