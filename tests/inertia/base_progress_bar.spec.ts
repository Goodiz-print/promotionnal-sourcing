import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BaseProgressBar from '~/components/base/base_progress_bar.vue'

describe('base_progress_bar.vue', () => {
  it('barre déterminée : valeur exposée et largeur bornée', () => {
    const bar = mount(BaseProgressBar, { props: { value: 140, label: 'Avancement' } })
    const root = bar.find('[role="progressbar"]')
    expect(root.attributes()).toMatchObject({
      'aria-label': 'Avancement',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': '100',
    })
    expect(root.attributes('data-indeterminate')).toBeUndefined()
    expect(root.find('div').attributes('style')).toContain('width: 100%')
  })

  it('barre indéterminée : pas de valeur, segment animé', () => {
    const bar = mount(BaseProgressBar, { props: { value: null, label: 'Avancement' } })
    const root = bar.find('[role="progressbar"]')
    expect(root.attributes('aria-valuenow')).toBeUndefined()
    expect(root.attributes('data-indeterminate')).toBe('true')
    expect(root.find('.progress-indeterminate').exists()).toBe(true)
  })
})
