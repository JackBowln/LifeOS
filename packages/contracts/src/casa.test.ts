import { describe, expect, it } from 'vitest'
import {
  CasaGroupSchema,
  CasaMoneyError,
  SaveSettlementInputSchema,
  SavePurchaseInputSchema,
  allocateShares,
  computeBalances,
  purchaseTotalCents,
  suggestTransfers,
} from './casa'

describe('allocateShares', () => {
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
