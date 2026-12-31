# Provenance de repli du fournisseur et démo typée

> Date : 2026-12-18

La réponse du fournisseur à « d'où viennent vos produits ? » (saisie à l'activation, `supplier_profiles.default_origin_scope`) sert enfin : elle donne la zone de provenance des fiches qui n'ont pas d'origine propre.

- **Règle** : France → `france`, Europe → `europe`, hors Europe → `other` (hors Europe), « selon le produit » → aucune zone. Le pays du produit ou son drapeau « fabriqué en Europe » gardent la priorité. Helper pur `shared/helpers/product_origin.ts` (`deriveOriginZone`, `zoneFromOriginScope`, `originZoneChanges`, `hasOriginScopeChanged`).
- **Appelants** : création et mise à jour d'un produit par le fournisseur, import de flux (provenance lue une fois par import), indexation (provenance lue par lot de fournisseurs, sinon chaque passage effacerait le repli) et seed de démo passent la provenance à `ProductOriginService.deriveZone`.
- **Changement de réponse** : enregistrer une autre provenance dans le profil fournisseur (`PATCH /supplier/profile`) recale la zone des produits de l'organisation en base (`ProductOriginService.refreshOrganization`) **dans la transaction du profil**, puis met en queue leur réindexation (`IndexOrganizationProductsJob`) après le commit. Si le recalcul échoue, la réponse n'est pas enregistrée. Réponse inchangée ou absente : rien n'est relancé.
- **Rattachement et détachement d'une fiche fournisseur** (back-office, #231) : la provenance suit l'organisation. La zone des produits de la fiche est recalculée dans la transaction du rattachement ou du détachement (`ProductOriginService.refreshSupplier`), même sans moteur de recherche.
- **Écritures par lots** : seules les fiches dont la zone change sont écrites, par zone et par lots de `searchConfig.batchSize` (sous la limite de paramètres de PostgreSQL, quel que soit le volume du catalogue).
- **Démo** : `ProductSeeder` écrit les caractéristiques par `ProductAttributeService.replaceManual` au lieu d'un `sync` du pivot. Les gourdes portent contenance (500 et 750 ml), isotherme (oui / non) et type de bouchon ; la casquette porte son grammage (280 g/m²). Seuls les attributs de la catégorie sont écrits ; le seed reste idempotent.
- **Tests** : `tests/unit/product_origin.spec.ts`, `tests/unit/product_origin_service.spec.ts`, `tests/unit/seed_helpers.spec.ts`, `tests/functional/product_origin_service.spec.ts`, `tests/functional/supplier_profile_service.spec.ts`, et ajouts dans `product_identity_commercial`, `supplier_feed_import`, `search_indexing`, `supplier_profile` (route, validation) et `admin_supplier_links` (rattachement, détachement). Nouvelle factory `SupplierProfileFactory`.

Aucun changement d'écran : pas de test navigateur.
