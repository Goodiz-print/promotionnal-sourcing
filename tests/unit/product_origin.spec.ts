import { test } from '@japa/runner'
import {
  deriveOriginZone,
  hasOriginScopeChanged,
  originZoneBatches,
  originZoneChanges,
  ownOriginZone,
  zoneFromOriginScope,
} from '#shared/helpers/product_origin'

test.group('zoneFromOriginScope — provenance par défaut du fournisseur', () => {
  test('France, Europe, hors Europe donnent leur zone', ({ assert }) => {
    assert.equal(zoneFromOriginScope('france'), 'france')
    assert.equal(zoneFromOriginScope('europe'), 'europe')
    assert.equal(zoneFromOriginScope('outside_europe'), 'other')
  })

  test('« selon le produit » ou pas de réponse ne donnent rien', ({ assert }) => {
    assert.isNull(zoneFromOriginScope('per_product'))
    assert.isNull(zoneFromOriginScope(null))
    assert.isNull(zoneFromOriginScope(undefined))
  })
})

test.group('ownOriginZone — origine propre de la fiche', () => {
  test('pays et drapeau « fabriqué en Europe »', ({ assert }) => {
    assert.equal(ownOriginZone(' fr ', false), 'france')
    assert.equal(ownOriginZone('DE', false), 'europe')
    assert.equal(ownOriginZone(null, true), 'europe')
    assert.equal(ownOriginZone('CN', false), 'other')
    assert.isNull(ownOriginZone('ZZ', false))
    assert.isNull(ownOriginZone(null, false))
  })
})

test.group('deriveOriginZone — repli sur la provenance du fournisseur', () => {
  test('l’origine propre de la fiche garde la priorité', ({ assert }) => {
    assert.equal(deriveOriginZone('CN', false, 'france'), 'other')
    assert.equal(deriveOriginZone('FR', false, 'outside_europe'), 'france')
    assert.equal(deriveOriginZone(null, true, 'outside_europe'), 'europe')
  })

  test('sans origine propre, la provenance du fournisseur s’applique', ({ assert }) => {
    assert.equal(deriveOriginZone(null, false, 'france'), 'france')
    assert.equal(deriveOriginZone('ZZ', false, 'europe'), 'europe')
    assert.equal(deriveOriginZone('', false, 'outside_europe'), 'other')
  })

  test('« selon le produit » ou pas de réponse : origine inconnue', ({ assert }) => {
    assert.isNull(deriveOriginZone(null, false, 'per_product'))
    assert.isNull(deriveOriginZone(null, false, null))
    assert.isNull(deriveOriginZone(null, false))
  })
})

test.group('originZoneChanges — fiches à recaler', () => {
  test('ne garde que les fiches dont la zone change', ({ assert }) => {
    const rows = [
      { id: 1, originCountry: null, madeInEurope: false, originZone: null },
      { id: 2, originCountry: 'CN', madeInEurope: false, originZone: 'other' as const },
      { id: 3, originCountry: null, madeInEurope: false, originZone: 'france' as const },
    ]

    assert.deepEqual(originZoneChanges(rows, 'europe'), [
      { id: 1, zone: 'europe' },
      { id: 3, zone: 'europe' },
    ])
    assert.deepEqual(originZoneChanges(rows, 'per_product'), [{ id: 3, zone: null }])
    assert.deepEqual(originZoneChanges([], 'france'), [])
  })
})

test.group('hasOriginScopeChanged', () => {
  test('absente de la saisie : inchangée', ({ assert }) => {
    assert.isFalse(hasOriginScopeChanged('france', undefined))
  })

  test('même réponse : inchangée ; profil neuf sans réponse : inchangée', ({ assert }) => {
    assert.isFalse(hasOriginScopeChanged('europe', 'europe'))
    assert.isFalse(hasOriginScopeChanged(undefined, null))
  })

  test('réponse nouvelle, modifiée ou retirée : changée', ({ assert }) => {
    assert.isTrue(hasOriginScopeChanged(null, 'france'))
    assert.isTrue(hasOriginScopeChanged(undefined, 'europe'))
    assert.isTrue(hasOriginScopeChanged('france', 'outside_europe'))
    assert.isTrue(hasOriginScopeChanged('france', null))
  })
})

test.group('originZoneBatches — écritures par lots', () => {
  test('regroupe par zone puis découpe en lots de taille bornée', ({ assert }) => {
    const changes = [
      { id: 1, zone: 'europe' as const },
      { id: 2, zone: null },
      { id: 3, zone: 'europe' as const },
      { id: 4, zone: 'europe' as const },
    ]

    assert.deepEqual(originZoneBatches(changes, 2), [
      { zone: 'europe', ids: [1, 3] },
      { zone: 'europe', ids: [4] },
      { zone: null, ids: [2] },
    ])
  })

  test('aucun changement : aucun lot', ({ assert }) => {
    assert.deepEqual(originZoneBatches([], 500), [])
  })
})
