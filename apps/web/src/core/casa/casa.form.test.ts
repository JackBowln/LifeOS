import { describe, expect, it } from 'vitest'
import {
  purchaseShares,
  purchaseTotalCents,
  type CasaPurchase,
  type CasaSplit,
} from '@lifeos/contracts'
import {
  emptyRow,
  extrasToFields,
  purchaseToFields,
  readItemSplits,
  readExtras,
  readItems,
  readPayers,
  readSplit,
  settlementCents,
} from './casa.form'
import { explainPurchase, explainTotal } from './casa.explain'

const nameOf = (id: string) => id.toUpperCase()
const ids = ['ana', 'bruno']
const money = (cents: number) => (cents / 100).toFixed(2)

function stored(split: CasaSplit): CasaPurchase {
  const items = [
    { name: 'Vinho', unitCents: 1001, qty: 1, discountCents: 0 },
    { name: 'Pão', unitCents: -200, qty: 2, discountCents: 0 },
    { name: 'Queijo', unitCents: 0, qty: 0.35, discountCents: 0 },
  ]
  return {
    id: 'c1',
    workspaceId: 'ws1',
    date: '2026-12-22',
    description: 'Mercado',
    currency: 'EUR',
    items,
    totalCents: purchaseTotalCents(items),
    payerId: 'ana',
    participantIds: ids,
    split,
    shares: purchaseShares({ items, participantIds: ids, split }),
    schemaVersion: 1,
    createdBy: 'uid',
    createdAt: '2026-12-22T10:00:00.000Z',
  }
}

describe('formulário de compra da Casa', () => {
  it('abrir para editar e ler de volta não muda nada, em todas as formas', () => {
    const parts = { ana: 1500, bruno: 250 }
    const splits: CasaSplit[] = [
      { method: 'equal' },
      { method: 'percentage', bps: { ana: 3333, bruno: 6667 } },
      { method: 'fixed', cents: { ana: 1, bruno: 600 } },
      { method: 'quantity', parts },
      { method: 'weight', parts },
      { method: 'combo', cents: { ana: 100, bruno: 0 }, parts },
      {
        method: 'items',
        items: [
          { participantIds: ['bruno'], split: { method: 'equal' } },
          { participantIds: ids, split: { method: 'weight', parts } },
          { participantIds: ids, split: { method: 'equal' } },
        ],
      },
    ]
    for (const split of splits) {
      const purchase = stored(split)
      const fields = purchaseToFields(purchase)
      const read = readItems(fields.items)
      if (typeof read === 'string') throw new Error(read)
      expect(read.map(({ item }) => item)).toEqual(purchase.items)
      expect(
        fields.method === 'items'
          ? readItemSplits(fields.items, ids, nameOf)
          : readSplit(fields.split, ids, nameOf),
      ).toEqual(split)
    }
  })

  it('diz onde está o problema', () => {
    const row = { ...emptyRow(), name: 'Pão', price: '1,00' }
    expect(readItems([{ ...row, price: 'x' }])).toBe('Preço inválido em "Pão".')
    expect(readItems([emptyRow()])).toMatch(/pelo menos um item/)
    expect(readItemSplits([{ ...row, excluded: ids }], ids, nameOf)).toMatch(/^Em "Pão": escolha/)
    expect(
      readSplit({ method: 'weight', weights: {}, parts: { ana: '1,2345' } }, ids, nameOf),
    ).toBe('Peso inválido para ANA.')
  })

  it('taxas e desconto: vazio não grava nada, e o que foi gravado volta igual', () => {
    expect(readExtras({ discount: '', delivery: '0', bags: '' })).toBeUndefined()
    expect(readExtras({ discount: 'x', delivery: '', bags: '' })).toBe('Desconto geral inválido.')
    const extras = { discountCents: 150, deliveryCents: 0, bagCents: 10 }
    expect(readExtras(extrasToFields(extras))).toEqual(extras)
  })

  it('pagadores: precisam somar o total, e um só vira pagador único', () => {
    const read = (texts: Record<string, string>, total = 1000) =>
      readPayers(texts, ids, total, nameOf, money)
    const both = [
      { personId: 'ana', cents: 600 },
      { personId: 'bruno', cents: 400 },
    ]
    expect(read({ ana: '6,00', bruno: '4' })).toEqual({ payerId: 'ana', payers: both })
    expect(read({ ana: '6,00', bruno: '4' }, -1000)).toEqual({ payerId: 'ana', payers: both })
    expect(read({ bruno: '10,00' })).toEqual({ payerId: 'bruno' })
    expect(read({ ana: '6,00' })).toBe('Os pagamentos somam 6.00, e o total da compra é 10.00.')
  })

  it('acerto parcial: vazio paga tudo, e não passa do que é devido', () => {
    expect(settlementCents('', 500)).toBe(500)
    expect(settlementCents('2,00', 500)).toBe(200)
    expect(settlementCents('5,01', 500)).toBeNull()
    expect(settlementCents('0', 500)).toBeNull()
  })
})

describe('explainPurchase', () => {
  it('mostra a conta de cada item, com o centavo do arredondamento', () => {
    const split: CasaSplit = {
      method: 'items',
      items: [
        { participantIds: ids, split: { method: 'equal' } },
        { participantIds: ['bruno'], split: { method: 'equal' } },
        { participantIds: ['bruno'], split: { method: 'equal' } },
      ],
    }
    const purchase = stored(split)
    const shares = explainPurchase(purchase, money, 'pt-BR')
    expect(shares).toEqual([
      {
        personId: 'ana',
        cents: 501,
        steps: ['Vinho: 10.01 ÷ 2 + 1 centavo do arredondamento = 5.01'],
      },
      {
        personId: 'bruno',
        cents: 100,
        steps: ['Vinho: 10.01 ÷ 2 = 5.00', 'Pão: -4.00 ÷ 1 = -4.00', 'Queijo: 0.00 ÷ 1 = 0.00'],
      },
    ])
    expect(Object.fromEntries(shares.map((share) => [share.personId, share.cents]))).toEqual(
      purchase.shares,
    )
  })

  it('mostra taxas e desconto no total e em cada item', () => {
    const items = [{ name: 'Vinho', unitCents: 1000, qty: 1, discountCents: 0 }]
    const extras = { discountCents: 100, deliveryCents: 300, bagCents: 0 }
    expect(explainTotal({ items, extras }, money)).toBe(
      'Itens 10.00 + entrega 3.00 − desconto 1.00 = 12.00',
    )
    expect(explainTotal({ items }, money)).toBeNull()
    const split: CasaSplit = {
      method: 'items',
      items: [{ participantIds: ids, split: { method: 'equal' } }],
    }
    const [ana] = explainPurchase({ items, extras, participantIds: ids, split }, money, 'pt-BR')
    expect(ana?.steps).toEqual(['Vinho (com 2.00 de taxas e desconto): 12.00 ÷ 2 = 6.00'])
  })

  it('explica peso e valor fixo com partes', () => {
    const steps = (split: CasaSplit) =>
      explainPurchase(stored(split), money, 'pt-BR').map((share) => share.steps[0])
    expect(steps({ method: 'weight', parts: { ana: 1500, bruno: 500 } })).toEqual([
      'peso 1,5 de 2 em 6.01 + 1 centavo do arredondamento',
      'peso 0,5 de 2 em 6.01',
    ])
    expect(
      steps({ method: 'combo', cents: { ana: 101, bruno: 0 }, parts: { ana: 0, bruno: 1000 } }),
    ).toEqual(['1.01 de valor fixo', '1 de 1 partes do resto (5.00)'])
  })
})
