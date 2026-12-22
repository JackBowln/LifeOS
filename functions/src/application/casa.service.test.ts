import { describe, expect, it } from 'vitest'
import type { CasaPurchase, WorkspaceRole } from '@lifeos/contracts'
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
    async personIds() {
      return new Set(['ana', 'bruno', 'carla'])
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
    async updatePurchase(_ws, id, change) {
      const table = written.casaPurchases!
      const next = change((table[id] as CasaPurchase | undefined) ?? null)
      table[id] = next
      return next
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

  it('guarda a categoria, e editar sem ela a retira (LIFE-16)', async () => {
    const { store } = fakeStore()
    const service = createCasaService({ store, now: () => NOW })
    const saved = await service.savePurchase(purchase({ category: 'groceries' }), 'bob')
    expect(saved.category).toBe('groceries')
    const edited = await service.savePurchase(purchase({ baseVersion: 0 }), 'bob')
    expect(edited).not.toHaveProperty('category')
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

describe('casa.service — edição de compra (LIFE-13)', () => {
  async function saved(active?: string[]) {
    const fake = fakeStore(active ? { active } : {})
    const service = createCasaService({ store: fake.store, now: () => NOW })
    await service.savePurchase(purchase(), 'alice')
    return { ...fake, service }
  }

  it('recalcula, sobe a versão e mantém a autoria', async () => {
    const { service, written } = await saved()
    const edited = await service.savePurchase(
      purchase({ baseVersion: 0, participantIds: ['ana', 'bruno'] }),
      'bob',
    )
    expect(edited).toMatchObject({
      shares: { ana: 500, bruno: 500 },
      createdBy: 'alice',
      updatedBy: 'bob',
      version: 1,
    })
    expect(edited).not.toHaveProperty('baseVersion')
    expect(written.casaPurchases!['buy-1']).toEqual(edited)
  })

  it('duas abas: a segunda edição sobre a mesma versão é recusada e nada muda', async () => {
    const { service, written } = await saved()
    const first = await service.savePurchase(purchase({ baseVersion: 0, description: 'A' }), 'bob')
    for (const uid of ['alice', 'bob']) {
      await expect(
        service.savePurchase(purchase({ baseVersion: 0, description: 'B' }), uid),
      ).rejects.toMatchObject({ code: 'casa.version_conflict' })
    }
    expect(written.casaPurchases!['buy-1']).toEqual(first)
  })

  it('reenviar a mesma edição após resposta perdida devolve o que foi gravado', async () => {
    const { service } = await saved()
    const input = purchase({ baseVersion: 0, description: 'A' })
    const first = await service.savePurchase(input, 'bob')
    expect(await service.savePurchase(input, 'bob')).toEqual(first)
  })

  it('morador que saiu continua na compra, mas não entra em outra', async () => {
    const active = ['ana', 'bruno', 'carla']
    const { store } = fakeStore({ active })
    let current = new Set(active)
    store.activePersonIds = async () => current
    const service = createCasaService({ store, now: () => NOW })
    await service.savePurchase(purchase(), 'bob')
    await service.savePurchase(purchase({ purchaseId: 'buy-2', participantIds: ['ana'] }), 'bob')
    current = new Set(['ana', 'bruno'])
    const edited = await service.savePurchase(purchase({ baseVersion: 0, description: 'A' }), 'bob')
    expect(edited.shares.carla).toBe(333)
    await expect(
      service.savePurchase(purchase({ purchaseId: 'buy-2', baseVersion: 0 }), 'bob'),
    ).rejects.toMatchObject({ code: 'casa.person_invalid' })
  })

  it('compra que não existe não é criada por uma edição', async () => {
    const { service, written } = await saved()
    await expect(
      service.savePurchase(purchase({ purchaseId: 'outra', baseVersion: 0 }), 'bob'),
    ).rejects.toMatchObject({ code: 'casa.version_conflict' })
    expect(Object.keys(written.casaPurchases!)).toEqual(['buy-1'])
  })

  it('leitor não edita', async () => {
    const { service } = await saved()
    await expect(service.savePurchase(purchase({ baseVersion: 0 }), 'carol')).rejects.toMatchObject(
      { code: 'space.forbidden' },
    )
  })
})

describe('casa.service — pagadores, taxas e exclusão (LIFE-81)', () => {
  const setup = () => {
    const fake = fakeStore({ active: ['ana', 'bruno'] })
    return { ...fake, service: createCasaService({ store: fake.store, now: () => NOW }) }
  }
  const two = purchase({ participantIds: ['ana', 'bruno'] })
  const extras = { discountCents: 0, deliveryCents: 200, bagCents: 0 }
  const payers = (ana: number, other: number, id = 'bruno') => [
    { personId: 'ana', cents: ana },
    { personId: id, cents: other },
  ]

  it('grava taxas e pagadores quando a soma fecha', async () => {
    const { service } = setup()
    const saved = await service.savePurchase({ ...two, extras, payers: payers(1000, 200) }, 'bob')
    expect(saved).toMatchObject({
      totalCents: 1200,
      extras,
      payers: payers(1000, 200),
      shares: { ana: 600, bruno: 600 },
    })
  })

  it('recusa soma que não fecha, pagador de fora e desconto maior que os itens', async () => {
    const { service, written } = setup()
    for (const [over, code] of [
      [{ payers: payers(500, 499) }, 'casa.payers_mismatch'],
      [{ payers: payers(500, 500, 'carla') }, 'casa.person_invalid'],
      [{ extras: { ...extras, discountCents: 1001 } }, 'casa.extras_invalid'],
    ] as const) {
      await expect(
        service.savePurchase({ ...two, ...over } as SavePurchaseInput, 'bob'),
      ).rejects.toMatchObject({ code })
    }
    expect(written.casaPurchases).toEqual({})
  })

  it('exclui guardando o registro, aceita repetição e impede editar depois', async () => {
    const { service, written } = setup()
    await service.savePurchase(two, 'alice')
    const target = { workspaceId: 'ws1', purchaseId: 'buy-1', baseVersion: 0 }
    await expect(service.deletePurchase(target, 'carol')).rejects.toMatchObject({
      code: 'space.forbidden',
    })
    await expect(
      service.deletePurchase({ ...target, baseVersion: 1 }, 'bob'),
    ).rejects.toMatchObject({ code: 'casa.version_conflict' })
    const deleted = await service.deletePurchase(target, 'bob')
    expect(deleted).toMatchObject({ deletedAt: NOW.toISOString(), updatedBy: 'bob', version: 1 })
    expect(await service.deletePurchase(target, 'bob')).toEqual(deleted)
    for (const baseVersion of [0, 1]) {
      await expect(service.savePurchase({ ...two, baseVersion }, 'bob')).rejects.toMatchObject({
        code: 'casa.version_conflict',
      })
    }
    // Um reenvio atrasado do registro não traz a compra de volta.
    await service.savePurchase(two, 'alice')
    expect(written.casaPurchases!['buy-1']).toEqual(deleted)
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

  it('quem saiu da casa com saldo ainda pode acertar, inclusive uma parte (LIFE-13)', async () => {
    const { store } = fakeStore({ active: ['ana'] })
    const service = createCasaService({ store, now: () => NOW })
    const saved = await service.saveSettlement(settlement({ cents: 100 }), 'bob')
    expect(saved).toMatchObject({ fromId: 'bruno', cents: 100 })
  })

  it('recusa acerto de leitor e com pessoa que não é da casa', async () => {
    const { store } = fakeStore({ active: ['ana'] })
    const service = createCasaService({ store, now: () => NOW })
    await expect(service.saveSettlement(settlement(), 'carol')).rejects.toMatchObject({
      code: 'space.forbidden',
    })
    await expect(service.saveSettlement(settlement({ fromId: 'x' }), 'bob')).rejects.toMatchObject({
      code: 'casa.person_invalid',
    })
  })
})
