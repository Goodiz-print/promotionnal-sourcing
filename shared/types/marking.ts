import type { ContentLocale } from './i18n.js'

/**
 * Technique de marquage (écart 2) sérialisée pour le frontend. Référentiel fermé
 * (~18 canoniques) ; `name` est déjà résolu dans la locale active par le
 * transformer. Donnée de fiche (positions et grille de marquage) : ce n'est plus
 * un filtre du catalogue (ADR 0009). Déclaré en `type` — contrainte props Inertia.
 */
export type MarkingTechniqueType = {
  id: number
  slug: string
  name: string | null
  /** Famille de procédé (impression, transfert, gravure, broderie…). */
  family: string
}

/** Donnée de référence d'une technique (seed) : libellé bilingue + synonymes d'import. */
export interface MarkingTechniqueSeed {
  slug: string
  family: string
  names: Partial<Record<ContentLocale, string>>
  synonyms: string[]
}

// ─────────────────────────────────────────────────────────────────────────────
// Administration des techniques de marquage (#165)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Familles de techniques de marquage (regroupement pour l'UI).
 */
export const MARKING_TECHNIQUE_FAMILIES = [
  'print',
  'transfer',
  'engraving',
  'embroidery',
  'relief',
  'special',
] as const

export type MarkingTechniqueFamily = (typeof MARKING_TECHNIQUE_FAMILIES)[number]

/**
 * Technique de marquage dans la liste d'administration : nom résolu, famille,
 * nombre de produits qui l'utilisent.
 */
export type MarkingTechniqueAdminType = {
  id: number
  slug: string
  name: string | null
  family: string
  /** Nombre de produits qui utilisent cette technique (suppression refusée si > 0). */
  productsCount: number
}

/**
 * Technique de marquage exposée au formulaire d'édition : traductions par
 * langue de contenu (toutes), slug, famille, synonymes. La langue source est
 * déduite des traductions is_auto = false (pas de colonne sourceLocale sur
 * marking_techniques).
 */
export type MarkingTechniqueEditType = {
  id: number
  slug: string
  family: string
  synonyms: string[]
  /** Langue source déduite de la première traduction non automatique. */
  sourceLocale: ContentLocale
  translations: Record<ContentLocale, { name: string; isAuto: boolean }>
}

/**
 * Création d'une technique de marquage (administration, #165). Le slug est
 * figé ensuite. Seule la traduction de `sourceLocale` est requise.
 */
export interface CreateMarkingTechniqueData {
  slug: string
  family: string
  synonyms?: string[]
  sourceLocale: ContentLocale
  translations: Partial<Record<ContentLocale, { name: string }>>
}

/**
 * Mise à jour partielle d'une technique de marquage. Le slug est figé.
 */
export interface UpdateMarkingTechniqueData {
  family?: string
  synonyms?: string[]
  sourceLocale?: ContentLocale
  translations?: Partial<Record<ContentLocale, { name?: string }>>
}

/**
 * Technique possible sur une position de marquage (écart 2), résolue dans la
 * locale active : libellé de technique + nombre de couleurs max + frais
 * techniques (setup, décimal sérialisé en chaîne par Lucid).
 */
export type ProductMarkingPositionTechniqueType = {
  id: number
  markingTechniqueId: number
  techniqueSlug: string
  techniqueName: string | null
  techniqueFamily: string
  maxColors: number | null
  defaultSetupCharge: string | null
}

/**
 * Zone de marquage d'un produit (écart 2) : nom, dimensions max imprimables,
 * gabarit (document du produit de type `marking_template`) et techniques
 * possibles. `position` donne l'ordre d'affichage.
 */
export type ProductMarkingPositionType = {
  id: number
  name: string
  maxWidthMm: number | null
  maxHeightMm: number | null
  templateDocumentId: number | null
  /** Photo de la zone (lot 4c), `null` sans photo ou hors fiche publique. */
  imageUrl: string | null
  /** Gabarit PDF de la zone (lot 4c), `null` sans gabarit ou hors fiche publique. */
  templateUrl: string | null
  position: number
  techniques: ProductMarkingPositionTechniqueType[]
}

/**
 * Palier de la grille de prix de marquage (écart 2) : à partir de `minQuantity`
 * pièces, le marquage dans cette technique coûte `unitPrice` par pièce. Décimal
 * sérialisé en chaîne par Lucid. Technique résolue dans la locale active.
 */
export type ProductMarkingPriceTierType = {
  id: number
  markingTechniqueId: number
  techniqueSlug: string
  techniqueName: string | null
  minQuantity: number
  unitPrice: string
  currency: string
}

/**
 * Technique saisie sur une position (écart 2). `markingTechniqueId` doit
 * référencer une technique existante (contrôlé par le service).
 */
export interface ProductMarkingPositionTechniqueInput {
  markingTechniqueId: number
  maxColors?: number | null
  defaultSetupCharge?: number | null
  /**
   * Technique proposée par défaut sur la position (flux fournisseur), une seule
   * par position. Absent sur **toutes** les techniques de la position (saisie
   * au formulaire) : la technique par défaut déjà connue est conservée.
   */
  isDefault?: boolean
}

/**
 * Position de marquage saisie (écart 2). `templateDocumentId` doit pointer un
 * document du produit de type `marking_template` (contrôlé par le service).
 * L'ordre du tableau donne la `position`.
 *
 * Photo (lot 4c) : renseignée par l'import seulement, jamais par le formulaire.
 * `imageStorageObjectId` absent = photo de la position de même nom conservée.
 */
export interface ProductMarkingPositionInput {
  name: string
  maxWidthMm?: number | null
  maxHeightMm?: number | null
  templateDocumentId?: number | null
  imageStorageObjectId?: number | null
  imageSourceUrl?: string | null
  techniques?: ProductMarkingPositionTechniqueInput[]
}

/** Photo d'une zone de marquage : copie Cellar et URL d'origine dans le flux. */
export interface MarkingPositionImage {
  imageStorageObjectId: number | null
  imageSourceUrl: string | null
}

/** État d'une position avant sa réécriture (retrouvée ensuite par son nom). */
export interface PreviousMarkingPosition {
  name: string
  defaultTechniqueId: number | null
  image: MarkingPositionImage
}

/**
 * Palier de prix de marquage saisi (écart 2). `markingTechniqueId` doit
 * référencer une technique existante ; la devise est reprise du produit.
 */
export interface ProductMarkingPriceTierInput {
  markingTechniqueId: number
  minQuantity: number
  unitPrice: number
}
