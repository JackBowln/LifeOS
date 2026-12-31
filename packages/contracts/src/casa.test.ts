import { describe, expect, it } from 'vitest'
import {
  CasaGroupSchema,
  CasaMoneyError,
  SaveSettlementInputSchema,
  SavePurchaseInputSchema,
  type CasaSimpleSplit,
  type CasaSplit,
  checkPayers,
  computeBalances,
  itemsWithExtras,
  purchaseLines,
  purchaseShares,
  purchaseTotalCents,
  splitAmount,
  suggestTransfers,
} from './casa'

/** Só os centavos de cada pessoa. */
const allocateShares = (total: number, ids: string[], split: CasaSimpleSplit) =>
  Object.fromEntries(Object.entries(splitAmount(total, ids, split)).map(([id, p]) => [id, p.cents]))

describe('splitAmount', () => {
  it('10,00 entre três pessoas dá 3,34 + 3,33 + 3,33, na ordem da lista', () => {
    const shares = allocateShares(1000, ['ana', 'bruno', 'carla'], { method: 'equal' })
    expect(shares).toEqual({ ana: 334, bruno: 333, carla: 333 })
  })

  it('o centavo que sobra vai para quem está primeiro na lista', () => {
    const shares = allocateShares(1000, ['carla', 'ana', 'bruno'], { method: 'equal' })
    expect(shares).toEqual({ carla: 334, ana: 333, bruno: 333 })
  })

  it('percentual: pontos básicos somam 10000 e o resto é distribuído sem perder centavo', () => {
    expect(
      allocateShares(1000, ['a', 'b', 'c'], {
        method: 'percentage',
        bps: { a: 3333, b: 3333, c: 3334 },
      }),
    ).toEqual({ a: 334, b: 333, c: 333 })
    expect(
      allocateShares(1000, ['a', 'b'], { method: 'percentage', bps: { a: 5000, b: 5000 } }),
    ).toEqual({ a: 500, b: 500 })
  })

  it('percentual que não soma 100% é recusado', () => {
    expect(() =>
      allocateShares(1000, ['a', 'b'], { method: 'percentage', bps: { a: 5000, b: 4000 } }),
    ).toThrow(CasaMoneyError)
  })

  it('valores fixos têm que somar exatamente o total', () => {
    expect(
      allocateShares(1000, ['a', 'b'], { method: 'fixed', cents: { a: 600, b: 400 } }),
    ).toEqual({
      a: 600,
      b: 400,
    })
    expect(() =>
      allocateShares(1000, ['a', 'b'], { method: 'fixed', cents: { a: 600, b: 399 } }),
    ).toThrow(CasaMoneyError)
  })

  it('chaves do rateio têm que ser exatamente os participantes', () => {
    expect(() =>
      allocateShares(1000, ['a', 'b'], { method: 'fixed', cents: { a: 500, c: 500 } }),
    ).toThrow(CasaMoneyError)
  })

  it('a soma das partes é sempre igual ao total, para vários totais e tamanhos de grupo', () => {
    for (let total = 0; total <= 300; total += 7) {
      for (let size = 1; size <= 7; size += 1) {
        const ids = Array.from({ length: size }, (_, index) => `p${index}`)
        const shares = allocateShares(total, ids, { method: 'equal' })
        const sum = Object.values(shares).reduce((acc, value) => acc + value, 0)
        expect(sum).toBe(total)
      }
    }
  })
})

describe('quantidade, peso e fixo mais partes (LIFE-13)', () => {
  it('quantidade e peso dividem na proporção, e quem tem zero não leva centavo', () => {
    expect(
      allocateShares(1000, ['a', 'b', 'c'], {
        method: 'quantity',
        parts: { a: 0, b: 1000, c: 2000 },
      }),
    ).toEqual({ a: 0, b: 334, c: 666 })
    expect(
      allocateShares(1000, ['a', 'b'], { method: 'weight', parts: { a: 1500, b: 2500 } }),
    ).toEqual({ a: 375, b: 625 })
    expect(
      allocateShares(1, ['a', 'b', 'c'], {
        method: 'percentage',
        bps: { a: 0, b: 5000, c: 5000 },
      }),
    ).toEqual({ a: 0, b: 1, c: 0 })
  })

  it('misto: desconta os fixos e divide o resto pelas partes', () => {
    const split: CasaSimpleSplit = {
      method: 'combo',
      cents: { a: 300, b: 0, c: 0 },
      parts: { a: 0, b: 1000, c: 2000 },
    }
    expect(allocateShares(1000, ['a', 'b', 'c'], split)).toEqual({ a: 300, b: 234, c: 466 })
    // Fixos acima do total, ou resto sem ninguém para pagar.
    expect(() => allocateShares(200, ['a', 'b', 'c'], split)).toThrow(CasaMoneyError)
    expect(() =>
      allocateShares(1000, ['a'], { method: 'combo', cents: { a: 300 }, parts: { a: 0 } }),
    ).toThrow(CasaMoneyError)
  })

  it('sem nenhuma parte, a divisão é recusada', () => {
    expect(() =>
      allocateShares(1000, ['a', 'b'], { method: 'weight', parts: { a: 0, b: 0 } }),
    ).toThrow(CasaMoneyError)
  })

  it('continua exata com valores e partes no limite', () => {
    const shares = allocateShares(1_000_000_000, ['a', 'b', 'c'], {
      method: 'weight',
      parts: { a: 999_999_999, b: 999_999_998, c: 1 },
    })
    expect(Object.values(shares).reduce((sum, cents) => sum + cents, 0)).toBe(1_000_000_000)
  })
})

describe('compra com desconto, devolução e divisão por item (LIFE-13)', () => {
  const item = (name: string, unitCents: number, qty = 1, discountCents = 0) => ({
    name,
    unitCents,
    qty,
    discountCents,
  })
  const everyone = ['ana', 'bruno', 'carla']

  it('por item: cada um paga só o que divide, já com o desconto do item', () => {
    const purchase = {
      items: [item('Vinho', 1000, 2, 101), item('Pão', 100)],
      participantIds: everyone,
      split: {
        method: 'items',
        items: [
          { participantIds: ['ana', 'bruno'], split: { method: 'equal' } },
          { participantIds: ['bruno'], split: { method: 'equal' } },
        ],
      } satisfies CasaSplit,
    }
    expect(purchaseShares(purchase)).toEqual({ ana: 950, bruno: 1049, carla: 0 })
    expect(purchaseLines(purchase).map((line) => line.totalCents)).toEqual([1899, 100])
  })

  it('por item: recusa item sem divisão e pessoa de fora da compra', () => {
    const entry = { participantIds: ['ana'], split: { method: 'equal' as const } }
    const shares = (items: CasaSplit & { method: 'items' }) => () =>
      purchaseShares({ items: [item('A', 1), item('B', 1)], participantIds: ['ana'], split: items })
    expect(shares({ method: 'items', items: [entry] })).toThrow(CasaMoneyError)
    expect(
      shares({ method: 'items', items: [entry, { ...entry, participantIds: ['bruno'] }] }),
    ).toThrow(CasaMoneyError)
  })

  it('devolução inverte os valores, e comprar e devolver zera os saldos', () => {
    const buy = { items: [item('Cesta', 1000)], participantIds: everyone }
    const refund = { items: [item('Cesta', -1000)], participantIds: everyone }
    const split = { method: 'equal' as const }
    expect(purchaseTotalCents(refund.items)).toBe(-1000)
    expect(purchaseShares({ ...refund, split })).toEqual({ ana: -334, bruno: -333, carla: -333 })
    const entry = (purchase: typeof buy) => ({
      currency: 'EUR',
      payerId: 'ana',
      totalCents: purchaseTotalCents(purchase.items),
      shares: purchaseShares({ ...purchase, split }),
    })
    expect(computeBalances([entry(buy), entry(refund)], []).EUR).toEqual({
      ana: 0,
      bruno: 0,
      carla: 0,
    })
  })

  it('devolução não aceita desconto', () => {
    expect(() => purchaseTotalCents([item('X', -100, 1, 1)])).toThrow(CasaMoneyError)
  })

  it('pagamento parcial deixa só o resto em aberto', () => {
    const purchase = {
      currency: 'EUR',
      payerId: 'ana',
      totalCents: 1000,
      shares: { ana: 500, bruno: 500 },
    }
    const paid = { currency: 'EUR', fromId: 'bruno', toId: 'ana', cents: 200 }
    const { EUR } = computeBalances([purchase], [paid])
    expect(suggestTransfers(EUR!)).toEqual([{ fromId: 'bruno', toId: 'ana', cents: 300 }])
  })
})

describe('taxas, quantidade decimal e vários pagadores (LIFE-81)', () => {
  const item = (unitCents: number, qty = 1) => ({ name: 'X', unitCents, qty, discountCents: 0 })
  const extras = (discountCents: number, deliveryCents = 0, bagCents = 0) => ({
    discountCents,
    deliveryCents,
    bagCents,
  })

  it('quantidade decimal arredonda ao centavo, igual na compra e na devolução', () => {
    expect(purchaseTotalCents([item(999, 0.35)])).toBe(350)
    expect(purchaseTotalCents([item(5, 0.5)])).toBe(3)
    expect(purchaseTotalCents([item(-5, 0.5)])).toBe(-3)
    // 1,005 × 100 em ponto flutuante daria 100,49999.
    expect(purchaseTotalCents([item(100, 1.005)])).toBe(101)
  })

  it('taxas e desconto entram no total e são divididos na proporção dos itens', () => {
    const items = [item(3000), item(1000), item(-500)]
    expect(purchaseTotalCents(items, extras(0, 301, 100))).toBe(3901)
    expect(itemsWithExtras(items, extras(0, 301, 100))).toEqual([
      { totalCents: 3301, extraCents: 301 },
      { totalCents: 1100, extraCents: 100 },
      { totalCents: -500, extraCents: 0 },
    ])
    expect(itemsWithExtras([item(100), item(100)], extras(200))).toEqual([
      { totalCents: 0, extraCents: -100 },
      { totalCents: 0, extraCents: -100 },
    ])
  })

  it('na divisão por item, a soma das partes continua igual ao total', () => {
    const purchase = {
      items: [item(1001), item(333, 0.333), item(77)],
      extras: extras(50, 299, 10),
      participantIds: ['a', 'b', 'c'],
      split: {
        method: 'items' as const,
        items: [['a', 'b', 'c'], ['b'], ['a', 'c']].map((participantIds) => ({
          participantIds,
          split: { method: 'equal' as const },
        })),
      },
    }
    const sum = Object.values(purchaseShares(purchase)).reduce((acc, cents) => acc + cents, 0)
    expect(sum).toBe(purchaseTotalCents(purchase.items, purchase.extras))
  })

  it('recusa desconto maior que os itens e taxa sem item comprado', () => {
    expect(() => purchaseTotalCents([item(100)], extras(101))).toThrow('casa.extras_invalid')
    expect(() => purchaseTotalCents([item(-100)], extras(0, 50))).toThrow('casa.extras_invalid')
  })

  it('cada pagador recebe crédito pelo que pagou, e a devolução inverte', () => {
    const payers = [
      { personId: 'ana', cents: 700 },
      { personId: 'bruno', cents: 300 },
    ]
    const buy = {
      currency: 'EUR',
      payerId: 'ana',
      payers,
      totalCents: 1000,
      shares: { ana: 500, bruno: 500 },
    }
    expect(computeBalances([buy], []).EUR).toEqual({ ana: 200, bruno: -200 })
    const refund = { ...buy, totalCents: -1000, shares: { ana: -500, bruno: -500 } }
    expect(computeBalances([buy, refund], []).EUR).toEqual({ ana: 0, bruno: 0 })

    expect(() => checkPayers({ payerId: 'ana', payers }, 1000)).not.toThrow()
    expect(() => checkPayers({ payerId: 'ana', payers }, 999)).toThrow('casa.payers_mismatch')
    expect(() => checkPayers({ payerId: 'bruno', payers }, 1000)).toThrow('casa.payers_mismatch')
  })
})

describe('purchaseTotalCents', () => {
  it('soma preço × quantidade menos desconto de cada item', () => {
    expect(
      purchaseTotalCents([
        { name: 'Pão', unitCents: 250, qty: 2, discountCents: 50 },
        { name: 'Leite', unitCents: 89, qty: 1, discountCents: 0 },
      ]),
    ).toBe(539)
  })

  it('desconto maior que o valor do item é recusado', () => {
    expect(() =>
      purchaseTotalCents([{ name: 'X', unitCents: 100, qty: 1, discountCents: 101 }]),
    ).toThrow(CasaMoneyError)
  })
})

describe('computeBalances e suggestTransfers', () => {
  it('compra dividida e um acerto zeram o saldo entre duas pessoas', () => {
    const purchase = {
      currency: 'EUR',
      payerId: 'ana',
      totalCents: 1000,
      shares: { ana: 334, bruno: 333, carla: 333 },
    }
    const before = computeBalances([purchase], [])
    expect(before.EUR).toEqual({ ana: 666, bruno: -333, carla: -333 })
    expect(suggestTransfers(before.EUR!)).toEqual([
      { fromId: 'bruno', toId: 'ana', cents: 333 },
      { fromId: 'carla', toId: 'ana', cents: 333 },
    ])

    const after = computeBalances(
      [purchase],
      [
        { currency: 'EUR', fromId: 'bruno', toId: 'ana', cents: 333 },
        { currency: 'EUR', fromId: 'carla', toId: 'ana', cents: 333 },
      ],
    )
    expect(after.EUR).toEqual({ ana: 0, bruno: 0, carla: 0 })
  })

  it('moedas diferentes não se misturam', () => {
    const balances = computeBalances(
      [
        { currency: 'EUR', payerId: 'a', totalCents: 500, shares: { a: 250, b: 250 } },
        { currency: 'BRL', payerId: 'b', totalCents: 800, shares: { a: 400, b: 400 } },
      ],
      [],
    )
    expect(balances.EUR).toEqual({ a: 250, b: -250 })
    expect(balances.BRL).toEqual({ a: -400, b: 400 })
  })

  it('o acerto sugerido sempre zera os saldos de cada moeda', () => {
    const balances = { a: 500, b: -200, c: -300 }
    const transfers = suggestTransfers(balances)
    const net: Record<string, number> = { ...balances }
    for (const t of transfers) {
      net[t.fromId] = (net[t.fromId] ?? 0) + t.cents
      net[t.toId] = (net[t.toId] ?? 0) - t.cents
    }
    expect(Object.values(net).every((cents) => cents === 0)).toBe(true)
  })
})

describe('contratos de gravação', () => {
  const base = {
    workspaceId: 'ws1',
    purchaseId: 'p1',
    date: '2026-12-22',
    description: 'Mercado',
    currency: 'EUR',
    items: [{ name: 'Pão', unitCents: 249, qty: 1, discountCents: 0 }],
    payerId: 'ana',
    participantIds: ['ana', 'bruno'],
    split: { method: 'equal' as const },
  }

  it('compra aceita pedido válido e recusa participante repetido', () => {
    expect(SavePurchaseInputSchema.safeParse(base).success).toBe(true)
    expect(
      SavePurchaseInputSchema.safeParse({ ...base, participantIds: ['ana', 'ana'] }).success,
    ).toBe(false)
  })

  it('quantidade aceita até três casas, e pagador não se repete', () => {
    const parse = (over: object) => SavePurchaseInputSchema.safeParse({ ...base, ...over }).success
    // Lista concluída (LIFE-121): lista e itens juntos, sem repetir, e nunca numa edição.
    const list = { listId: 'compras', shoppingItemIds: ['i1', 'i2'] }
    expect(parse(list)).toBe(true)
    expect(parse({ listId: 'compras' })).toBe(false)
    expect(parse({ shoppingItemIds: ['i1'] })).toBe(false)
    expect(parse({ ...list, shoppingItemIds: ['i1', 'i1'] })).toBe(false)
    expect(parse({ ...list, baseVersion: 0 })).toBe(false)
    const withQty = (qty: number) => parse({ items: [{ ...base.items[0]!, qty }] })
    expect([0.001, 0.35, 1.005, 2.675, 999].map(withQty)).toEqual(Array(5).fill(true))
    expect([0, -1, 0.0005, 1.2345, 1000].map(withQty)).toEqual(Array(5).fill(false))
    const payer = (personId: string) => ({ personId, cents: 1 })
    expect(parse({ payers: [payer('ana'), payer('bruno')] })).toBe(true)
    expect(parse({ payers: [payer('ana'), payer('ana')] })).toBe(false)
  })

  it('casal exige duas pessoas, grupo aceita uma, e membro repetido é recusado', () => {
    const at = '2026-12-22T10:00:00.000Z'
    const group = (kind: string, memberIds: string[]) =>
      CasaGroupSchema.safeParse({
        id: 'g1',
        workspaceId: 'ws1',
        name: 'Ana e Bruno',
        kind,
        memberIds,
        active: true,
        schemaVersion: 1,
        createdBy: 'alice',
        updatedBy: 'alice',
        createdAt: at,
        updatedAt: at,
        version: 0,
      }).success
    expect(group('couple', ['ana', 'bruno'])).toBe(true)
    expect(group('couple', ['ana'])).toBe(false)
    expect(group('group', ['ana'])).toBe(true)
    expect(group('group', [])).toBe(false)
    expect(group('group', ['ana', 'ana'])).toBe(false)
  })

  it('acerto recusa quem paga e quem recebe sendo a mesma pessoa', () => {
    const settlement = {
      workspaceId: 'ws1',
      settlementId: 's1',
      date: '2026-12-22',
      currency: 'EUR',
      fromId: 'ana',
      toId: 'ana',
      cents: 100,
    }
    expect(SaveSettlementInputSchema.safeParse(settlement).success).toBe(false)
    expect(SaveSettlementInputSchema.safeParse({ ...settlement, toId: 'bruno' }).success).toBe(true)
  })
})
