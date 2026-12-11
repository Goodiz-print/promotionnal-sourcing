/**
 * Rétro-remplissage de `product_attributes.source` (migration `…073`) : les
 * lignes d'un produit venu d'un flux (`products.external_id` renseigné) passent
 * à `feed`, les autres gardent le défaut `manual`. Requête isolée ici pour être
 * éprouvée contre la base (`tests/functional/product_attribute_constraints.spec.ts`).
 */
export const BACKFILL_FEED_SOURCE_SQL = `
  UPDATE product_attributes SET source = 'feed'
  WHERE source <> 'feed'
    AND product_id IN (SELECT id FROM products WHERE external_id IS NOT NULL)`
