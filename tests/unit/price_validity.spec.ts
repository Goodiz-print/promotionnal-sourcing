import { test } from '@japa/runner'
import { capQuoteValidity, priceValidityStatus } from '#shared/helpers/price_validity'

const TODAY = '2026-12-11'

test.group('Validité des prix — priceValidityStatus', () => {
  test('valables jusqu’à l’échéance incluse, expirés ensuite', ({ assert }) => {
    assert.equal(priceValidityStatus('2027-01-31', TODAY), 'valid')
    assert.equal(priceValidityStatus(TODAY, TODAY), 'valid')
    assert.equal(priceValidityStatus('2026-12-10', TODAY), 'expired')
  })

  test('sans échéance connue : rien à afficher', ({ assert }) => {
    assert.isNull(priceValidityStatus(null, TODAY))
  })
})

test.group('Validité des prix — capQuoteValidity', () => {
  test('plafonne au plus proche des prix encore valables', ({ assert }) => {
    assert.equal(capQuoteValidity('2027-06-30', ['2027-03-31', '2027-01-31'], TODAY), '2027-01-31')
  })

  test('garde une validité demandée plus courte que le plafond', ({ assert }) => {
    assert.equal(capQuoteValidity('2026-12-20', ['2027-01-31'], TODAY), '2026-12-20')
  })

  test('sans validité demandée, le plafond devient la validité', ({ assert }) => {
    assert.equal(capQuoteValidity(null, ['2027-01-31', null], TODAY), '2027-01-31')
  })

  test('une échéance déjà passée ne plafonne rien', ({ assert }) => {
    assert.equal(capQuoteValidity('2027-06-30', ['2026-06-30'], TODAY), '2027-06-30')
    assert.equal(capQuoteValidity('2027-06-30', ['2026-06-30', '2027-02-28'], TODAY), '2027-02-28')
    assert.isNull(capQuoteValidity(null, ['2026-06-30'], TODAY))
  })

  test('une échéance du jour plafonne encore (prix valables aujourd’hui)', ({ assert }) => {
    assert.equal(capQuoteValidity('2027-06-30', [TODAY], TODAY), TODAY)
  })

  test('sans prix daté, la validité demandée est gardée telle quelle', ({ assert }) => {
    assert.equal(capQuoteValidity('2027-06-30', [], TODAY), '2027-06-30')
    assert.equal(capQuoteValidity('2027-06-30', [null, null], TODAY), '2027-06-30')
    assert.isNull(capQuoteValidity(null, [], TODAY))
  })
})
