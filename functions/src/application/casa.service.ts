import {
  CasaMoneyError,
  allocateShares,
  purchaseTotalCents,
  type CasaPurchase,
  type CasaSettlement,
  type SavePurchaseInput,
  type SaveSettlementInput,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'

/** Portas: o Firestore implementa; os testes usam um falso. */
export interface CasaStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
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
}

export interface CasaService {
  savePurchase(input: SavePurchaseInput, uid: string): Promise<CasaPurchase>
  saveSettlement(input: SaveSettlementInput, uid: string): Promise<CasaSettlement>
}

export interface CasaDeps {
  store: CasaStore
  now: () => Date
}

export function createCasaService(deps: CasaDeps): CasaService {
  /** Dinheiro e pessoas: owner e editor gravam; leitor e não membro não. */
  async function requireWriter(workspaceId: string, uid: string): Promise<void> {
    const role = await deps.store.role(workspaceId, uid)
    if (role === null || role === 'viewer') throw new DomainError('space.forbidden')
  }

  async function requireActivePeople(workspaceId: string, ids: string[]): Promise<Set<string>> {
    const active = await deps.store.activePersonIds(workspaceId)
    if (ids.some((id) => !active.has(id))) throw new DomainError('casa.person_invalid')
    return active
  }

  /** Quem divide tem que ser exatamente quem está no grupo e continua ativo. */
  async function requireGroup(input: SavePurchaseInput, active: Set<string>): Promise<void> {
    if (input.groupId === undefined) return
    const members = await deps.store.groupMemberIds(input.workspaceId, input.groupId)
    const expected = new Set(members?.filter((id) => active.has(id)))
    if (
      expected.size !== input.participantIds.length ||
      input.participantIds.some((id) => !expected.has(id))
    ) {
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
    async savePurchase(input, uid) {
      await requireWriter(input.workspaceId, uid)
      const active = await requireActivePeople(input.workspaceId, [
        input.payerId,
        ...input.participantIds,
      ])
      await requireGroup(input, active)

      const totalCents = money(() => purchaseTotalCents(input.items))
      const shares = money(() => allocateShares(totalCents, input.participantIds, input.split))

      const record: CasaPurchase = {
        id: input.purchaseId,
        workspaceId: input.workspaceId,
        date: input.date,
        description: input.description,
        currency: input.currency,
        items: input.items,
        totalCents,
        payerId: input.payerId,
        participantIds: input.participantIds,
        ...(input.groupId === undefined ? {} : { groupId: input.groupId }),
        split: input.split,
        shares,
        schemaVersion: 1,
        createdBy: uid,
        createdAt: deps.now().toISOString(),
      }
      const stored = await deps.store.createOnce(input.workspaceId, 'casaPurchases', record)
      return stored.record
    },

    async saveSettlement(input, uid) {
      await requireWriter(input.workspaceId, uid)
      await requireActivePeople(input.workspaceId, [input.fromId, input.toId])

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
