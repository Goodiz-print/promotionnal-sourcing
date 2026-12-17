# Provenance de repli du fournisseur et démo typée

> Date : 2026-12-18

La réponse du fournisseur à « d'où viennent vos produits ? » (saisie à l'activation, `supplier_profiles.default_origin_scope`) sert enfin : elle donne la zone de provenance des fiches qui n'ont pas d'origine propre.

- **Règle** : France → `france`, Europe → `europe`, hors Europe → `other` (hors Europe), « selon le produit » → aucune zone. Le pays du produit ou son drapeau « fabriqué en Europe » gardent la priorité. Helper pur `shared/helpers/product_origin.ts` (`deriveOriginZone`, `zoneFromOriginScope`, `originZoneChanges`, `hasOriginScopeChanged`).
- **Appelants** : création et mise à jour d'un produit par le fournisseur, import de flux (provenance lue une fois par import), indexation (provenance lue par lot de fournisseurs, sinon chaque passage effacerait le repli) et seed de démo passent la provenance à `ProductOriginService.deriveZone`.
- **Changement de réponse** : enregistrer une autre provenance dans le profil fournisseur (`PATCH /supplier/profile`) recale aussitôt la zone des produits de l'organisation en base (`ProductOriginService.refreshOrganization`, seules les fiches qui changent sont écrites) et met en queue leur réindexation (`IndexOrganizationProductsJob`). Réponse inchangée ou absente : rien n'est relancé.
- **Démo** : `ProductSeeder` écrit les caractéristiques par `ProductAttributeService.replaceManual` au lieu d'un `sync` du pivot. Les gourdes portent contenance (500 et 750 ml), isotherme (oui / non) et type de bouchon ; la casquette porte son grammage (280 g/m²). Seuls les attributs de la catégorie sont écrits ; le seed reste idempotent.
- **Tests** : `tests/unit/product_origin.spec.ts`, `tests/unit/product_origin_service.spec.ts`, `tests/unit/seed_helpers.spec.ts`, `tests/functional/product_origin_service.spec.ts`, `tests/functional/supplier_profile_service.spec.ts`, et ajouts dans `product_identity_commercial`, `supplier_feed_import` et `search_indexing`. Nouvelle factory `SupplierProfileFactory`.

Aucun changement d'écran : pas de test navigateur.
