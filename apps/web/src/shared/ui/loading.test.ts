import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import Button from './Button.vue'
import Skeleton from './Skeleton.vue'

describe('Skeleton', () => {
  it('anuncia o rótulo e esconde os blocos do leitor de tela', () => {
    const wrapper = mount(Skeleton, { props: { label: 'Carregando notas…', count: 2 } })
    expect(wrapper.attributes('role')).toBe('status')
    expect(wrapper.text()).toBe('Carregando notas…')
    const blocks = wrapper.findAll('[aria-hidden="true"]')
    expect(blocks).toHaveLength(2)
    expect(blocks[0]!.classes()).toEqual(
      expect.arrayContaining(['bg-border', 'motion-reduce:animate-none']),
    )
  })

  it('sem rótulo não cria outra região de status', () => {
    expect(mount(Skeleton).attributes('role')).toBeUndefined()
  })
})

describe('Button ocupado', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('só o botão acionado mostra o indicador; os dois ficam desabilitados', async () => {
    const used = mount(Button)
    const other = mount(Button)
    await used.trigger('click')
    await used.setProps({ busy: true })
    await other.setProps({ busy: true })
    vi.runAllTimers()
    await used.vm.$nextTick()
    expect(used.attributes()).toMatchObject({ disabled: '', 'aria-busy': 'true' })
    expect(used.find('svg').exists()).toBe(true)
    expect(other.attributes('disabled')).toBe('')
    expect(other.attributes('aria-busy')).toBeUndefined()

    await used.setProps({ busy: false })
    expect(used.attributes('disabled')).toBeUndefined()
    expect(used.find('svg').exists()).toBe(false)
  })

  it('clique que não iniciou nada não marca uma operação posterior', async () => {
    const wrapper = mount(Button)
    await wrapper.trigger('click')
    vi.runAllTimers()
    await wrapper.setProps({ busy: true })
    expect(wrapper.attributes('aria-busy')).toBeUndefined()
  })
})
