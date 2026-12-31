import { isDeepStrictEqual } from 'node:util'
import {
  CASA_DEFAULT_LIST_ID,
  CasaMoneyError,
  checkPayers,
  purchaseShares,
  purchaseTotalCents,
  type CasaPurchase,
  type CasaSettlement,
  type CasaShoppingItem,
  type DeletePurchaseInput,
  type SavePurchaseInput,
  type SaveSettlementInput,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'

/** Portas: o Firestore implementa; os testes usam um falso. */
export interface CasaStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  /** Ids de todas as pessoas do espaço, inclusive as desativadas. */
  personIds(workspaceId: string): Promise<Set<string>>
  /** Ids das pessoas ativas do espaço. */
  activePersonIds(workspaceId: string): Promise<Set<string>>
  /** Membros do casal ou grupo; nulo se ele não existe ou está desativado. */
  groupMemberIds(workspaceId: string, groupId: string): Promise<string[] | null>
  /** Grava o registro se o id ainda não existir; senão devolve o que já está gravado. */
  createOnce<T extends { id: string }>(
    workspaceId: string,
    collection: 'casaPurchases' | 'casaSettlements',
    record: T,
  ): Promise<{ record: T; created: boolean }>
  /**
   * Como `createOnce`, e na mesma transação grava os itens da lista que `close` devolver. `close`
   * recebe os itens na ordem dos ids, nulo no que não existe; se ela falhar, nada é gravado. O link
   * da lista é desligado junto (ADR-154).
   */
  createPurchaseFromList(
    record: CasaPurchase,
    listId: string,
    itemIds: string[],
    close: (items: (CasaShoppingItem | null)[]) => CasaShoppingItem[],
  ): Promise<CasaPurchase>
  /** Lê, decide e grava numa transação. Devolver o próprio `current` não grava nada. */
  updatePurchase(
    workspaceId: string,
    purchaseId: string,
    change: (current: CasaPurchase | null) => CasaPurchase,
  ): Promise<CasaPurchase>
}

export interface CasaService {
  savePurchase(input: SavePurchaseInput, uid: string): Promise<CasaPurchase>
  deletePurchase(input: DeletePurchaseInput, uid: string): Promise<CasaPurchase>
  saveSettlement(input: SaveSettlementInput, uid: string): Promise<CasaSettlement>
}

export interface CasaDeps {
  store: CasaStore
  now: () => Date
}

/** Todo mundo citado na compra. */
function peopleIn({
  payerId,
  payers,
  participantIds,
}: Pick<CasaPurchase, 'payerId' | 'payers' | 'participantIds'>): string[] {
  return [payerId, ...(payers ?? []).map(({ personId }) => personId), ...participantIds]
}

export function createCasaService(deps: CasaDeps): CasaService {
  /** Dinheiro e pessoas: owner e editor gravam; leitor e não membro não. */
  async function requireWriter(workspaceId: string, uid: string): Promise<void> {
    const role = await deps.store.role(workspaceId, uid)
    if (role === null || role === 'viewer') throw new DomainError('space.forbidden')
  }

  function requirePeople(ids: string[], allowed: Set<string>): void {
    if (ids.some((id) => !allowed.has(id))) throw new DomainError('casa.person_invalid')
  }

  /** Quem divide tem que ser exatamente quem está no grupo e continua ativo. */
  function requireGroup(ids: string[], members: string[] | null, active: Set<string>): void {
    const expected = new Set(members?.filter((id) => active.has(id)))
    if (expected.size !== ids.length || ids.some((id) => !expected.has(id))) {
      throw new DomainError('casa.group_invalid')
    }
  }

  /** Erros de cálculo viram códigos de domínio; o cliente nunca grava divisão que não fecha. */
  function money<T>(work: () => T): T {
    try {
      return work()
    } catch (error) {
      if (error instanceof CasaMoneyError) throw new DomainError(error.code)
      throw error
    }
  }

  return {
    async savePurchase({ baseVersion, purchaseId, listId, shoppingItemIds, ...content }, uid) {
      const { workspaceId, groupId, participantIds } = content
      await requireWriter(workspaceId, uid)
      const [active, members] = await Promise.all([
        deps.store.activePersonIds(workspaceId),
        groupId === undefined ? null : deps.store.groupMemberIds(workspaceId, groupId),
      ])
      const totalCents = money(() => purchaseTotalCents(content.items, content.extras))
      money(() => checkPayers(content, totalCents))
      const shares = money(() => purchaseShares(content))
      const now = deps.now().toISOString()
      const people = peopleIn(content)

      if (baseVersion === undefined) {
        requirePeople(people, active)
        if (groupId !== undefined) requireGroup(participantIds, members, active)
        const record: CasaPurchase = {
          id: purchaseId,
          ...content,
          totalCents,
          shares,
          schemaVersion: 1,
          createdBy: uid,
          createdAt: now,
        }
        if (listId && shoppingItemIds) {
          return deps.store.createPurchaseFromList(record, listId, shoppingItemIds, (items) =>
            items.map((item) => {
              const inList = item && (item.listId ?? CASA_DEFAULT_LIST_ID) === listId
              if (!inList || item.state !== 'bought') throw new DomainError('casa.list_changed')
              const version = item.version + 1
              return { ...item, state: 'removed', version, updatedBy: uid, updatedAt: now }
            }),
          )
        }
        const stored = await deps.store.createOnce(workspaceId, 'casaPurchases', record)
        return stored.record
      }

      return deps.store.updatePurchase(workspaceId, purchaseId, (current) => {
        if (!current || current.deletedAt) throw new DomainError('casa.version_conflict')
        const { id, schemaVersion, createdBy, createdAt, listItems } = current
        const next: CasaPurchase = {
          id,
          ...content,
          totalCents,
          shares,
          ...(listItems ? { listItems } : {}),
          schemaVersion,
          createdBy,
          createdAt,
          version: baseVersion + 1,
          updatedBy: uid,
          updatedAt: now,
        }
        const version = current.version ?? 0
        if (version !== baseVersion) {
          // A resposta anterior se perdeu e o mesmo pedido voltou: já está gravado.
          const same = { ...next, updatedAt: current.updatedAt }
          if (isDeepStrictEqual(same, current)) return current
          throw new DomainError('casa.version_conflict')
        }
        // Quem já saiu da casa continua na compra em que estava.
        requirePeople(people, new Set([...active, ...peopleIn(current)]))
        const sameGroup =
          groupId === current.groupId &&
          isDeepStrictEqual(new Set(participantIds), new Set(current.participantIds))
        if (groupId !== undefined && !sameGroup) requireGroup(participantIds, members, active)
        return next
      })
    },

    async deletePurchase({ workspaceId, purchaseId, baseVersion }, uid) {
      await requireWriter(workspaceId, uid)
      const now = deps.now().toISOString()
      return deps.store.updatePurchase(workspaceId, purchaseId, (current) => {
        if (current?.deletedAt) return current
        if (!current || (current.version ?? 0) !== baseVersion) {
          throw new DomainError('casa.version_conflict')
        }
        const version = baseVersion + 1
        return { ...current, version, updatedBy: uid, updatedAt: now, deletedAt: now }
      })
    },

    async saveSettlement(input, uid) {
      await requireWriter(input.workspaceId, uid)
      // Quem saiu da casa com saldo ainda precisa acertar.
      requirePeople([input.fromId, input.toId], await deps.store.personIds(input.workspaceId))

      const record: CasaSettlement = {
        id: input.settlementId,
        workspaceId: input.workspaceId,
        date: input.date,
        currency: input.currency,
        fromId: input.fromId,
        toId: input.toId,
        cents: input.cents,
        schemaVersion: 1,
        createdBy: uid,
        createdAt: deps.now().toISOString(),
      }
      const stored = await deps.store.createOnce(input.workspaceId, 'casaSettlements', record)
      return stored.record
    },
  }
}
