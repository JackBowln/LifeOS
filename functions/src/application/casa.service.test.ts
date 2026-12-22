import { describe, expect, it } from 'vitest'
import type { WorkspaceRole } from '@lifeos/contracts'
import type { SavePurchaseInput, SaveSettlementInput } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { createCasaService, type CasaStore } from './casa.service'

const NOW = new Date('2026-12-22T10:00:00Z')

function fakeStore(options: { roles?: Record<string, WorkspaceRole>; active?: string[] } = {}) {
  const roles = options.roles ?? { alice: 'owner', bob: 'editor', carol: 'viewer' }
  const active = new Set(options.active ?? ['ana', 'bruno', 'carla'])
  const written: Record<string, Record<string, unknown>> = {
    casaPurchases: {},
    casaSettlements: {},
  }
  let attempts = 0
  const store: CasaStore = {
    async role(_ws, uid) {
      return roles[uid] ?? null
    },
    async activePersonIds() {
      return active
    },
    async groupMemberIds(_ws, groupId) {
      return groupId === 'casal' ? ['ana', 'bruno', 'saiu'] : null
    },
    async createOnce(_ws, collection, record) {
      attempts += 1
      const table = written[collection]!
      if (table[record.id]) return { record: table[record.id] as typeof record, created: false }
      table[record.id] = record
      return { record, created: true }
    },
  }
  return { store, written, attempts: () => attempts }
}

const purchase = (over: Partial<SavePurchaseInput> = {}): SavePurchaseInput => ({
  workspaceId: 'ws1',
  purchaseId: 'buy-1',
  date: '2026-12-22',
  description: 'Mercado',
  currency: 'EUR',
  items: [{ name: 'Compras', unitCents: 1000, qty: 1, discountCents: 0 }],
  payerId: 'ana',
  participantIds: ['ana', 'bruno', 'carla'],
  split: { method: 'equal' },
  ...over,
})

describe('casa.service — compras', () => {
  it('calcula total e divisão no servidor e grava o rascunho com autoria', async () => {
    const { store, written } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    const saved = await service.savePurchase(purchase(), 'bob')
    expect(saved.totalCents).toBe(1000)
    expect(saved.shares).toEqual({ ana: 334, bruno: 333, carla: 333 })
    expect(saved.createdBy).toBe('bob')
    expect(written.casaPurchases!['buy-1']).toBeDefined()
  })

  it('reenviar o mesmo pedido não cria outra despesa', async () => {
    const { store, written } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    await service.savePurchase(purchase(), 'bob')
    const again = await service.savePurchase(purchase({ description: 'Outro texto' }), 'bob')
    expect(Object.keys(written.casaPurchases!)).toHaveLength(1)
    expect(again.description).toBe('Mercado')
  })

  it('leitor e não membro não gravam', async () => {
    const { store } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    await expect(service.savePurchase(purchase(), 'carol')).rejects.toMatchObject({
      code: 'space.forbidden',
    })
    await expect(service.savePurchase(purchase(), 'mallory')).rejects.toBeInstanceOf(DomainError)
  })

  it('recusa pagador ou participante que não é pessoa ativa do espaço', async () => {
    const { store, written } = fakeStore({ active: ['ana', 'bruno'] })
    const service = createCasaService({ store, now: () => NOW })
    await expect(service.savePurchase(purchase(), 'bob')).rejects.toMatchObject({
      code: 'casa.person_invalid',
    })
    expect(written.casaPurchases).toEqual({})
  })

  it('compra por casal divide só entre os membros ativos e guarda o casal', async () => {
    const { store } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    const items = [{ name: 'Compras', unitCents: 1001, qty: 1, discountCents: 0 }]
    const saved = await service.savePurchase(
      purchase({ groupId: 'casal', payerId: 'carla', participantIds: ['ana', 'bruno'], items }),
      'bob',
    )
    expect(saved.shares).toEqual({ ana: 501, bruno: 500 })
    expect(saved.groupId).toBe('casal')
  })

  it('recusa grupo inexistente ou com participantes diferentes dos membros', async () => {
    const { store, written } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    for (const over of [
      { groupId: 'outro', participantIds: ['ana', 'bruno'] },
      { groupId: 'casal', participantIds: ['ana'] },
      { groupId: 'casal', participantIds: ['ana', 'carla'] },
      { groupId: 'casal', participantIds: ['ana', 'bruno', 'carla'] },
    ]) {
      await expect(service.savePurchase(purchase(over), 'bob')).rejects.toMatchObject({
        code: 'casa.group_invalid',
      })
    }
    expect(written.casaPurchases).toEqual({})
  })

  it('divisão que não fecha não é gravada', async () => {
    const { store, written } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    await expect(
      service.savePurchase(
        purchase({ split: { method: 'fixed', cents: { ana: 500, bruno: 400, carla: 0 } } }),
        'bob',
      ),
    ).rejects.toMatchObject({ code: 'casa.split_mismatch' })
    expect(written.casaPurchases).toEqual({})
  })
})

describe('casa.service — acertos', () => {
  const settlement = (over: Partial<SaveSettlementInput> = {}): SaveSettlementInput => ({
    workspaceId: 'ws1',
    settlementId: 's-1',
    date: '2026-12-22',
    currency: 'EUR',
    fromId: 'bruno',
    toId: 'ana',
    cents: 333,
    ...over,
  })

  it('grava acerto de editor, sem tocar nas compras', async () => {
    const { store, written } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    const saved = await service.saveSettlement(settlement(), 'bob')
    expect(saved.cents).toBe(333)
    expect(written.casaPurchases).toEqual({})
  })

  it('recusa acerto de leitor e com pessoa inativa', async () => {
    const { store } = fakeStore({ active: ['ana'] })
    const service = createCasaService({ store, now: () => NOW })
    await expect(service.saveSettlement(settlement(), 'carol')).rejects.toMatchObject({
      code: 'space.forbidden',
    })
    await expect(service.saveSettlement(settlement(), 'bob')).rejects.toMatchObject({
      code: 'casa.person_invalid',
    })
  })
})
