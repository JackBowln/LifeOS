import { describe, expect, it } from 'vitest'
import type { CasaPurchase, SavePurchaseInput } from '@lifeos/contracts'
import { isSamePurchase } from './casa.retry'

const input: SavePurchaseInput = {
  workspaceId: 'ws1',
  purchaseId: 'buy-1',
  date: '2026-12-22',
  description: 'Mercado',
  currency: 'EUR',
  items: [{ name: 'Cesta', unitCents: 1000, qty: 1, discountCents: 0 }],
  payerId: 'ana',
  participantIds: ['ana', 'bruno'],
  split: { method: 'fixed', cents: { bruno: 400, ana: 600 } },
}
const saved: CasaPurchase = {
  id: 'buy-1',
  workspaceId: 'ws1',
  date: '2026-12-22',
  description: 'Mercado',
  currency: 'EUR',
  items: [{ discountCents: 0, name: 'Cesta', qty: 1, unitCents: 1000 }],
  payerId: 'ana',
  participantIds: ['ana', 'bruno'],
  split: { cents: { ana: 600, bruno: 400 }, method: 'fixed' },
  totalCents: 1000,
  shares: { ana: 600, bruno: 400 },
  schemaVersion: 1,
  createdBy: 'uid',
  createdAt: '2026-12-22T10:00:00.000Z',
}

describe('isSamePurchase', () => {
  it('ignora a ordem das chaves e os campos calculados pelo servidor', () => {
    expect(isSamePurchase(input, saved)).toBe(true)
  })

  it('ignora a lista concluída, que não volta na compra (LIFE-121)', () => {
    const fromList = { ...input, listId: 'compras', shoppingItemIds: ['i1'] }
    const stored = { ...saved, listItems: [{ name: 'Arroz', qty: '2 kg' }] }
    expect(isSamePurchase(fromList, stored)).toBe(true)
    expect(isSamePurchase({ ...fromList, description: 'Farmácia' }, stored)).toBe(false)
  })

  it('percebe mudança em texto, item ou divisão', () => {
    expect(isSamePurchase({ ...input, description: 'Farmácia' }, saved)).toBe(false)
    expect(
      isSamePurchase({ ...input, items: [{ ...input.items[0]!, unitCents: 900 }] }, saved),
    ).toBe(false)
    expect(isSamePurchase({ ...input, split: { method: 'equal' } }, saved)).toBe(false)
  })
})
