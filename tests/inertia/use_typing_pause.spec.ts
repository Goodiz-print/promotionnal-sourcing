import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { useTypingPause } from '~/composables/use_typing_pause'

/** Monte le composable dans un composant hôte (il s'appuie sur `onBeforeUnmount`). */
function mountPause(run: () => void) {
  let pause!: ReturnType<typeof useTypingPause>
  const wrapper = mount(
    defineComponent({
      setup() {
        pause = useTypingPause(run, 300)
        return () => null
      },
    })
  )
  return { pause, wrapper }
}

describe('useTypingPause', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("n'appelle `run` qu'une fois la frappe arrêtée", () => {
    const run = vi.fn()
    const { pause } = mountPause(run)

    pause.schedule()
    vi.advanceTimersByTime(200)
    pause.schedule()
    vi.advanceTimersByTime(299)
    expect(run).not.toHaveBeenCalled()
    expect(pause.pending()).toBe(true)

    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(1)
    expect(pause.pending()).toBe(false)
  })

  it('`cancel` abandonne la frappe en attente', () => {
    const run = vi.fn()
    const { pause } = mountPause(run)

    pause.schedule()
    pause.cancel()
    vi.advanceTimersByTime(300)

    expect(run).not.toHaveBeenCalled()
    expect(pause.pending()).toBe(false)
  })

  it('le démontage du composant annule la frappe en attente', () => {
    const run = vi.fn()
    const { pause, wrapper } = mountPause(run)

    pause.schedule()
    wrapper.unmount()
    vi.advanceTimersByTime(300)

    expect(run).not.toHaveBeenCalled()
  })
})
