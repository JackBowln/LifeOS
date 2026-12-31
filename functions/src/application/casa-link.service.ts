import {
  CASA_DEFAULT_LIST_ID,
  CASA_LINK_DAYS,
  InviteTokenSchema,
  type CasaListInput,
  type CasaListLink,
  type CasaListLinkStatus,
  type CasaSharedList,
  type CasaShoppingItem,
  type CreatedCasaListLink,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { hashInviteToken } from '../domain/invites'
import { canWriteRecords } from '../domain/roles'
import type { AuditEntry } from './ports'

const DAY_MS = 24 * 60 * 60 * 1000
/** Quem marca pelo link não tem conta. */
const CASA_LINK_AUTHOR = 'link'

/** Tudo o que decide se um link ainda vale, lido de uma vez. */
export interface LinkAccess {
  link: CasaListLink
  /** Papel atual de quem criou o link. */
  creatorRole: WorkspaceRole | null
  /** Nulo se a lista não existe ou foi removida. */
  listName: string | null
}

export interface CasaLinkStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  listName(workspaceId: string, listId: string): Promise<string | null>
  /** Links da lista que ninguém desligou, inclusive os vencidos. */
  openLinks(workspaceId: string, listId: string): Promise<CasaListLink[]>
  /** Desliga os links abertos da lista e, com `next`, grava o novo junto. */
  replaceLinks(
    list: CasaListInput,
    next: { id: string; link: CasaListLink } | null,
    audit: AuditEntry,
  ): Promise<void>
  access(id: string): Promise<LinkAccess | null>
  /** Itens de todas as listas do espaço que ainda não saíram delas. */
  visibleItems(workspaceId: string): Promise<CasaShoppingItem[]>
  /** Lê link e item, decide e grava numa transação. Devolver o próprio item não grava nada. */
  changeItem(
    id: string,
    itemId: string,
    change: (access: LinkAccess | null, item: CasaShoppingItem | null) => CasaShoppingItem,
  ): Promise<void>
}

interface Deps {
  store: CasaLinkStore
  now: () => Date
  newToken: () => string
}

const listIdOf = (item: CasaShoppingItem) => item.listId ?? CASA_DEFAULT_LIST_ID

/** Link para ver e marcar uma lista de compras sem conta (ADR-154). */
export function createCasaLinkService({ store, now, newToken }: Deps) {
  async function requireWriter(workspaceId: string, uid: string): Promise<void> {
    if (!canWriteRecords(await store.role(workspaceId, uid)))
      throw new DomainError('space.forbidden')
  }

  /** Inexistente, vencido, desligado ou sem permissão: a resposta é sempre a mesma. */
  function requireUsable(access: LinkAccess | null): LinkAccess & { listName: string } {
    if (
      !access ||
      access.link.revokedAt !== null ||
      access.link.expiresAt <= now().toISOString() ||
      !canWriteRecords(access.creatorRole) ||
      access.listName === null
    )
      throw new DomainError('casa.link_invalid')
    return { ...access, listName: access.listName }
  }

  function linkId(token: string): string {
    if (!InviteTokenSchema.safeParse(token).success) throw new DomainError('casa.link_invalid')
    return hashInviteToken(token)
  }

  const audit = (action: string, actorUid: string, list: CasaListInput): AuditEntry => ({
    action,
    actorUid,
    workspaceId: list.workspaceId,
    targetUid: null,
    at: now().toISOString(),
    metadata: { list: list.listId },
  })

  return {
    async create(uid: string, list: CasaListInput): Promise<CreatedCasaListLink> {
      await requireWriter(list.workspaceId, uid)
      if ((await store.listName(list.workspaceId, list.listId)) === null)
        throw new DomainError('casa.list_missing')
      const at = now()
      const token = newToken()
      const link: CasaListLink = {
        ...list,
        createdBy: uid,
        createdAt: at.toISOString(),
        expiresAt: new Date(at.getTime() + CASA_LINK_DAYS * DAY_MS).toISOString(),
        revokedAt: null,
      }
      const next = { id: hashInviteToken(token), link }
      await store.replaceLinks(list, next, audit('casa.link_created', uid, list))
      return { token, expiresAt: link.expiresAt }
    },

    async status(uid: string, list: CasaListInput): Promise<CasaListLinkStatus> {
      await requireWriter(list.workspaceId, uid)
      const at = now().toISOString()
      for (const link of await store.openLinks(list.workspaceId, list.listId)) {
        const working =
          link.expiresAt > at && canWriteRecords(await store.role(list.workspaceId, link.createdBy))
        if (working) return { expiresAt: link.expiresAt }
      }
      return { expiresAt: null }
    },

    async revoke(uid: string, list: CasaListInput): Promise<CasaListLinkStatus> {
      await requireWriter(list.workspaceId, uid)
      await store.replaceLinks(list, null, audit('casa.link_revoked', uid, list))
      return { expiresAt: null }
    },

    async read(token: string): Promise<CasaSharedList> {
      const { link, listName } = requireUsable(await store.access(linkId(token)))
      const items = await store.visibleItems(link.workspaceId)
      return {
        name: listName,
        expiresAt: link.expiresAt,
        items: items
          .filter((item) => listIdOf(item) === link.listId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map(({ id, name, qty, state }) => ({ id, name, qty, bought: state === 'bought' })),
      }
    },

    async mark(token: string, itemId: string, bought: boolean): Promise<void> {
      await store.changeItem(linkId(token), itemId, (access, item) => {
        const { link } = requireUsable(access)
        if (!item || item.state === 'removed' || listIdOf(item) !== link.listId)
          throw new DomainError('casa.item_gone')
        const state = bought ? 'bought' : 'to_buy'
        if (item.state === state) return item
        return {
          ...item,
          state,
          version: item.version + 1,
          updatedBy: CASA_LINK_AUTHOR,
          updatedAt: now().toISOString(),
        }
      })
    },
  }
}

export type CasaLinkService = ReturnType<typeof createCasaLinkService>
