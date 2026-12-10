# Cartes produit : variante d'image 400 px, chargée en différé

> Date : 2026-12-10

Issue #334. Les cartes produit affichaient l'image **originale** (souvent
1 000 à 2 000 px) alors que l'import génère déjà une variante `card` de 400 px
en webp. Une page du catalogue (24 produits) téléchargeait 24 images en pleine
taille.

- **Nouvelle colonne `products.card_image_url`** (migration
  `1794000000051_add_card_image_url_to_products`) : URL de la variante `card` de
  l'image principale, dénormalisée à côté de `products.image_url` (l'original).
  Les listes la lisent sans précharger galerie ni variantes : **aucune requête
  SQL en plus** par page. La migration la remplit pour les produits dont la
  variante existe déjà (`secure_url = image_url`) ; les autres restent à `null`.
- **Mise à jour** : `ImageVariantService.generate` la renseigne quand l'image
  traitée est l'image principale (et seulement si `image_url` n'a pas changé
  entre-temps) ; `SupplierProductService` (création, ajout ou retrait d’images de
  la galerie) et l'import de catalogue la recalent ; une galerie remplacée la
  remet à `null` jusqu'au passage du job.
- **Exposition** : helper `productCardImageUrl` (`shared/helpers/image_variant.ts`)
  — la variante, sinon l'original, `null` sans image principale. Utilisé par
  `ProductTransformer` (nouveau champ `cardImageUrl`, donc aussi
  `SupplierProductListTransformer`), `SearchPreviewTransformer`,
  `QuoteCartItemTransformer` et `AdCampaignTransformer` (leur champ `imageUrl` /
  `productImageUrl` porte désormais la vignette). `ProductType.imageUrl` reste
  l'original (repli de la galerie de la fiche).
- **Front** : `product_card.vue` (catalogue, sponsorisés, produits voisins, page
  fournisseur), `supplier/products/index.vue`, `search_preview_panel.vue`,
  `quote_cart_line.vue`, `ad_campaign_product.vue` et `supplier_card.vue`
  passent en `loading="lazy"` + `decoding="async"` avec `width`/`height`
  explicites (plus de saut de mise en page). Le logo de `suppliers/show.vue`
  (au-dessus de la ligne de flottaison) reçoit des dimensions mais reste chargé
  immédiatement. Sur la fiche, l'image principale de la galerie est
  `loading="eager"` + `fetchpriority="high"`, les miniatures en différé. Helper
  `imageVariantUrl` partagé par la galerie et la galerie admin.
- **Recherche** : le document Meilisearch ne porte pas d'image (les résultats
  sont rechargés depuis PostgreSQL) : **aucune réindexation** nécessaire.
- **Gain mesuré** (variante `card` produite avec les réglages du job, webp
  q80) : une image de 1 500 px en JPEG (~114 Ko) donne une carte de ~12 Ko.
  Pour une page de 24 produits sur des originaux de ce poids, les images passent
  d'environ **2,7 Mo à 280 Ko** (÷ 10), et les cartes hors écran ne sont
  téléchargées qu'au défilement.

Tests : `tests/unit/image_variant_helper.spec.ts` (`findVariantUrl`,
`imageVariantUrl`, `productCardImageUrl`),
`tests/unit/transformers/product_card_image_transformers.spec.ts` (URL choisie,
repli, sans image, pour les 5 transformers), `tests/functional/image_variants.spec.ts`
(job, rejeu, image secondaire, retrait de l'image principale),
`tests/functional/supplier_feed_import.spec.ts` (import, galerie inchangée,
galerie remplacée), Vitest (`products.spec.ts` : attributs de la carte et de la
galerie) et navigateur `tests/browser/products/catalogue_card_images.spec.ts`
(la carte affiche la variante, l'original n'est jamais téléchargé, repli sans
image cassée).
