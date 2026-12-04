import { describe, it, expect } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useFocusTrap } from '~/composables/use_focus_trap'

/** Un déclencheur hors du piège, et un conteneur à trois éléments dont un hors tabulation. */
function mountTrap(focusFirst = true) {
  const open = ref(false)
  const wrapper = mount(
    defineComponent({
      setup() {
        const container = ref<HTMLElement | null>(null)
        const { onTab } = useFocusTrap(container, () => open.value, { focusFirst })
        return () =>
          h('div', [
            h('button', { id: 'trigger' }, 'ouvrir'),
            open.value
              ? h('div', { ref: container, onKeydown: onTab }, [
                  h('button', { id: 'first' }, 'a'),
                  h('a', { id: 'skipped', href: '#', tabindex: '-1' }, 'b'),
                  h('input', { id: 'last' }),
                ])
              : null,
          ])
      },
    }),
    { attachTo: document.body }
  )
  const element = (id: string) => wrapper.find(`#${id}`).element as HTMLElement
  return { open, wrapper, element }
}

function tab(target: HTMLElement, shiftKey = false) {
  const event = new KeyboardEvent('keydown', {
    key: 'Tab',
    shiftKey,
    bubbles: true,
    cancelable: true,
  })
  target.dispatchEvent(event)
  return event
}

describe('useFocusTrap', () => {
  it("place le focus sur le premier élément à l'ouverture, le rend au déclencheur à la fermeture", async () => {
    const { open, wrapper, element } = mountTrap()
    element('trigger').focus()

    open.value = true
    await nextTick()
    expect(document.activeElement).toBe(element('first'))

    open.value = false
    await nextTick()
    expect(document.activeElement).toBe(element('trigger'))
    wrapper.unmount()
  })

  it('`focusFirst: false` laisse le focus où il est', async () => {
    const { open, wrapper, element } = mountTrap(false)
    element('trigger').focus()

    open.value = true
    await nextTick()
    expect(document.activeElement).toBe(element('trigger'))
    wrapper.unmount()
  })

  it('Tab sur le dernier élément revient au premier, Maj+Tab sur le premier va au dernier', async () => {
    const { open, wrapper, element } = mountTrap()
    open.value = true
    await nextTick()

    element('last').focus()
    expect(tab(element('last')).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(element('first'))

    expect(tab(element('first'), true).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(element('last'))
    wrapper.unmount()
  })

  it('Tab au milieu laisse faire le navigateur', async () => {
    const { open, wrapper, element } = mountTrap()
    open.value = true
    await nextTick()

    expect(tab(element('first')).defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('ignore un élément masqué par CSS : Tab boucle sur le dernier élément visible', async () => {
    const { open, wrapper, element } = mountTrap()
    open.value = true
    await nextTick()
    element('last').checkVisibility = () => false

    expect(tab(element('first')).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(element('first'))
    wrapper.unmount()
  })
})
