import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const translations: Record<string, string> = {
  'products.priceValidity.validUntil': "Prix valables jusqu'au {date}",
  'products.priceValidity.expired': 'Prix expirés',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: PriceValidityBadge } =
  await import('~/components/products/price_validity_badge.vue')

const render = (validUntil: string | null) =>
  mount(PriceValidityBadge, { props: { validUntil } }).find('[data-testid="price-validity"]')

describe('price_validity_badge.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 11 décembre 2026, 10 h à Paris.
    vi.setSystemTime(new Date('2026-12-11T09:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('annonce la date de fin de validité, jour même compris', () => {
    expect(render('2027-01-31').text()).toBe("Prix valables jusqu'au 31/01/2027")
    expect(render('2026-12-11').text()).toBe("Prix valables jusqu'au 11/12/2026")
  })

  it('annonce des prix expirés une fois la date passée', () => {
    expect(render('2026-12-10').text()).toBe('Prix expirés')
  })

  it('ne rend rien sans échéance connue', () => {
    expect(render(null).exists()).toBe(false)
  })
})
