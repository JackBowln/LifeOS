import { beforeEach, describe, expect, it } from 'vitest'
import type { CasaListLink, CasaShoppingItem, WorkspaceRole } from '@lifeos/contracts'
import { hashInviteToken } from '../domain/invites'
import { createCasaLinkService, type CasaLinkStore, type LinkAccess } from './casa-link.service'

const LIST = { workspaceId: 'ws1', listId: 'compras' }
const INVALID = { code: 'casa.link_invalid', message: 'Este link não vale mais.' }

const item = (id: string, over: Partial<CasaShoppingItem> = {}): CasaShoppingItem => ({
  id,
  workspaceId: 'ws1',
  name: id,
  qty: '2 kg',
  state: 'to_buy',
  schemaVersion: 1,
  createdBy: 'alice',
  updatedBy: 'alice',
  createdAt: '2026-12-31T09:00:00.000Z',
  updatedAt: '2026-12-31T09:00:00.000Z',
  version: 3,
  ...over,
})

describe('link da lista de compras (LIFE-122)', () => {
  let now: Date
  let roles: Record<string, WorkspaceRole>
  let lists: Record<string, string>
  let items: Record<string, CasaShoppingItem>
  let links: Record<string, CasaListLink>
  let audits: unknown[]
  let service: ReturnType<typeof createCasaLinkService>

  beforeEach(() => {
    now = new Date('2026-12-31T10:00:00.000Z')
    roles = { alice: 'owner', bob: 'editor', carol: 'viewer' }
    lists = { compras: 'Compras', farmacia: 'Farmácia' }
    items = {
      leite: item('leite', { state: 'bought', createdAt: '2026-12-31T09:01:00.000Z' }),
      arroz: item('arroz'),
      velho: item('velho', { state: 'removed' }),
      dipirona: item('dipirona', { listId: 'farmacia' }),
    }
    links = {}
    audits = []
    const open = (workspaceId: string, listId: string) =>
      Object.values(links).filter(
        (link) =>
          link.workspaceId === workspaceId && link.listId === listId && link.revokedAt === null,
      )
    const access = (id: string): LinkAccess | null => {
      const link = links[id]
      return link
        ? {
            link,
            creatorRole: roles[link.createdBy] ?? null,
            listName: lists[link.listId] ?? null,
          }
        : null
    }
    const store: CasaLinkStore = {
      role: async (_ws, uid) => roles[uid] ?? null,
      listName: async (_ws, listId) => lists[listId] ?? null,
      openLinks: async (ws, listId) => open(ws, listId),
      async replaceLinks(list, next, audit) {
        for (const link of open(list.workspaceId, list.listId)) link.revokedAt = audit.at
        if (next) links[next.id] = next.link
        audits.push(audit)
      },
      access: async (id) => access(id),
      visibleItems: async () => Object.values(items).filter(({ state }) => state !== 'removed'),
      async changeItem(id, itemId, change) {
        const next = change(access(id), items[itemId] ?? null)
        items[itemId] = next
      },
    }
    let n = 0
    service = createCasaLinkService({
      store,
      now: () => now,
      newToken: () => String(n++).padStart(43, 'a'),
    })
  })

  it('mostra só nome, validade e os itens daquela lista', async () => {
    const { token, expiresAt } = await service.create('bob', LIST)
    expect(expiresAt).toBe('2027-01-07T10:00:00.000Z')
    expect(await service.read(token)).toEqual({
      name: 'Compras',
      expiresAt,
      items: [
        { id: 'arroz', name: 'arroz', qty: '2 kg', bought: false },
        { id: 'leite', name: 'leite', qty: '2 kg', bought: true },
      ],
    })
  })

  it('guarda só o hash, também na auditoria', async () => {
    const { token } = await service.create('bob', LIST)
    expect(Object.keys(links)).toEqual([hashInviteToken(token)])
    expect(JSON.stringify([links, audits])).not.toContain(token)
    expect(audits).toMatchObject([{ action: 'casa.link_created', actorUid: 'bob' }])
  })

  it('marca e desmarca; repetir a mesma marca não grava', async () => {
    const { token } = await service.create('bob', LIST)
    await service.mark(token, 'arroz', true)
    expect(items.arroz).toMatchObject({
      state: 'bought',
      version: 4,
      updatedBy: 'link',
      createdBy: 'alice',
      name: 'arroz',
    })
    const marked = items.arroz
    await service.mark(token, 'arroz', true)
    expect(items.arroz).toBe(marked)
    await service.mark(token, 'arroz', false)
    expect(items.arroz).toMatchObject({ state: 'to_buy', version: 5 })
  })

  it.each(['dipirona', 'velho', 'inexistente'])('não alcança o item %s', async (id) => {
    const { token } = await service.create('bob', LIST)
    const before = structuredClone(items)
    await expect(service.mark(token, id, true)).rejects.toMatchObject({ code: 'casa.item_gone' })
    expect(items).toEqual(before)
  })

  it.each<[string, () => unknown]>([
    ['venceu', () => (now = new Date('2027-01-07T10:00:00.000Z'))],
    ['foi desligado', () => service.revoke('alice', LIST)],
    ['foi trocado por outro', () => service.create('alice', LIST)],
    ['quem criou virou leitor', () => (roles.bob = 'viewer')],
    ['quem criou saiu do espaço', () => delete roles.bob],
    ['a lista foi removida', () => delete lists.compras],
  ])('para de valer com a mesma resposta: %s', async (_name, change) => {
    const { token } = await service.create('bob', LIST)
    await change()
    await expect(service.read(token)).rejects.toMatchObject(INVALID)
    await expect(service.mark(token, 'arroz', true)).rejects.toMatchObject(INVALID)
    expect(items.arroz!.state).toBe('to_buy')
  })

  it.each(['', 'torto', 'b'.repeat(43)])('token que não existe: %j', async (token) => {
    await expect(service.read(token)).rejects.toMatchObject(INVALID)
    await expect(service.mark(token, 'arroz', true)).rejects.toMatchObject(INVALID)
  })

  it('leitor e quem não é do espaço não geram, não consultam nem desligam', async () => {
    const { token } = await service.create('bob', LIST)
    for (const uid of ['carol', 'estranho'])
      for (const action of ['create', 'status', 'revoke'] as const)
        await expect(service[action](uid, LIST)).rejects.toMatchObject({ code: 'space.forbidden' })
    await expect(service.read(token)).resolves.toBeDefined()
  })

  it('a situação só mostra link que funciona', async () => {
    expect(await service.status('alice', LIST)).toEqual({ expiresAt: null })
    const { expiresAt } = await service.create('bob', LIST)
    expect(await service.status('alice', LIST)).toEqual({ expiresAt })
    expect(await service.status('alice', { ...LIST, listId: 'farmacia' })).toEqual({
      expiresAt: null,
    })
    roles.bob = 'viewer'
    expect(await service.status('alice', LIST)).toEqual({ expiresAt: null })
  })

  it('não gera link para lista que a conta não tem', async () => {
    await expect(service.create('bob', { ...LIST, listId: 'nova' })).rejects.toMatchObject({
      code: 'casa.list_missing',
    })
  })
})
