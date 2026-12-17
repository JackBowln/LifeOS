import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TODAY_LAYOUT,
  TODAY_LAYOUT_STORAGE_KEY,
  moveWidget,
  parseTodayLayout,
  readTodayLayout,
  setWidgetVisible,
  setWidgetWidth,
  writeTodayLayout,
} from './today-layout'

const ids = (layout: { id: string }[]) => layout.map((item) => item.id)

describe('disposição do Hoje', () => {
  it('padrão mostra todos os blocos na ordem original', () => {
    expect(ids(DEFAULT_TODAY_LAYOUT)).toEqual([
      'atrasadas',
      'hoje',
      'caixa',
      'projetos',
      'urgentes',
      'preferencias',
    ])
    expect(DEFAULT_TODAY_LAYOUT.every((item) => item.visible)).toBe(true)
  })

  it('valores inválidos voltam ao padrão', () => {
    expect(parseTodayLayout('lixo')).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(parseTodayLayout(null)).toEqual(DEFAULT_TODAY_LAYOUT)
  })

  it('descarta ids desconhecidos e repetidos, e completa blocos faltantes no fim', () => {
    const layout = parseTodayLayout([
      { id: 'caixa', visible: false },
      { id: 'inexistente', visible: true },
      { id: 'caixa', visible: true },
      { id: 'atrasadas', visible: 'sim' },
      { id: 'hoje', visible: true },
    ])
    expect(layout).toEqual([
      { id: 'caixa', visible: false, width: 1 },
      { id: 'hoje', visible: true, width: 1 },
      { id: 'atrasadas', visible: true, width: 1 },
      { id: 'projetos', visible: true, width: 1 },
      { id: 'urgentes', visible: true, width: 2 },
      { id: 'preferencias', visible: true, width: 2 },
    ])
  })

  it('sobe e desce trocando com o vizinho; nas extremidades não muda', () => {
    const moved = moveWidget(DEFAULT_TODAY_LAYOUT, 'hoje', -1)
    expect(ids(moved).slice(0, 2)).toEqual(['hoje', 'atrasadas'])
    expect(moveWidget(DEFAULT_TODAY_LAYOUT, 'atrasadas', -1)).toBe(DEFAULT_TODAY_LAYOUT)
    expect(moveWidget(DEFAULT_TODAY_LAYOUT, 'preferencias', 1)).toBe(DEFAULT_TODAY_LAYOUT)
    expect(moveWidget(DEFAULT_TODAY_LAYOUT, 'hoje', 1)).not.toBe(DEFAULT_TODAY_LAYOUT)
  })

  it('oculta e mostra um bloco sem alterar os demais', () => {
    const hidden = setWidgetVisible(DEFAULT_TODAY_LAYOUT, 'caixa', false)
    expect(hidden.find((item) => item.id === 'caixa')?.visible).toBe(false)
    expect(hidden.filter((item) => item.visible)).toHaveLength(5)
    expect(DEFAULT_TODAY_LAYOUT.find((item) => item.id === 'caixa')?.visible).toBe(true)
  })

  it('largura padrão: indicadores em 1 coluna, listas em 2, e valor inválido volta ao padrão', () => {
    const widths = Object.fromEntries(DEFAULT_TODAY_LAYOUT.map((item) => [item.id, item.width]))
    expect(widths).toMatchObject({ atrasadas: 1, hoje: 1, urgentes: 2, preferencias: 2 })
    const layout = parseTodayLayout([
      { id: 'hoje', visible: true, width: 2 },
      { id: 'caixa', visible: true, width: 9 },
      { id: 'urgentes', visible: true },
    ])
    expect(layout.find((item) => item.id === 'hoje')?.width).toBe(2)
    expect(layout.find((item) => item.id === 'caixa')?.width).toBe(1)
    expect(layout.find((item) => item.id === 'urgentes')?.width).toBe(2)
  })

  it('muda a largura de um bloco sem alterar os demais', () => {
    const wide = setWidgetWidth(DEFAULT_TODAY_LAYOUT, 'caixa', 2)
    expect(wide.find((item) => item.id === 'caixa')?.width).toBe(2)
    expect(wide.find((item) => item.id === 'hoje')?.width).toBe(1)
  })

  it('grava e lê do armazenamento, tolerando armazenamento indisponível', () => {
    const store = new Map<string, string>()
    const fake = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    }
    const layout = setWidgetVisible(DEFAULT_TODAY_LAYOUT, 'urgentes', false)
    writeTodayLayout(fake, layout)
    expect(store.has(TODAY_LAYOUT_STORAGE_KEY)).toBe(true)
    expect(readTodayLayout(fake)).toEqual(layout)

    store.set(TODAY_LAYOUT_STORAGE_KEY, '{quebrado')
    expect(readTodayLayout(fake)).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(readTodayLayout(undefined)).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(() =>
      writeTodayLayout(
        {
          setItem: () => {
            throw new Error('cota cheia')
          },
        },
        layout,
      ),
    ).not.toThrow()
  })
})
