import { describe, expect, it } from 'vitest'
import { parseReceiptText } from './receipt-parser'

describe('parseReceiptText', () => {
  it('separa itens e total quando a soma bate', () => {
    const draft = parseReceiptText(
      [
        'MERCADO EXEMPLO',
        'Pão de forma      2,49',
        'Leite 1L          0,89',
        'Iogurte           1,20',
        'Total            4,58',
      ].join('\n'),
    )
    expect(draft.lines).toEqual([
      { text: 'Pão de forma', amountCents: 249 },
      { text: 'Leite 1L', amountCents: 89 },
      { text: 'Iogurte', amountCents: 120 },
    ])
    expect(draft.totalCents).toBe(458)
    expect(draft.warnings).toEqual([])
  })

  it('lê milhar com ponto e centavos com vírgula', () => {
    const draft = parseReceiptText('Televisão 1.234,50\nTOTAL 1.234,50')
    expect(draft.lines).toEqual([{ text: 'Televisão', amountCents: 123450 }])
    expect(draft.totalCents).toBe(123450)
  })

  it('prefere TOTAL A PAGAR a um subtotal e não trata subtotal como item', () => {
    const draft = parseReceiptText(
      ['Arroz 3,10', 'Subtotal 3,10', 'IVA 0,00', 'TOTAL A PAGAR 3,10'].join('\n'),
    )
    expect(draft.lines).toEqual([{ text: 'Arroz', amountCents: 310 }])
    expect(draft.totalCents).toBe(310)
    expect(draft.warnings).toEqual([])
  })

  it('manda desconto para revisão, sem contar como item', () => {
    const draft = parseReceiptText(['Café 4,00', 'Desconto -0,50', 'TOTAL 3,50'].join('\n'))
    expect(draft.lines).toEqual([{ text: 'Café', amountCents: 400 }])
    // Desconto fica fora dos itens; a soma (4,00) difere do total (3,50), e isso também é avisado.
    expect(draft.warnings).toHaveLength(2)
    expect(draft.warnings[0]).toContain('Desconto')
    expect(draft.warnings[1]).toContain('difere do total em 50 centavo(s)')
  })

  it('avisa quando o total não aparece', () => {
    const draft = parseReceiptText('Sal 0,80\nAçúcar 1,10')
    expect(draft.totalCents).toBeNull()
    expect(draft.warnings).toEqual(['Total não encontrado. Confira o valor antes de salvar.'])
  })

  it('avisa quando a soma dos itens difere do total', () => {
    const draft = parseReceiptText('Sal 0,80\nTOTAL 1,00')
    expect(draft.warnings).toEqual(['A soma dos itens difere do total em 20 centavo(s). Confira.'])
  })

  it('texto sem valores vira aviso, sem itens', () => {
    const draft = parseReceiptText('Obrigado pela preferência')
    expect(draft.lines).toEqual([])
    expect(draft.totalCents).toBeNull()
    expect(draft.warnings[0]).toContain('Nenhum item')
  })
})
