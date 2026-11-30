import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, reactive } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

const page = reactive<{ props: { flash: { error?: string | null; success?: string | null } } }>({
  props: { flash: {} },
})

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page }))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const { toast } = await import('vue-sonner')
const { useFlashToasts } = await import('~/composables/use_flash_toasts')

/** Layout minimal qui branche le composable. */
const Layout = defineComponent({
  setup() {
    useFlashToasts()
    return () => null
  },
})

enableAutoUnmount(afterEach)

describe('useFlashToasts', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    vi.mocked(toast.success).mockClear()
    page.props.flash = {}
  })

  it('affiche le flash du premier rendu une fois le layout monté', () => {
    page.props.flash = { success: 'Invitation acceptée.' }
    mount(Layout)
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Invitation acceptée.')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('affiche le flash des navigations suivantes', async () => {
    mount(Layout)
    page.props.flash = { error: 'Compte suspendu.' }
    await nextTick()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith('Compte suspendu.')
  })

  it("n'affiche rien sans message flash", async () => {
    mount(Layout)
    page.props.flash = { error: null, success: null }
    await nextTick()
    expect(toast.error).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
