import { describe, expect, it } from 'vitest'
import { DEFAULT_TODAY_LAYOUT } from '@lifeos/contracts'
import { placeWidget, setWidgetVisible, setWidgetWidth, TODAY_WIDGET_LABEL } from './today-layout'

const ids = (layout: { id: string }[]) => layout.map((item) => item.id)

describe('disposição do Hoje', () => {
  it('padrão mostra os blocos na ordem original, menos o do GitHub, que é opcional', () => {
    expect(ids(DEFAULT_TODAY_LAYOUT)).toEqual([
      'urgentes',
      'atrasadas',
      'hoje',
      'caixa',
      'projetos',
      'musica',
      'habitos',
      'despesas',
      'folgas',
      'preferencias',
      'github',
    ])
    expect(ids(DEFAULT_TODAY_LAYOUT.filter((item) => !item.visible))).toEqual(['github'])
  })

  it('todo bloco tem rótulo', () => {
    for (const item of DEFAULT_TODAY_LAYOUT) {
      expect(TODAY_WIDGET_LABEL[item.id]).toBeTruthy()
    }
  })

  it('põe o bloco em qualquer posição, inclusive nas pontas', () => {
    const last = DEFAULT_TODAY_LAYOUT.length - 1
    expect(ids(placeWidget(DEFAULT_TODAY_LAYOUT, 'hoje', 0)).slice(0, 2)).toEqual([
      'hoje',
      'urgentes',
    ])
    expect(ids(placeWidget(DEFAULT_TODAY_LAYOUT, 'urgentes', last)).at(-1)).toBe('urgentes')
    expect(placeWidget(DEFAULT_TODAY_LAYOUT, 'hoje', 2)).toEqual(DEFAULT_TODAY_LAYOUT)
    expect(placeWidget(DEFAULT_TODAY_LAYOUT, 'urgentes', -1)).toEqual(DEFAULT_TODAY_LAYOUT)
    // Depois de Preferências só há o cartão escondido: a ordem do que se vê não muda.
    const seen = (layout: typeof DEFAULT_TODAY_LAYOUT) => ids(layout.filter((item) => item.visible))
    expect(seen(placeWidget(DEFAULT_TODAY_LAYOUT, 'preferencias', 99))).toEqual(
      seen(DEFAULT_TODAY_LAYOUT),
    )
  })

  it('conta só os blocos visíveis: um passo pula os escondidos', () => {
    const layout = (['atrasadas', 'hoje', 'caixa', 'projetos'] as const).map((id) => ({
      id,
      visible: id !== 'hoje' && id !== 'caixa',
      width: 1 as const,
    }))
    const visible = (moved: typeof layout) => ids(moved.filter((item) => item.visible))
    const after = placeWidget(layout, 'atrasadas', 1) as typeof layout
    expect(visible(after)).toEqual(['projetos', 'atrasadas'])
    expect(visible(placeWidget(after, 'atrasadas', 0) as typeof layout)).toEqual([
      'atrasadas',
      'projetos',
    ])
    expect(after).toHaveLength(4)
  })

  it('oculta e mostra um bloco sem alterar os demais', () => {
    const hidden = setWidgetVisible(DEFAULT_TODAY_LAYOUT, 'caixa', false)
    expect(hidden.find((item) => item.id === 'caixa')?.visible).toBe(false)
    expect(hidden.filter((item) => item.id !== 'caixa')).toEqual(
      DEFAULT_TODAY_LAYOUT.filter((item) => item.id !== 'caixa'),
    )
    expect(DEFAULT_TODAY_LAYOUT.find((item) => item.id === 'caixa')?.visible).toBe(true)
  })

  it('muda a largura de um bloco sem alterar os demais', () => {
    const wide = setWidgetWidth(DEFAULT_TODAY_LAYOUT, 'caixa', 2)
    expect(wide.find((item) => item.id === 'caixa')?.width).toBe(2)
    expect(wide.find((item) => item.id === 'hoje')?.width).toBe(1)
  })
})
