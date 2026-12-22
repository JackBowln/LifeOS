import { describe, expect, it } from 'vitest'
import { CASA_MAX_ITEMS, RECEIPT_MAX_BYTES, type ReceiptDraft } from '@lifeos/contracts'
import { receiptFileProblem, receiptRowsFromDraft } from './casa.receipt'

function draft(lines: ReceiptDraft['lines']): ReceiptDraft {
  return { rawText: '', lines, totalCents: null, warnings: [] }
}

describe('receiptRowsFromDraft', () => {
  it('transforma linhas em itens editáveis, com valor em texto', () => {
    const rows = receiptRowsFromDraft(draft([{ text: '  Arroz 5kg ', amountCents: 1250 }]))
    expect(rows).toEqual([{ name: 'Arroz 5kg', price: '12,50', qty: '1', discount: '' }])
  })

  it('deixa de fora linhas sem texto e valores que não são positivos', () => {
    const rows = receiptRowsFromDraft(
      draft([
        { text: '   ', amountCents: 300 },
        { text: 'Desconto', amountCents: -50 },
        { text: 'Zero', amountCents: 0 },
        { text: 'Leite', amountCents: 399 },
      ]),
    )
    expect(rows.map((row) => row.name)).toEqual(['Leite'])
  })

  it('respeita o limite de itens da Casa', () => {
    const many = Array.from({ length: CASA_MAX_ITEMS + 5 }, (_, i) => ({
      text: `Item ${i}`,
      amountCents: 100,
    }))
    expect(receiptRowsFromDraft(draft(many))).toHaveLength(CASA_MAX_ITEMS)
  })
})

describe('receiptFileProblem', () => {
  it('aceita JPEG e PNG pequenos', () => {
    expect(receiptFileProblem(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBeNull()
    expect(receiptFileProblem(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull()
  })

  it('recusa outros tipos de arquivo', () => {
    expect(receiptFileProblem(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toMatch(
      /JPEG ou PNG/,
    )
  })

  it('recusa foto acima de 4 MB', () => {
    const file = new File(['x'], 'grande.jpg', { type: 'image/jpeg' })
    Object.defineProperty(file, 'size', { value: RECEIPT_MAX_BYTES + 1 })
    expect(receiptFileProblem(file)).toMatch(/4 MB/)
  })
})
