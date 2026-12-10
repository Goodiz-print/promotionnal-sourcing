import { inject } from '@adonisjs/core'
import Category from '#models/category'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import Certification from '#models/certification'
import MarkingTechnique from '#models/marking_technique'
import type Product from '#models/product'
import type ProductAttribute from '#models/product_attribute'
import type ProductVariantAttribute from '#models/product_variant_attribute'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import { freezeSharedModel, indexById, productReferenceIds } from '#shared/helpers/reference_data'
import { REFERENCE_DATA_MIN_RELOAD_MS, type ReferenceDataKind } from '#shared/types/reference_data'

/**
 * Données de référence du catalogue (#338) — catégories, attributs, valeurs
 * d'attribut, certifications et techniques de marquage, **traductions
 * comprises** — lues depuis `ReferenceDataCache` (mémoire du process, durée de
 * vie courte). Chaque jeu est indexé par identifiant ; l'ordre d'insertion de
 * la `Map` est l'ordre d'affichage (slug pour les certifications et les
 * techniques).
 *
 * Les traductions de toutes les langues sont gardées : la locale est résolue au
 * rendu (transformers, `resolveTranslation`), avec les mêmes replis qu'avant.
 *
 * Les instances renvoyées sont **partagées** entre les requêtes : lecture seule.
 * Une écriture passe par le service admin du domaine, qui recharge le modèle
 * puis appelle `invalidate`.
 */
/** Index par identifiant d'un jeu partagé entre requêtes, `$extras` figés. */
function indexShared<T extends { id: number; $extras: object; translations: readonly unknown[] }>(
  rows: readonly T[]
): Map<number, T> {
  return indexById(rows.map(freezeSharedModel))
}

@inject()
export default class ReferenceDataService {
  constructor(private cache: ReferenceDataCache) {}

  /** Catégories (tous niveaux) avec leurs traductions. `ids` : à trouver, sinon on recharge. */
  categories(ids: readonly number[] = []): Promise<Map<number, Category>> {
    return this.including('categories', ids, async () =>
      indexShared(await Category.query().preload('translations').orderBy('id'))
    )
  }

  /** Attributs avec leurs traductions. */
  attributes(ids: readonly number[] = []): Promise<Map<number, Attribute>> {
    return this.including('attributes', ids, async () =>
      indexShared(await Attribute.query().preload('translations').orderBy('id'))
    )
  }

  /** Valeurs d'attribut avec leurs traductions. */
  attributeValues(ids: readonly number[] = []): Promise<Map<number, AttributeValue>> {
    return this.including('attributeValues', ids, async () =>
      indexShared(await AttributeValue.query().preload('translations').orderBy('id'))
    )
  }

  /** Labels de conformité avec leurs traductions, par slug. */
  certifications(ids: readonly number[] = []): Promise<Map<number, Certification>> {
    return this.including('certifications', ids, async () =>
      indexShared(await Certification.query().preload('translations').orderBy('slug'))
    )
  }

  /** Techniques de marquage avec leurs traductions, par slug. */
  markingTechniques(ids: readonly number[] = []): Promise<Map<number, MarkingTechnique>> {
    return this.including('markingTechniques', ids, async () =>
      indexShared(await MarkingTechnique.query().preload('translations').orderBy('slug'))
    )
  }

  /**
   * Résultat d'une requête qui ne dépend que des données de référence et du
   * catalogue (ex. catégories ayant un produit actif), gardé jusqu'à expiration.
   */
  remember<T>(kind: ReferenceDataKind, loader: () => Promise<T>): Promise<T> {
    return this.cache.remember(kind, loader)
  }

  /** Oublie les jeux donnés (tous si aucun), dans **ce** process uniquement. */
  invalidate(...kinds: ReferenceDataKind[]): void {
    this.cache.invalidate(...kinds)
  }

  /**
   * Fiche produit : rattache catégorie, attributs, valeurs, certifications et
   * techniques de marquage depuis le cache, à la place des `preload` imbriqués
   * (`ProductCatalogueService.findBySlug` ne précharge que les liens). Les
   * transformers lisent ensuite les relations comme avant.
   */
  async attachToProduct(product: Product): Promise<void> {
    const ids = productReferenceIds(product)
    const [categories, attributes, values, certifications, techniques] = await Promise.all([
      this.categories(ids.categoryIds),
      this.attributes(ids.attributeIds),
      this.attributeValues(ids.attributeValueIds),
      this.certifications(ids.certificationIds),
      this.markingTechniques(ids.markingTechniqueIds),
    ])

    product.$setRelated('category', categories.get(product.categoryId) ?? null)
    this.attachAttributes(product, attributes, values)
    // Les lignes du produit sont gardées (pivot `$extras` compris) : seules les
    // traductions viennent du cache.
    product.certifications.forEach((label) => {
      const cached = certifications.get(label.id)
      if (cached) label.$setRelated('translations', cached.translations)
    })
    this.attachTechniques(product, techniques)
  }

  /** Étape d'orchestration (relations Lucid) : attributs du produit et de ses variantes. */
  private attachAttributes(
    product: Product,
    attributes: Map<number, Attribute>,
    values: Map<number, AttributeValue>
  ): void {
    const links = [
      ...product.productAttributes,
      ...product.variants.flatMap((variant) => variant.attributes),
    ]
    links.forEach((link) => this.attachAttribute(link, attributes, values))
  }

  /** Étape d'orchestration (relations Lucid) : techniques des positions et de la grille de prix. */
  private attachTechniques(product: Product, techniques: Map<number, MarkingTechnique>): void {
    const links = [
      ...product.markingPositions.flatMap((position) => position.techniques),
      ...product.markingPriceTiers,
    ]
    links.forEach((link) =>
      link.$setRelated('technique', techniques.get(link.markingTechniqueId) ?? null)
    )
  }

  /** Étape d'orchestration (relations Lucid) : attribut et valeur d'un lien produit/variante. */
  private attachAttribute(
    link: ProductAttribute | ProductVariantAttribute,
    attributes: Map<number, Attribute>,
    values: Map<number, AttributeValue>
  ): void {
    link.$setRelated('attribute', attributes.get(link.attributeId) ?? null)
    const value = link.attributeValueId === null ? undefined : values.get(link.attributeValueId)
    link.$setRelated('attributeValue', value ?? null)
  }

  /**
   * Jeu `kind` depuis le cache. Un identifiant absent (entité créée sur une
   * autre instance depuis le chargement) force un rechargement, **au plus une
   * fois par `REFERENCE_DATA_MIN_RELOAD_MS`** : un identifiant qui reste
   * introuvable ne relit pas la base à chaque requête.
   */
  private async including<T>(
    kind: ReferenceDataKind,
    ids: readonly number[],
    load: () => Promise<Map<number, T>>
  ): Promise<Map<number, T>> {
    const cached = await this.cache.remember(kind, load)
    if (ids.every((id) => cached.has(id))) return cached
    if (!this.cache.invalidateIfOlderThan(kind, REFERENCE_DATA_MIN_RELOAD_MS)) return cached
    return this.cache.remember(kind, load)
  }
}
