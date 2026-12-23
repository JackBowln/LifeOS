import { describe, expect, it } from 'vitest'
import { DEFAULT_TODAY_LAYOUT } from '@lifeos/contracts'
import { moveWidget, setWidgetVisible, setWidgetWidth, TODAY_WIDGET_LABEL } from './today-layout'

const ids = (layout: { id: string }[]) => layout.map((item) => item.id)

describe('disposição do Hoje', () => {
  it('padrão mostra todos os blocos na ordem original', () => {
    expect(ids(DEFAULT_TODAY_LAYOUT)).toEqual([
      'atrasadas',
      'hoje',
      'caixa',
      'projetos',
      'musica',
      'urgentes',
      'habitos',
      'despesas',
      'folgas',
      'preferencias',
    ])
    expect(DEFAULT_TODAY_LAYOUT.every((item) => item.visible)).toBe(true)
  })

  it('todo bloco tem rótulo', () => {
    for (const item of DEFAULT_TODAY_LAYOUT) {
      expect(TODAY_WIDGET_LABEL[item.id]).toBeTruthy()
    }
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
    expect(hidden.filter((item) => item.visible)).toHaveLength(DEFAULT_TODAY_LAYOUT.length - 1)
    expect(DEFAULT_TODAY_LAYOUT.find((item) => item.id === 'caixa')?.visible).toBe(true)
  })

  it('muda a largura de um bloco sem alterar os demais', () => {
    const wide = setWidgetWidth(DEFAULT_TODAY_LAYOUT, 'caixa', 2)
    expect(wide.find((item) => item.id === 'caixa')?.width).toBe(2)
    expect(wide.find((item) => item.id === 'hoje')?.width).toBe(1)
  })
})
