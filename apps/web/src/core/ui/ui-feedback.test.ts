import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useConfirmStore } from './confirm.store'
import { PLAIN_MS, UNDO_MS, useToastStore } from './toast.store'

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

const request = { title: 'Excluir?', text: 'Será perdido.', action: 'Excluir' }

describe('confirmação', () => {
  it('responde ao pedido e fecha', async () => {
    const confirm = useConfirmStore()
    const answer = confirm.ask(request)
    expect(confirm.current).toEqual(request)
    confirm.answer(true)
    await expect(answer).resolves.toBe(true)
    expect(confirm.current).toBeNull()
  })

  it('um pedido novo recusa o anterior', async () => {
    const confirm = useConfirmStore()
    const first = confirm.ask(request)
    const second = confirm.ask({ ...request, title: 'Outro' })
    await expect(first).resolves.toBe(false)
    confirm.answer(true)
    await expect(second).resolves.toBe(true)
  })
})

describe('aviso', () => {
  const record = { id: 'a', version: 3 }
  function removal(saves: boolean[], list: { id: string; version: number }[] = [record]) {
    const store = { actionError: null as string | null }
    const save = async () => {
      const ok = saves.shift() ?? true
      if (!ok) store.actionError = 'Sem conexão.'
      return ok
    }
    return {
      store,
      list: () => list,
      remove: vi.fn(save),
      restore: vi.fn(save),
      removed: 'Foi.',
      restored: 'Voltou.',
    }
  }

  it('fica 4 s sem Desfazer e 8 s com ele', () => {
    const toast = useToastStore()
    toast.show({ text: 'Salvo.' })
    vi.advanceTimersByTime(PLAIN_MS - 1)
    expect(toast.current).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(toast.current).toBeNull()
    toast.show({ text: 'Foi.', undo: async () => {} })
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(toast.current).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(toast.current).toBeNull()
  })

  it('espera enquanto está pausado', () => {
    const toast = useToastStore()
    toast.show({ text: 'Salvo.' })
    toast.pause()
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(toast.current).not.toBeNull()
    toast.resume()
    vi.advanceTimersByTime(PLAIN_MS)
    expect(toast.current).toBeNull()
  })

  it('desfaz com a versão seguinte quando a leitura ainda não chegou', async () => {
    const toast = useToastStore()
    const options = removal([])
    await toast.removeWithUndo(record, options)
    expect(toast.current?.text).toBe('Foi.')
    await toast.undo()
    expect(options.restore).toHaveBeenCalledWith({ id: 'a', version: 4 })
    expect(toast.current).toEqual({ text: 'Voltou.' })
  })

  it('desfaz com a versão da lista quando ela já é mais nova', async () => {
    const toast = useToastStore()
    const list = [record]
    const options = removal([], list)
    await toast.removeWithUndo(record, options)
    list[0] = { id: 'a', version: 6 }
    await toast.undo()
    expect(options.restore).toHaveBeenCalledWith({ id: 'a', version: 6 })
  })

  it('falha ao excluir ou ao desfazer é dita, sem oferecer Desfazer', async () => {
    const toast = useToastStore()
    const options = removal([false, true, false])
    expect(await toast.removeWithUndo(record, options)).toBe(false)
    expect(toast.current).toEqual({ text: 'Sem conexão.', failed: true })
    expect(options.store.actionError).toBeNull()
    await toast.removeWithUndo(record, options)
    await toast.undo()
    expect(toast.current).toEqual({ text: 'Sem conexão.', failed: true })
  })
})
