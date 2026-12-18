import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  TransactionDraftSchema,
  TransactionSchema,
  transactionSearchKey,
  type Transaction,
  type TransactionDraft,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  subscribeOrg,
  updateOrg,
  type Owner,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ConflictError, newRecordId, type Subscription } from '@/core/work/work.repo'

/**
 * Lançamentos financeiros (ADR-054). Ficam em users/{uid}/transactions. Toda escrita passa por
 * TransactionDraftSchema. Excluir é ir para a lixeira: o registro muda de estado, nunca some.
 */
export const useFinanceStore = defineStore('finance', () => {
  const transactions = ref<Transaction[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const ready = ref(false)
  let uid: string | null = null
  let subs: Subscription[] = []

  function reportError(message: string): void {
    error.value = message
  }

  function start(id: string): void {
    if (id === uid) return
    stop()
    uid = id
    ready.value = true
    const owner: Owner = { uid: id }
    subs = [
      subscribeOrg(owner, 'transactions', TransactionSchema, {
        onData(list) {
          transactions.value = list
        },
        onError: reportError,
      }),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    transactions.value = []
  }

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ConflictError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function currentUid(): string {
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return uid
  }

  function parseDraft(input: unknown): TransactionDraft {
    const result = TransactionDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function fieldsOf(draft: TransactionDraft): Record<string, unknown> {
    return {
      kind: draft.kind,
      amountCents: draft.amountCents,
      date: draft.date,
      category: draft.category,
      description: draft.description,
      searchKey: transactionSearchKey(draft),
    }
  }

  function createTransaction(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'transactions', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...fieldsOf(draft),
      })
    }, 'Não foi possível registrar o lançamento agora.')
  }

  /** Edita um lançamento. A versão lida vai junto: edição concorrente vira conflito, não sobrescrita. */
  function updateTransaction(transaction: Transaction, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parseDraft(input)
      const by = currentUid()
      await updateOrg(
        { uid: by },
        'transactions',
        transaction.id,
        transaction.version,
        fieldsOf(draft),
        by,
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar o lançamento agora.')
  }

  /** Vai para a lixeira ou volta dela. O registro continua existindo nos dois casos. */
  function setState(transaction: Transaction, state: 'active' | 'deleted'): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateOrg(
        { uid: currentUid() },
        'transactions',
        transaction.id,
        transaction.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o lançamento agora.')
  }

  return {
    transactions,
    error,
    actionError,
    isBusy,
    ready,
    start,
    stop,
    createTransaction,
    updateTransaction,
    setState,
  }
})
