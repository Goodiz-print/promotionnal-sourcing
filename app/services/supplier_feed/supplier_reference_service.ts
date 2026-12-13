import { inject } from '@adonisjs/core'
import Category from '#models/category'
import Certification from '#models/certification'
import CategoryTranslation from '#models/category_translation'
import AttributeValue from '#models/attribute_value'
import MarkingTechnique from '#models/marking_technique'
import Supplier from '#models/supplier'
import SupplierTranslation from '#models/supplier_translation'
import SupplierReferencePrefixService from '#services/supplier_reference_prefix_service'
import ReferenceDataService from '#services/reference_data_service'
import ReferenceMatcher from '#shared/helpers/reference_matcher'
import SizeMatcher from '#shared/helpers/size_matcher'
import { MATERIAL_ATTRIBUTE_SLUG } from '#shared/types/certification'
import { SIZE_ATTRIBUTE_SLUG } from '#shared/types/supplier_feed'
import type {
  ReferenceEntry,
  SupplierFeedIdentity,
  SupplierFeedLocale,
  SupplierReferences,
} from '#shared/types/supplier_feed'

/** Catégorie d'accueil des produits dont la catégorie fournisseur n'est pas reconnue. */
export const FALLBACK_CATEGORY_SLUG = 'non-classe'

/** Couleur famille (N1) et nuance (N2, rattachée à sa famille par `parentValueId`). */
const COLOR_ATTRIBUTE_SLUGS = ['color', 'color-shade']

/** `bloc-notes` → `bloc notes` : le slug est aussi un libellé rapprochable. */
function slugLabel(slug: string): string {
  return slug.replace(/-/g, ' ')
}

/**
 * Référentiels et fiche fournisseur d'un import de flux : charge catégories,
 * couleurs, matières, tailles, techniques de marquage et labels de conformité
 * avec leurs synonymes, et
 * garantit l'existence du fournisseur et de la catégorie de repli.
 */
@inject()
export default class SupplierReferenceService {
  constructor(
    private referencePrefixes: SupplierReferencePrefixService,
    private referenceData: ReferenceDataService
  ) {}

  /**
   * Crée ou met à jour la fiche du flux. Le préfixe de référence interne n'est
   * posé qu'à la création : il reste figé ensuite, même si le nom change.
   */
  async upsertSupplier(
    identity: SupplierFeedIdentity,
    locale: SupplierFeedLocale
  ): Promise<Supplier> {
    const columns = { country: identity.country, website: identity.website, isActive: true }
    const existing = await Supplier.findBy('slug', identity.slug)
    const supplier = existing
      ? await existing.merge(columns).save()
      : await this.referencePrefixes.create(identity.name, { ...columns, slug: identity.slug })
    await SupplierTranslation.updateOrCreate(
      { supplierId: supplier.id, locale },
      { name: identity.name }
    )
    return supplier
  }

  /**
   * Charge les référentiels. Avec `createFallback: false` (dry-run), la
   * catégorie « Non classé » est seulement cherchée, jamais créée : rien n'est
   * écrit en base, et `fallbackCategoryId` vaut 0 si elle n'existe pas encore
   * (aucune catégorie réelle n'a l'id 0).
   */
  async load({
    createFallback = true,
  }: { createFallback?: boolean } = {}): Promise<SupplierReferences> {
    const fallbackCategoryId = createFallback
      ? await this.ensureFallbackCategory()
      : await this.findFallbackCategory()

    const categories = await Category.query()
      .select('id', 'slug', 'parentId', 'synonyms')
      .preload('translations', (query) => query.select('categoryId', 'name'))
    const depth = this.depths(categories)
    const categoryEntries: ReferenceEntry[] = categories
      .filter((category) => category.id !== fallbackCategoryId)
      .map((category) => ({
        id: category.id,
        labels: [
          slugLabel(category.slug),
          ...(category.synonyms ?? []),
          ...category.translations.map((translation) => translation.name),
        ],
        // Une sous-catégorie est plus précise que sa racine.
        priority: depth.get(category.id) ?? 0,
      }))

    const values = await AttributeValue.query()
      .select('id', 'slug', 'attributeId', 'parentValueId', 'synonyms')
      .whereHas('attribute', (query) =>
        query.whereIn('slug', [
          ...COLOR_ATTRIBUTE_SLUGS,
          MATERIAL_ATTRIBUTE_SLUG,
          SIZE_ATTRIBUTE_SLUG,
        ])
      )
      .preload('attribute', (query) => query.select('id', 'slug'))
      .preload('translations', (query) => query.select('attributeValueId', 'label'))
    const valueEntries = (attributeSlugs: string[]): ReferenceEntry[] =>
      values
        .filter((value) => attributeSlugs.includes(value.attribute.slug))
        .map((value) => ({
          id: value.id,
          labels: [
            slugLabel(value.slug),
            ...(value.synonyms ?? []),
            ...value.translations.map((translation) => translation.label),
          ],
          // Une nuance (« bleu marine ») est plus précise que sa famille.
          priority: value.parentValueId ? 1 : 0,
        }))

    const techniques = await MarkingTechnique.query()
      .select('id', 'slug', 'synonyms')
      .preload('translations', (query) => query.select('markingTechniqueId', 'name'))

    return {
      categories: new ReferenceMatcher(categoryEntries),
      colors: new ReferenceMatcher(valueEntries(COLOR_ATTRIBUTE_SLUGS)),
      materials: new ReferenceMatcher(valueEntries([MATERIAL_ATTRIBUTE_SLUG])),
      // Tailles rapprochées par égalité, pas par mots (« S » ≠ « XS »).
      sizes: new SizeMatcher(
        values
          .filter((value) => value.attribute.slug === SIZE_ATTRIBUTE_SLUG)
          .map((value) => ({
            id: value.id,
            slug: value.slug,
            labels: [
              ...(value.synonyms ?? []),
              ...value.translations.map((translation) => translation.label),
            ],
          }))
      ),
      techniques: new ReferenceMatcher(
        techniques.map((technique) => ({
          id: technique.id,
          labels: [
            slugLabel(technique.slug),
            ...(technique.synonyms ?? []),
            ...technique.translations.map((translation) => translation.name),
          ],
          priority: 0,
        }))
      ),
      certifications: await this.certificationMatcher(),
      fallbackCategoryId,
      values: new Map(
        values.map((value) => [
          value.id,
          { attributeId: value.attributeId, parentValueId: value.parentValueId, slug: value.slug },
        ])
      ),
    }
  }

  /** Labels de conformité rapprochables par slug, synonymes et noms traduits. */
  private async certificationMatcher(): Promise<ReferenceMatcher> {
    const certifications = await Certification.query()
      .select('id', 'slug', 'synonyms')
      .preload('translations', (query) => query.select('certificationId', 'name'))
    return new ReferenceMatcher(
      certifications.map((certification) => ({
        id: certification.id,
        labels: [
          slugLabel(certification.slug),
          ...(certification.synonyms ?? []),
          ...certification.translations.map((translation) => translation.name),
        ],
        priority: 0,
      }))
    )
  }

  private depths(categories: Category[]): Map<number, number> {
    const parent = new Map(categories.map((category) => [category.id, category.parentId]))
    const result = new Map<number, number>()
    for (const category of categories) {
      let depth = 0
      let current = category.parentId
      while (current !== null && current !== undefined && depth < 10) {
        depth++
        current = parent.get(current) ?? null
      }
      result.set(category.id, depth)
    }
    return result
  }

  /** Id de « Non classé » sans la créer ; 0 si elle n'existe pas encore. */
  private async findFallbackCategory(): Promise<number> {
    const category = await Category.findBy('slug', FALLBACK_CATEGORY_SLUG)
    return category?.id ?? 0
  }

  private async ensureFallbackCategory(): Promise<number> {
    const category = await Category.firstOrCreate(
      { slug: FALLBACK_CATEGORY_SLUG },
      { parentId: null, synonyms: [], position: 9999, sourceLocale: 'fr' }
    )
    await CategoryTranslation.firstOrCreate(
      { categoryId: category.id, locale: 'fr' },
      { name: 'Non classé', description: null }
    )
    // L'import tourne hors du process web : l'invalidation est publiée par les
    // compteurs de version, le web la voit en quelques secondes.
    this.referenceData.invalidate('categories', 'availableCategories')
    return category.id
  }
}
