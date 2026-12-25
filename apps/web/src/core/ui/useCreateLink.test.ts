import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useCreateLink } from './useRecordLink'

let unmount = () => {}
afterEach(() => unmount())

async function open() {
  const ready = ref(false)
  const page = defineComponent({
    setup() {
      useCreateLink(
        () => ready.value,
        () => 'valor',
      )
      return () => [h('input', { id: 'valor' }), h('input', { id: 'outro' })]
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: page }],
  })
  await router.push('/?novo=1')
  const root = document.body.appendChild(document.createElement('div'))
  Element.prototype.scrollIntoView = vi.fn()
  const app = createApp(page).use(router)
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  return { ready, router }
}

const settle = async () => {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 50))
}

describe('useCreateLink', () => {
  it('foca o campo quando os dados chegam e limpa o endereço', async () => {
    const { ready, router } = await open()
    await settle()
    expect(document.activeElement?.id).not.toBe('valor')
    ready.value = true
    await settle()
    expect(document.activeElement?.id).toBe('valor')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('não tira o foco de quem já começou a digitar', async () => {
    const { ready, router } = await open()
    const other = document.getElementById('outro')!
    other.focus()
    other.dispatchEvent(new Event('input', { bubbles: true }))
    ready.value = true
    await settle()
    expect(document.activeElement?.id).toBe('outro')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })
})
