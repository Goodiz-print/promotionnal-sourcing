import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import app from '@adonisjs/core/services/app'
import supplierFeedsConfig from '#config/supplier_feeds'
import SupplierConnector from '#services/supplier_feed/supplier_connector'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import ProductVariantService from '#services/product_variant_service'
import {
  SupplierFeedFileTooLargeException,
  SupplierFeedHttpException,
} from '#exceptions/supplier_feed_errors'
import type { Group } from '@japa/runner/core'
import {
  blankProductExtras,
  blankVariantExtras,
  exceedsMaxBytes,
} from '#shared/helpers/supplier_feed'
import type {
  FeedFileDownloadOptions,
  FetchCatalogueOptions,
  NormalizedProduct,
  NormalizedVariant,
  SupplierFeedKey,
  SupplierFeedSnapshotInput,
} from '#shared/types/supplier_feed'

/** Image servie par défaut par `normalizedProduct()`. */
export const DEFAULT_IMAGE_URL = 'https://images.fixture.example/ext-1.jpg'

/** Vraie photo JPEG unie (couleur distincte par `seed`, donc checksum distinct). */
export function fakeJpeg(seed: number): Promise<Buffer> {
  const background = { r: (seed * 67) % 256, g: (seed * 131) % 256, b: 200 }
  return sharp({ create: { width: 600, height: 300, channels: 3, background } })
    .jpeg()
    .toBuffer()
}

/**
 * Remplace `SupplierHttpClient` le temps de chaque test du groupe : les images
 * listées (par défaut, celle de `normalizedProduct()`) sont servies comme de
 * vraies photos JPEG (les variantes sont générées par la queue `sync`), toute
 * autre échoue (503). À combiner avec `useFakeStorage` : l'import copie
 * toujours les images dans Cellar.
 */
export function useFakeImageDownloads(
  group: Group,
  urls: string[] = [DEFAULT_IMAGE_URL]
): { readonly http: FakeSupplierHttpClient } {
  const state = { http: new FakeSupplierHttpClient({}) }
  let files: FakeSupplierHttpClient['files'] = {}
  group.setup(async () => {
    const photos = await Promise.all(urls.map((_, index) => fakeJpeg(index + 1)))
    files = Object.fromEntries(
      urls.map((url, index) => [url, { content: photos[index], mimeType: 'image/jpeg' }])
    )
  })
  group.each.setup(() => {
    state.http = new FakeSupplierHttpClient({}, files)
    app.container.swap(SupplierHttpClient, () => state.http)
    return () => app.container.restore(SupplierHttpClient)
  })
  return {
    get http() {
      return state.http
    },
  }
}

/** Fixture JSON anonymisée (`tests/fixtures/supplier_feed/<fournisseur>/<nom>.json`). */
export function supplierFixture(supplier: string, name: string): unknown {
  const path = app.makePath('tests', 'fixtures', 'supplier_feed', supplier, `${name}.json`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

/**
 * Faux client HTTP : chaque URL est servie par la première route dont le
 * fragment y figure ; sans route, la requête échoue comme un flux injoignable.
 * Garde les URLs et en-têtes demandés pour les assertions.
 */
export class FakeSupplierHttpClient extends SupplierHttpClient {
  requests: { url: string; headers: Record<string, string> }[] = []
  /** Corps envoyés en `POST` (`postJson`), dans l'ordre. */
  posts: { url: string; body: unknown }[] = []
  /** URLs d'images demandées (`getBuffer`), dans l'ordre. */
  downloads: string[] = []

  /**
   * `files` : contenu servi par `getBuffer` pour une URL exacte ; une URL
   * absente échoue comme un flux injoignable (timeout, 5xx…).
   */
  constructor(
    private routes: Record<string, unknown>,
    public files: Record<string, { content: Buffer; mimeType: string }> = {}
  ) {
    super()
  }

  async getJson<T = unknown>(url: string, headers: Record<string, string> = {}): Promise<T> {
    this.requests.push({ url, headers })
    const fragment = Object.keys(this.routes).find((candidate) => url.includes(candidate))
    if (fragment === undefined) throw new SupplierFeedHttpException('HTTP 404 (fake)')
    return this.routes[fragment] as T
  }

  async postJson<T = unknown>(url: string, body: unknown): Promise<T> {
    this.posts.push({ url, body })
    const fragment = Object.keys(this.routes).find((candidate) => url.includes(candidate))
    if (fragment === undefined) throw new SupplierFeedHttpException('HTTP 404 (fake)')
    return this.routes[fragment] as T
  }

  /** Copie « en cache » : servie par les mêmes routes, sans rien enregistrer. */
  async readCachedJson(url: string): Promise<unknown | null> {
    const fragment = Object.keys(this.routes).find((candidate) => url.includes(candidate))
    return fragment === undefined ? null : this.routes[fragment]
  }

  /** Honore `maxBytes` comme le vrai client (`SupplierFeedFileTooLargeException`). */
  async getBuffer(
    url: string,
    options: FeedFileDownloadOptions = {}
  ): Promise<{ content: Buffer; mimeType: string }> {
    this.downloads.push(url)
    const file = this.files[url]
    if (!file) throw new SupplierFeedHttpException('HTTP 503 (fake)')
    if (exceedsMaxBytes(file.content.length, options.maxBytes)) {
      throw new SupplierFeedFileTooLargeException('Fichier trop lourd (fake)')
    }
    return file
  }
}

/**
 * Renseigne temporairement les identifiants des connecteurs (valeurs factices) ;
 * renvoie la fonction de restauration à appeler en `cleanup`.
 */
export function withSupplierCredentials(values: {
  pfconceptFeedCode?: string | null
  passotApiKey?: string | null
  inspirionApiKey?: string | null
  makitoEmail?: string | null
  makitoPassword?: string | null
  midoceanApiKey?: string | null
}): () => void {
  const previous = {
    feedCode: supplierFeedsConfig.pfconcept.feedCode,
    apiKey: supplierFeedsConfig.passot.apiKey,
    inspirionApiKey: supplierFeedsConfig.inspirion.apiKey,
    makitoEmail: supplierFeedsConfig.makito.email,
    makitoPassword: supplierFeedsConfig.makito.password,
    midoceanApiKey: supplierFeedsConfig.midocean.apiKey,
  }
  if (values.inspirionApiKey !== undefined)
    supplierFeedsConfig.inspirion.apiKey = values.inspirionApiKey
  if (values.makitoEmail !== undefined) supplierFeedsConfig.makito.email = values.makitoEmail
  if (values.makitoPassword !== undefined)
    supplierFeedsConfig.makito.password = values.makitoPassword
  if (values.midoceanApiKey !== undefined)
    supplierFeedsConfig.midocean.apiKey = values.midoceanApiKey
  if (values.pfconceptFeedCode !== undefined)
    supplierFeedsConfig.pfconcept.feedCode = values.pfconceptFeedCode
  if (values.passotApiKey !== undefined) supplierFeedsConfig.passot.apiKey = values.passotApiKey
  return () => {
    supplierFeedsConfig.pfconcept.feedCode = previous.feedCode
    supplierFeedsConfig.passot.apiKey = previous.apiKey
    supplierFeedsConfig.inspirion.apiKey = previous.inspirionApiKey
    supplierFeedsConfig.makito.email = previous.makitoEmail
    supplierFeedsConfig.makito.password = previous.makitoPassword
    supplierFeedsConfig.midocean.apiKey = previous.midoceanApiKey
  }
}

/** Connecteur en mémoire pour tester l'import sans réseau. */
export class InMemorySupplierConnector extends SupplierConnector {
  readonly key: SupplierFeedKey = 'pfconcept'

  readonly identity = {
    slug: 'fixture-supplier',
    name: 'Fixture Supplier',
    country: 'FR',
    website: 'https://fixture.example',
  }

  /** Flux annexes signalés indisponibles à chaque lecture. */
  missingFeeds: string[] = []

  /** États de flux remontés à chaque lecture (`onFeedSnapshot`). */
  snapshots: SupplierFeedSnapshotInput[] = []

  constructor(public products: NormalizedProduct[]) {
    super()
  }

  isConfigured(): boolean {
    return true
  }

  async fetchCatalogue({
    limit,
    onMissingFeed,
    onFeedSnapshot,
  }: FetchCatalogueOptions): Promise<NormalizedProduct[]> {
    for (const feed of this.missingFeeds) onMissingFeed?.(feed)
    this.snapshots.forEach((snapshot) => onFeedSnapshot?.(snapshot))
    return this.products.slice(0, limit ?? undefined)
  }
}

/** Déclinaison normalisée minimale (champs propres aux flux riches à `null`), surchargée au besoin. */
export function normalizedVariant(overrides: Partial<NormalizedVariant> = {}): NormalizedVariant {
  return {
    ...blankVariantExtras(),
    sku: 'EXT-1-BLU',
    colorLabel: 'Bleu',
    gtin: null,
    stockQuantity: 10,
    priceTiers: [],
    images: [],
    ...overrides,
  }
}

/** Produit normalisé minimal, surchargé au besoin. */
export function normalizedProduct(overrides: Partial<NormalizedProduct> = {}): NormalizedProduct {
  return {
    ...blankProductExtras(),
    externalId: 'EXT-1',
    name: 'Stylo bille fixture',
    description: 'Description fixture',
    keywords: ['stylo'],
    brand: null,
    hsCode: null,
    originCountry: 'FR',
    categoryRaw: 'Stylos',
    materialLabels: [],
    lifecycleStatus: 'active',
    leadTimeDays: null,
    videoUrl: null,
    currency: 'EUR',
    priceTiers: [
      { minQuantity: 100, unitPrice: 1.5 },
      { minQuantity: 500, unitPrice: 1.2 },
    ],
    variants: [normalizedVariant()],
    images: [{ url: DEFAULT_IMAGE_URL, role: 'primary' }],
    markingPositions: [],
    packaging: null,
    ...overrides,
  }
}

/**
 * Service de variantes dont le premier `sync` échoue sur une violation
 * d'unicité de `constraint` (comme si un import concurrent avait écrit entre
 * la lecture et l'écriture), puis délègue au vrai service.
 */
export class FailingOnceVariantService extends ProductVariantService {
  calls = 0

  constructor(private constraint: string) {
    super()
  }

  async sync(...args: Parameters<ProductVariantService['sync']>): Promise<void> {
    this.calls++
    if (this.calls === 1) {
      throw Object.assign(new Error('duplicate key value'), {
        code: '23505',
        constraint: this.constraint,
      })
    }
    return super.sync(...args)
  }
}
