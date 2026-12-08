# Images des catalogues fournisseurs copiées dans Cellar, avec miniatures

> Date : 2026-12-08

`node ace supplier:import` copie désormais **systématiquement** les images des fiches importées dans Cellar : l'application ne sert plus jamais une URL fournisseur. L'option `--store-images` est supprimée (c'est le comportement par défaut) ; `--skip-images` reste disponible pour ne pas toucher aux galeries.

- `product_images.secure_url` pointe vers la copie Cellar, `storage_object_id` est renseigné, `source_url` garde l'URL d'origine.
- Une image déjà copiée pour la fiche (même `source_url`) est réutilisée sans re-téléchargement ; un téléchargement en échec laisse la galerie existante intacte et le prochain import réessaie.
- **Miniatures** : après le commit de chaque fiche, `GenerateImageVariantsJob` est mis en file pour chaque nouvelle image (variantes WebP `card` 400 px, `detail` 800 px, `zoom` 1600 px, comme pour un upload). Une galerie inchangée dont une variante manque (job en échec, import antérieur) est replanifiée au prochain import, sans re-téléchargement. Le worker de la queue doit tourner (`pnpm dev:all` en local). Nouveau helper pur `imageIdsMissingVariants` (`shared/helpers/image_variant.ts`).
- Rattrapage des bases existantes : relancer l'import (`pnpm db:populate`, ou `scripts/deploy/clever_seed.sh` en staging). Les galeries encore servies par URL fournisseur (`storage_object_id` nul) sont alors remplacées par leurs copies Cellar.
- Tests : `tests/functional/supplier_feed_import.spec.ts` (image servie depuis Cellar dès le premier import, miniatures générées, variante manquante replanifiée), `tests/unit/image_variant_helper.spec.ts`, helper `useFakeImageDownloads` dans `tests/utils/supplier_feed.ts`.
