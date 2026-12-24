import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, ref } from 'vue'
import type { MindMap } from '@lifeos/contracts'
import { ConflictError } from '@/core/work/work.repo'
import { addNode } from './mindmap.logic'
import { useMindMapsStore } from './mindmaps.store'
import { useMapEditor } from './useMapEditor'

const map = (version: number, texts: string[] = []) =>
  ({
    id: 'm1',
    workspaceId: 'ws1',
    version,
    title: 'Mapa',
    nodes: texts.map((text, i) => ({ id: text, text, x: 0, y: i * 100 })),
    edges: [],
  }) as unknown as MindMap

function setup() {
  const source = ref(map(3))
  const save = vi.spyOn(useMindMapsStore(), 'save')
  const editor = effectScope().run(() => useMapEditor(() => source.value))!
  const add = (id: string) => editor.apply(addNode(editor.content.value, { id, text: id }))
  const texts = () => editor.content.value.nodes.map((node) => node.text).join('')
  return { source, save, editor, add, texts }
}

describe('edição do mapa (LIFE-40)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.useRealTimers())

  it('junta mudanças seguidas numa gravação e segue da versão gravada', async () => {
    const { save, editor, add } = setup()
    save.mockResolvedValueOnce(4).mockResolvedValueOnce(5)
    add('a')
    add('b')
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledTimes(1)
    expect(editor.status.value).toBe('saved')
    add('c')
    await vi.runAllTimersAsync()
    expect(save.mock.calls.map((call) => call[1])).toEqual([3, 4])
  })

  it('o que muda durante a gravação é gravado em seguida', async () => {
    const { save, editor, add } = setup()
    let finish!: (version: number) => void
    save.mockReturnValueOnce(new Promise((resolve) => (finish = resolve))).mockResolvedValueOnce(5)
    add('a')
    await vi.advanceTimersByTimeAsync(700)
    add('b')
    await vi.advanceTimersByTimeAsync(700)
    expect(save).toHaveBeenCalledTimes(1)
    finish(4)
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1]![2].nodes).toHaveLength(2)
    expect(editor.isDirty()).toBe(false)
  })

  it('desfaz, refaz e perde o refazer depois de uma mudança nova', () => {
    const { editor, add, texts } = setup()
    add('a')
    add('b')
    editor.undo()
    expect(texts()).toBe('a')
    editor.redo()
    expect(texts()).toBe('ab')
    editor.undo()
    add('c')
    expect(texts()).toBe('ac')
    expect(editor.canRedo.value).toBe(false)
  })

  it('desfazer antes de gravar volta a "salvo" sem gravar nada', async () => {
    const { save, editor, add } = setup()
    add('a')
    editor.undo()
    await vi.runAllTimersAsync()
    expect(save).not.toHaveBeenCalled()
    expect(editor.status.value).toBe('saved')
  })

  it('conflito para de gravar até carregar a versão salva', async () => {
    const { source, save, editor, add, texts } = setup()
    save.mockRejectedValueOnce(new ConflictError())
    add('a')
    await vi.runAllTimersAsync()
    expect(editor.status.value).toBe('conflict')
    add('b')
    await vi.runAllTimersAsync()
    expect(save).toHaveBeenCalledTimes(1)
    source.value = map(4, ['x'])
    await nextTick()
    expect(texts()).toBe('ab')
    editor.reload()
    expect(texts()).toBe('x')
    expect(editor.canUndo.value).toBe(false)
  })

  it('falha de rede mantém a mudança e permite tentar de novo', async () => {
    const { save, editor, add } = setup()
    save.mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce(4)
    add('a')
    await vi.runAllTimersAsync()
    expect(editor.status.value).toBe('failed')
    expect(editor.isDirty()).toBe(true)
    await editor.flush()
    expect(editor.status.value).toBe('saved')
  })

  it('sem mudança pendente, adota a versão nova; mudança inválida não entra', async () => {
    const { source, editor, texts } = setup()
    source.value = map(4, ['x'])
    await nextTick()
    expect(texts()).toBe('x')
    expect(editor.apply({ ...editor.content.value, title: ' ' })).toBe(false)
    expect(editor.problem.value).toBe('Informe o nome do mapa')
    expect(editor.isDirty()).toBe(false)
  })
})
